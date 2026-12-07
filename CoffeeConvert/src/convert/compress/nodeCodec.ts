// Solo para pruebas en Node: códec en JavaScript puro y una foto de prueba poco compresible.

import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import type { Codec, Raster } from "./codec";

export const nodeCodec: Codec = {
  async decode(bytes, mime) {
    if (mime === "image/jpeg") {
      const d = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
      return { width: d.width, height: d.height, data: new Uint8ClampedArray(d.data.buffer, d.data.byteOffset, d.data.length) };
    }
    if (mime === "image/png") {
      const p = PNG.sync.read(Buffer.from(bytes));
      return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data.buffer, p.data.byteOffset, p.data.length) };
    }
    throw new Error(`Formato no soportado en pruebas: ${mime}`);
  },
  async encodeJpeg(r, q) {
    return new Uint8Array(jpeg.encode({ width: r.width, height: r.height, data: Buffer.from(r.data.buffer, r.data.byteOffset, r.data.length) }, Math.round(q * 100)).data);
  },
  async encodePng(r) {
    const p = new PNG({ width: r.width, height: r.height });
    Buffer.from(r.data.buffer, r.data.byteOffset, r.data.length).copy(p.data);
    return new Uint8Array(PNG.sync.write(p));
  },
};

/** Degradado con ruido determinista: parecido a una foto en cuanto a peso. */
export function fotoRuido(w: number, h: number, alpha = false): Raster {
  const data = new Uint8ClampedArray(w * h * 4);
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 60 - 30;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x / w) * 200 + 20 + rnd();
      data[i + 1] = (y / h) * 200 + 20 + rnd();
      data[i + 2] = 120 + rnd();
      data[i + 3] = alpha && x < w / 2 ? 128 : 255;
    }
  return { width: w, height: h, data };
}
