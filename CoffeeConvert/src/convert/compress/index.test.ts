import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { comprimirArchivo, mbLimite, parseLimite, peso } from "./index";
import { compressPdf } from "./pdf";
import { STEPS, PISO } from "./ladder";
import { fotoRuido, nodeCodec } from "./nodeCodec";

async function pdfConFoto(): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  const p = d.addPage([595, 842]);
  const img = await d.embedJpg(await nodeCodec.encodeJpeg(fotoRuido(3200, 2400), 0.95));
  p.drawImage(img, { x: 50, y: 300, width: 400, height: 300 });
  return d.save();
}
const archivo = async () => ({ name: "trabajo.pdf", bytes: await pdfConFoto() });

test("parseLimite: MB con coma o punto; vacío es sin límite; lo inválido da error", () => {
  assert.equal(parseLimite("5,5"), 5_500_000);
  assert.equal(parseLimite(" 30 "), 30_000_000);
  assert.equal(parseLimite("2.5"), 2_500_000);
  assert.equal(parseLimite(""), null);
  for (const m of ["abc", "0", "-3"]) assert.throws(() => parseLimite(m), /Escribe el límite en MB/);
});

test("un archivo que ya cabe no pasa del paso 0", async () => {
  const pasos: number[] = [];
  const f = await archivo();
  const r = await comprimirArchivo(f, 1e9, false, nodeCodec, (i) => pasos.push(i));
  assert.deepEqual(pasos, [0]);
  assert.ok(r.informe.cabe);
  assert.ok(r.bytes.length <= f.bytes.length);
});

test("con un límite alcanzable sin pérdida visible, cabe y no pasa del piso", async () => {
  const f = await archivo();
  const piso = (await compressPdf(f.bytes, STEPS[PISO], nodeCodec)).length;
  const pasos: number[] = [];
  const r = await comprimirArchivo(f, piso + 1000, false, nodeCodec, (i) => pasos.push(i));
  assert.ok(r.informe.cabe);
  assert.ok(r.bytes.length <= piso + 1000);
  assert.ok(Math.max(...pasos) <= PISO);
  assert.equal(r.informe.antes, f.bytes.length);
  assert.equal(r.informe.despues, r.bytes.length);
});

test("si no cabe sin pérdida visible, no usa los pasos 5 y 6 y ofrece comprimir más", async () => {
  const pasos: number[] = [];
  const r = await comprimirArchivo(await archivo(), 1000, false, nodeCodec, (i) => pasos.push(i));
  assert.equal(r.informe.cabe, false);
  assert.equal(r.informe.puedeMas, true);
  assert.ok(Math.max(...pasos) <= PISO);
  const mas = await comprimirArchivo(await archivo(), 1000, true, nodeCodec, (i) => pasos.push(i));
  assert.ok(pasos.includes(6));
  assert.equal(mas.informe.puedeMas, false);
  assert.ok(mas.bytes.length < r.bytes.length);
});

test("sin límite aplica el piso", async () => {
  const f = await archivo();
  const r = await comprimirArchivo(f, null, false, nodeCodec);
  assert.equal(r.bytes.length, (await compressPdf(f.bytes, STEPS[PISO], nodeCodec)).length);
  assert.equal(r.informe.cabe, true);
});

test("un PDF dañado se devuelve igual, con aviso", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 esto no es un pdf");
  const r = await comprimirArchivo({ name: "roto.pdf", bytes }, 5e6, false, nodeCodec);
  assert.deepEqual(r.bytes, bytes);
  assert.match(r.informe.avisos.join(" "), /No se pudo comprimir/);
});

test("formatos antiguos de Office piden guardarse como nuevos", async () => {
  await assert.rejects(comprimirArchivo({ name: "viejo.doc", bytes: new Uint8Array(10) }, null, false, nodeCodec), /Guárdalo primero como \.docx/);
});

test("una foto PNG suelta pasa a .jpg", async () => {
  const bytes = await nodeCodec.encodePng(fotoRuido(2400, 1800));
  const r = await comprimirArchivo({ name: "foto.png", bytes }, null, false, nodeCodec);
  assert.equal(r.name, "foto.jpg");
  assert.ok(r.bytes.length < bytes.length);
});

test("peso y límite se escriben como los muestran las plataformas", () => {
  assert.equal(peso(40_400), "40 KB");
  assert.equal(peso(12_440_000), "12,4 MB");
  assert.equal(mbLimite(1_000_000), "1 MB");
  assert.equal(mbLimite(50_000), "0,05 MB");
  assert.equal(mbLimite(5_500_000), "5,5 MB");
});
