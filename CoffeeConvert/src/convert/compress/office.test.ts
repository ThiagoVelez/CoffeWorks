import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { compressZip } from "./office";
import { STEPS, PISO } from "./ladder";
import { fotoRuido, nodeCodec } from "./nodeCodec";

const CT = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/></Types>`;

async function fotoPng() {
  return nodeCodec.encodePng(fotoRuido(2400, 1600));
}

async function docx(): Promise<Uint8Array> {
  const z = new JSZip();
  z.file("[Content_Types].xml", CT);
  z.file("word/document.xml", `<w:document><w:body><w:p><w:r><w:t>Hola</w:t></w:r></w:p></w:body></w:document>`);
  z.file("word/_rels/document.xml.rels", `<Relationships><Relationship Id="rId5" Target="media/image1.png"/></Relationships>`);
  z.file("word/media/image1.png", await fotoPng());
  return z.generateAsync({ type: "uint8array" });
}

test("un docx con foto PNG grande queda más liviano y con referencias correctas", async () => {
  const src = await docx();
  const { bytes } = await compressZip(src, STEPS[PISO], nodeCodec);
  assert.ok(bytes.length < src.length);
  const z = await JSZip.loadAsync(bytes);
  assert.ok(z.file("word/media/image1.jpeg"));
  assert.equal(z.file("word/media/image1.png"), null);
  const rels = await z.file("word/_rels/document.xml.rels")!.async("string");
  assert.match(rels, /media\/image1\.jpeg/);
  assert.doesNotMatch(rels, /image1\.png/);
  assert.match(await z.file("[Content_Types].xml")!.async("string"), /Extension="jpeg" ContentType="image\/jpeg"/);
  assert.match(await z.file("word/document.xml")!.async("string"), /Hola/);
});

test("xlsx: las imágenes de xl/media también se comprimen", async () => {
  const z = new JSZip();
  z.file("[Content_Types].xml", CT);
  z.file("xl/drawings/_rels/drawing1.xml.rels", `<Relationships><Relationship Id="rId1" Target="../media/image1.png"/></Relationships>`);
  z.file("xl/media/image1.png", await fotoPng());
  const src = await z.generateAsync({ type: "uint8array" });
  const out = await JSZip.loadAsync((await compressZip(src, STEPS[PISO], nodeCodec)).bytes);
  assert.ok(out.file("xl/media/image1.jpeg"));
  assert.match(await out.file("xl/drawings/_rels/drawing1.xml.rels")!.async("string"), /\.\.\/media\/image1\.jpeg/);
});

test("odt: manifest actualizado y mimetype primero sin comprimir", async () => {
  const z = new JSZip();
  z.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  z.file("content.xml", `<office:document-content><draw:image xlink:href="Pictures/foto.png"/></office:document-content>`);
  z.file("META-INF/manifest.xml", `<manifest:manifest><manifest:file-entry manifest:full-path="Pictures/foto.png" manifest:media-type="image/png"/></manifest:manifest>`);
  z.file("Pictures/foto.png", await fotoPng());
  const src = await z.generateAsync({ type: "uint8array" });
  const { bytes } = await compressZip(src, STEPS[PISO], nodeCodec);
  // Primera entrada del ZIP: nombre «mimetype» y método 0 (STORE).
  assert.equal(new TextDecoder().decode(bytes.slice(30, 38)), "mimetype");
  assert.equal(bytes[8] | (bytes[9] << 8), 0);
  const out = await JSZip.loadAsync(bytes);
  const man = await out.file("META-INF/manifest.xml")!.async("string");
  assert.match(man, /full-path="Pictures\/foto\.jpeg" manifest:media-type="image\/jpeg"/);
  assert.match(await out.file("content.xml")!.async("string"), /Pictures\/foto\.jpeg/);
});

test("un pptx con video avisa de cuánto pesa el video", async () => {
  const z = new JSZip();
  z.file("[Content_Types].xml", CT);
  z.file("ppt/media/media1.mp4", new Uint8Array(2_000_000).map((_, i) => (i * 7919) & 255), { compression: "STORE" });
  const src = await z.generateAsync({ type: "uint8array" });
  const { avisos } = await compressZip(src, STEPS[PISO], nodeCodec);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /video/);
  assert.match(avisos[0], /2,0 MB/);
});

test("sin paso solo reempaqueta: las imágenes no cambian", async () => {
  const src = await docx();
  const out = await JSZip.loadAsync((await compressZip(src, null, nodeCodec)).bytes);
  assert.ok(out.file("word/media/image1.png"));
});
