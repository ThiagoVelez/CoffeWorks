import { test } from "node:test";
import assert from "node:assert/strict";
import { resize } from "./codec";
import { recompress } from "./image";
import { STEPS, PISO } from "./ladder";
import { fotoRuido, nodeCodec } from "./nodeCodec";

const media = (d: Uint8ClampedArray, c: number) => {
  let s = 0;
  for (let i = c; i < d.length; i += 4) s += d[i];
  return s / (d.length / 4);
};

test("resize achica al lado mayor y conserva el color medio", () => {
  const r = fotoRuido(4000, 3000);
  const out = resize(r, 1600);
  assert.equal(out.width, 1600);
  assert.equal(out.height, 1200);
  for (const c of [0, 1, 2]) assert.ok(Math.abs(media(out.data, c) - media(r.data, c)) <= 2);
  assert.equal(resize(r, 5000), r);
});

test("un PNG opaco grande pasa a JPEG más chico al lado del piso", async () => {
  const png = await nodeCodec.encodePng(fotoRuido(3000, 2000));
  const out = await recompress(png, "image/png", STEPS[PISO]!, nodeCodec);
  assert.ok(out);
  assert.equal(out.mime, "image/jpeg");
  assert.ok(out.bytes.length < png.length);
  const r = await nodeCodec.decode(out.bytes, "image/jpeg");
  assert.equal(r.width, 1600);
});

test("un PNG con transparencia sigue en PNG", async () => {
  const png = await nodeCodec.encodePng(fotoRuido(2000, 2000, true));
  const out = await recompress(png, "image/png", STEPS[PISO]!, nodeCodec);
  assert.ok(out);
  assert.equal(out.mime, "image/png");
  assert.ok(out.bytes.length < png.length);
});

test("una imagen de menos de 50 KB no se toca", async () => {
  const jpg = await nodeCodec.encodeJpeg(fotoRuido(120, 90), 0.8);
  assert.ok(jpg.length < 50_000);
  assert.equal(await recompress(jpg, "image/jpeg", STEPS[PISO]!, nodeCodec), null);
});

test("si la versión nueva pesaría más, no se toca", async () => {
  // JPEG ya pequeño para su tamaño (calidad baja): recomprimir a 0,85 pesaría más.
  const jpg = await nodeCodec.encodeJpeg(fotoRuido(1500, 1000), 0.3);
  assert.ok(jpg.length >= 50_000);
  assert.equal(await recompress(jpg, "image/jpeg", STEPS[1]!, nodeCodec), null);
});
