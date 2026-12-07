// PDF: se recomprimen solo las imágenes (fotos RGB o en gris, JPEG o Flate de 8 bits); el
// texto y los dibujos no se tocan. Lo que no se entiende con seguridad se deja intacto.

import { PDFArray, PDFBool, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from "pdf-lib";
import pako from "pako";
import { resize, type Codec, type Raster } from "./codec";
import { MINIMO_BYTES } from "./image";
import type { Step } from "./ladder";

const N = (s: string) => PDFName.of(s);
const num = (d: PDFDict, k: string, def = 0) => {
  const v = d.lookup(N(k));
  return v instanceof PDFNumber ? v.asNumber() : def;
};

/** Componentes de color si el espacio es RGB o gris (directo o ICC); si no, 0. */
function componentes(d: PDFDict): number {
  const cs = d.lookup(N("ColorSpace"));
  if (cs === N("DeviceRGB")) return 3;
  if (cs === N("DeviceGray")) return 1;
  if (cs instanceof PDFArray && cs.lookup(0) === N("ICCBased")) {
    const icc = cs.lookup(1);
    const n = icc instanceof PDFRawStream ? num(icc.dict, "N") : 0;
    return n === 3 || n === 1 ? n : 0;
  }
  return 0;
}

function filtro(d: PDFDict): string | null {
  let f = d.lookup(N("Filter"));
  if (f instanceof PDFArray) {
    if (f.size() !== 1) return null;
    f = f.lookup(0);
  }
  return f instanceof PDFName ? f.decodeText() : null;
}

/** Quita el predictor PNG (filas con un byte de filtro al inicio). */
function desfiltrarPng(data: Uint8Array, columnas: number, bpp: number): Uint8Array {
  const fila = columnas * bpp;
  const filas = Math.floor(data.length / (fila + 1));
  const out = new Uint8Array(filas * fila);
  for (let y = 0; y < filas; y++) {
    const t = data[y * (fila + 1)];
    const src = y * (fila + 1) + 1;
    const o = y * fila;
    for (let x = 0; x < fila; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0;
      const b = y > 0 ? out[o - fila + x] : 0;
      const c = x >= bpp && y > 0 ? out[o - fila + x - bpp] : 0;
      let v = data[src + x];
      if (t === 1) v += a;
      else if (t === 2) v += b;
      else if (t === 3) v += (a + b) >> 1;
      else if (t === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[o + x] = v & 255;
    }
  }
  return out;
}

async function decodificar(s: PDFRawStream, f: string, n: number, codec: Codec): Promise<Raster | null> {
  const d = s.dict;
  const w = num(d, "Width"), h = num(d, "Height");
  if (f === "DCTDecode") {
    const r = await codec.decode(s.contents, "image/jpeg");
    return r.width === w && r.height === h ? r : null;
  }
  let px = pako.inflate(s.contents);
  const parms = d.lookup(N("DecodeParms"));
  if (parms instanceof PDFDict) {
    const pred = num(parms, "Predictor", 1);
    if (pred >= 10) px = desfiltrarPng(px, num(parms, "Columns", w), n);
    else if (pred !== 1) return null;
  }
  if (px.length < w * h * n) return null;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += n) {
    data[i * 4] = px[j];
    data[i * 4 + 1] = px[n === 3 ? j + 1 : j];
    data[i * 4 + 2] = px[n === 3 ? j + 2 : j];
    data[i * 4 + 3] = 255;
  }
  return { width: w, height: h, data };
}

export async function compressPdf(bytes: Uint8Array, step: Step | null, codec: Codec): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  for (const p of doc.getPages()) p.node.delete(N("Thumb"));
  if (step) {
    const ctx = doc.context;
    const mascaras = new Set<PDFRef>();
    for (const [, o] of ctx.enumerateIndirectObjects())
      if (o instanceof PDFRawStream) {
        const m = o.dict.get(N("SMask"));
        if (m instanceof PDFRef) mascaras.add(m);
      }
    for (const [ref, o] of ctx.enumerateIndirectObjects()) {
      if (!(o instanceof PDFRawStream) || mascaras.has(ref)) continue;
      const d = o.dict;
      if (d.lookup(N("Subtype")) !== N("Image") || o.contents.length < MINIMO_BYTES) continue;
      if (d.lookup(N("ImageMask")) === PDFBool.True || d.has(N("Decode")) || d.has(N("Mask")) || num(d, "BitsPerComponent") !== 8) continue;
      const f = filtro(d);
      const n = componentes(d);
      if ((f !== "DCTDecode" && f !== "FlateDecode") || !n) continue;
      let r: Raster | null;
      try {
        r = await decodificar(o, f, n, codec);
      } catch {
        continue;
      }
      if (!r) continue;
      const chico = resize(r, step.maxSide);
      const jpg = await codec.encodeJpeg(chico, step.quality);
      if (jpg.length >= o.contents.length) continue;
      const nd = d.clone(ctx);
      nd.set(N("Width"), PDFNumber.of(chico.width));
      nd.set(N("Height"), PDFNumber.of(chico.height));
      nd.set(N("Filter"), N("DCTDecode"));
      nd.delete(N("DecodeParms"));
      nd.delete(N("Length"));
      // El JPEG nuevo siempre es de 3 componentes; el ICC de 3 se conserva.
      if (n === 1) nd.set(N("ColorSpace"), N("DeviceRGB"));
      ctx.assign(ref, PDFRawStream.of(nd, jpg));
    }
  }
  return doc.save({ useObjectStreams: true });
}
