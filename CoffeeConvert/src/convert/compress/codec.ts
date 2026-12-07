// Píxeles RGBA y un códec inyectable: en la app usa el canvas del navegador; en las pruebas,
// codificadores en JavaScript puro. El reescalado es propio para que sea igual en ambos.

export interface Raster {
  width: number;
  height: number;
  /** RGBA, 4 bytes por píxel. */
  data: Uint8ClampedArray;
}

export interface Codec {
  decode(bytes: Uint8Array, mime: string): Promise<Raster>;
  encodeJpeg(r: Raster, quality: number): Promise<Uint8Array>;
  encodePng(r: Raster): Promise<Uint8Array>;
}

/** Achica (promedio por área) para que el lado mayor no pase de `maxSide`. */
export function resize(r: Raster, maxSide: number): Raster {
  const k = maxSide / Math.max(r.width, r.height);
  if (k >= 1) return r;
  const w = Math.max(1, Math.round(r.width * k));
  const h = Math.max(1, Math.round(r.height * k));
  const out = new Uint8ClampedArray(w * h * 4);
  const sx = r.width / w;
  const sy = r.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.min(r.height, Math.floor((y + 1) * sy)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.min(r.width, Math.floor((x + 1) * sx)));
      let a = 0, b = 0, c = 0, d = 0;
      for (let yy = y0; yy < y1; yy++) {
        let i = (yy * r.width + x0) * 4;
        for (let xx = x0; xx < x1; xx++, i += 4) {
          a += r.data[i];
          b += r.data[i + 1];
          c += r.data[i + 2];
          d += r.data[i + 3];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * w + x) * 4;
      out[o] = a / n;
      out[o + 1] = b / n;
      out[o + 2] = c / n;
      out[o + 3] = d / n;
    }
  }
  return { width: w, height: h, data: out };
}

export function hasAlpha(r: Raster): boolean {
  for (let i = 3; i < r.data.length; i += 4) if (r.data[i] < 255) return true;
  return false;
}

type Lienzo = OffscreenCanvas | HTMLCanvasElement;

/** OffscreenCanvas si existe; si no (WebKitGTK antiguo en Linux), un canvas del documento. */
function lienzo(w: number, h: number): Lienzo {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

const ctx2d = (c: Lienzo) => c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

async function aImagen(bytes: Uint8Array, mime: string): Promise<CanvasImageSource & { width: number; height: number }> {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  if (typeof createImageBitmap !== "undefined") return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Códec del navegador (WebView de la app). */
export const browserCodec: Codec = {
  async decode(bytes, mime) {
    const img = await aImagen(bytes, mime);
    const c = lienzo(img.width, img.height);
    const g = ctx2d(c);
    g.drawImage(img, 0, 0);
    if ("close" in img && typeof img.close === "function") img.close();
    const d = g.getImageData(0, 0, c.width, c.height);
    return { width: d.width, height: d.height, data: d.data };
  },
  encodeJpeg: (r, q) => encode(r, "image/jpeg", q),
  encodePng: (r) => encode(r, "image/png"),
};

async function encode(r: Raster, type: string, quality?: number): Promise<Uint8Array> {
  const c = lienzo(r.width, r.height);
  ctx2d(c).putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
  const blob =
    c instanceof HTMLCanvasElement
      ? await new Promise<Blob | null>((res) => c.toBlob(res, type, quality))
      : await c.convertToBlob({ type, quality });
  if (!blob) throw new Error("No se pudo codificar la imagen.");
  return new Uint8Array(await blob.arrayBuffer());
}
