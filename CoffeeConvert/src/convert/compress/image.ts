// Recomprime una imagen según un paso de la escalera. Devuelve null si no conviene tocarla.

import { hasAlpha, resize, type Codec } from "./codec";
import type { Step } from "./ladder";

export const MINIMO_BYTES = 50_000;

export type ImgMime = "image/jpeg" | "image/png" | "image/webp";

export async function recompress(bytes: Uint8Array, mime: ImgMime, step: Step, codec: Codec): Promise<{ bytes: Uint8Array; mime: "image/jpeg" | "image/png" } | null> {
  if (bytes.length < MINIMO_BYTES) return null;
  let r;
  try {
    r = await codec.decode(bytes, mime);
  } catch {
    return null;
  }
  const small = resize(r, step.maxSide);
  const png = mime !== "image/jpeg" && hasAlpha(r);
  const out = png ? await codec.encodePng(small) : await codec.encodeJpeg(small, step.quality);
  if (out.length >= bytes.length) return null;
  return { bytes: out, mime: png ? "image/png" : "image/jpeg" };
}
