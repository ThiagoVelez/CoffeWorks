import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { compressPdf } from "./pdf";
import { STEPS, PISO } from "./ladder";
import { fotoRuido, nodeCodec } from "./nodeCodec";

async function textoDe(bytes: Uint8Array): Promise<string> {
  const doc = await getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const tc = await (await doc.getPage(1)).getTextContent();
  return tc.items.map((i) => ("str" in i ? i.str : "")).join("");
}

/** Imágenes del PDF: [ancho, alto, filtro, ¿tiene SMask?, bytes]. */
async function imagenes(bytes: Uint8Array) {
  const d = await PDFDocument.load(bytes);
  const out: { w: number; h: number; filtro: string; smask: boolean; datos: Uint8Array }[] = [];
  for (const [, obj] of d.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    if (dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
    out.push({
      w: (dict.get(PDFName.of("Width")) as PDFNumber).asNumber(),
      h: (dict.get(PDFName.of("Height")) as PDFNumber).asNumber(),
      filtro: String(dict.get(PDFName.of("Filter"))),
      smask: !!dict.get(PDFName.of("SMask")),
      datos: obj.contents,
    });
  }
  return out;
}

async function pdfConFoto(): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  const p = d.addPage([595, 842]);
  p.drawText("Hola mundo", { x: 50, y: 780, size: 24, font: await d.embedFont(StandardFonts.Helvetica) });
  const img = await d.embedJpg(await nodeCodec.encodeJpeg(fotoRuido(3000, 2000), 0.92));
  p.drawImage(img, { x: 50, y: 300, width: 495, height: 330 });
  return d.save();
}

test("PDF con foto: pesa menos, la foto queda a 1600 px y el texto sigue ahí", async () => {
  const src = await pdfConFoto();
  const out = await compressPdf(src, STEPS[PISO], nodeCodec);
  assert.ok(out.length < src.length * 0.7);
  const [img] = await imagenes(out);
  assert.deepEqual([img.w, img.h, img.filtro], [1600, 1067, "/DCTDecode"]);
  assert.equal(await textoDe(out), "Hola mundo");
});

test("PDF con logo transparente: pasa a JPEG y conserva la SMask", async () => {
  const d = await PDFDocument.create();
  const p = d.addPage([595, 842]);
  const img = await d.embedPng(await nodeCodec.encodePng(fotoRuido(2000, 1500, true)));
  p.drawImage(img, { x: 50, y: 300, width: 400, height: 300 });
  const src = await d.save();
  const out = await compressPdf(src, STEPS[PISO], nodeCodec);
  assert.ok(out.length < src.length);
  const color = (await imagenes(out)).find((i) => i.smask)!;
  assert.ok(color, "la imagen de color conserva su SMask");
  assert.equal(color.filtro, "/DCTDecode");
  assert.equal(color.w, 1600);
});

test("una imagen CMYK se deja intacta", async () => {
  const d = await PDFDocument.create();
  const datos = new Uint8Array(200_000).map((_, i) => (i * 31) & 255);
  const s = d.context.flateStream(datos, { Type: "XObject", Subtype: "Image", Width: 200, Height: 250, ColorSpace: "DeviceCMYK", BitsPerComponent: 8 });
  d.context.register(s);
  d.addPage();
  const src = await d.save();
  const [antes] = await imagenes(src);
  const [despues] = await imagenes(await compressPdf(src, STEPS[PISO], nodeCodec));
  assert.deepEqual(despues.datos, antes.datos);
});

test("sin paso solo reempaqueta: la foto no cambia", async () => {
  const src = await pdfConFoto();
  const [antes] = await imagenes(src);
  const [despues] = await imagenes(await compressPdf(src, null, nodeCodec));
  assert.equal(despues.w, antes.w);
  assert.deepEqual(despues.datos, antes.datos);
});
