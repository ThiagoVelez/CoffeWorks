// Word, PowerPoint, Excel y LibreOffice (docx/pptx/xlsx/odt/odp/ods) son ZIP: se recomprimen
// sus imágenes, se actualizan las referencias si cambia la extensión y se reempaqueta al máximo.

import JSZip from "jszip";
import type { Codec } from "./codec";
import { recompress, type ImgMime } from "./image";
import type { Step } from "./ladder";

const MEDIA_DIRS = ["word/media/", "ppt/media/", "xl/media/", "Pictures/"];
const IMG: Record<string, ImgMime> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
const AV = new Set(["mp4", "mov", "m4v", "wmv", "avi", "mkv", "webm", "mp3", "wav", "m4a", "wma", "ogg"]);
const TEXT = /\.(xml|rels)$/i;

export const mb = (n: number) => `${(n / 1e6).toFixed(1).replace(".", ",")} MB`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function compressZip(bytes: Uint8Array, step: Step | null, codec: Codec): Promise<{ bytes: Uint8Array; avisos: string[] }> {
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const datos = new Map<string, Uint8Array>();
  for (const n of names) datos.set(n, await zip.files[n].async("uint8array"));

  const renombres: [string, string][] = []; // [nombre base viejo, nombre base nuevo]
  let av = 0;
  for (const n of names) {
    if (!MEDIA_DIRS.some((d) => n.startsWith(d))) continue;
    const ext = n.split(".").pop()!.toLowerCase();
    if (AV.has(ext)) av += datos.get(n)!.length;
    if (!step || !IMG[ext]) continue;
    const r = await recompress(datos.get(n)!, IMG[ext], step, codec);
    if (!r) continue;
    let nuevo = n;
    if (r.mime === "image/jpeg" && ext === "png") {
      const base = n.slice(0, -4);
      nuevo = `${base}.jpeg`;
      for (let i = 2; datos.has(nuevo); i++) nuevo = `${base}-${i}.jpeg`;
      renombres.push([n.split("/").pop()!, nuevo.split("/").pop()!]);
      datos.delete(n);
    }
    datos.set(nuevo, r.bytes);
  }

  if (renombres.length) {
    for (const [n, d] of datos) {
      if (!TEXT.test(n)) continue;
      let s = new TextDecoder().decode(d);
      const antes = s;
      for (const [viejo, nuevo] of renombres) {
        s = s.replace(new RegExp(`(?<=[/"'])${esc(viejo)}(?=["'#\\s<])`, "g"), nuevo);
        if (n === "META-INF/manifest.xml")
          s = s.replace(new RegExp(`(full-path="[^"]*${esc(nuevo)}"\\s+manifest:media-type=")image/png"`, "g"), '$1image/jpeg"');
      }
      if (n === "[Content_Types].xml" && !/Extension="jpeg"/i.test(s)) s = s.replace(/<\/Types>\s*$/, '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
      if (s !== antes) datos.set(n, new TextEncoder().encode(s));
    }
  }

  const out = new JSZip();
  if (datos.has("mimetype")) out.file("mimetype", datos.get("mimetype")!, { compression: "STORE" });
  for (const [n, d] of datos) if (n !== "mimetype") out.file(n, d);
  const avisos = av ? [`Hay video o audio dentro que ocupa ${mb(av)} y no se puede comprimir. Si no cabe, quítalo y pon un enlace.`] : [];
  return { bytes: await out.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 9 } }), avisos };
}
