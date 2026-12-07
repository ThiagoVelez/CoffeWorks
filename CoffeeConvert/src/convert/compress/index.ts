// Comprime un archivo hasta un límite en bytes: prueba la escalera de menos a más agresiva y
// entrega el primer paso que cabe. Sin «más fuerte» nunca pasa del piso sin pérdida visible.

import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import type { Codec } from "./codec";
import { recompress, type ImgMime } from "./image";
import { PISO, STEPS, ULTIMO } from "./ladder";
import { compressZip } from "./office";
import { compressPdf } from "./pdf";

import { mb } from "./office";

/** Peso para el informe: KB por debajo de 1 MB; si no, MB con un decimal (1 MB = 1 000 000 B). */
export const peso = (n: number) => (n < 1e6 ? `${Math.round(n / 1e3)} KB` : mb(n));
/** El límite tal como lo escribió el usuario: hasta dos decimales, sin ceros de sobra. */
export const mbLimite = (n: number) => `${String(Math.round((n / 1e6) * 100) / 100).replace(".", ",")} MB`;

export interface Informe {
  antes: number;
  despues: number;
  /** Límite en bytes, o null si no se escribió. */
  limite: number | null;
  cabe: boolean;
  /** No cupo y aún quedan pasos que se notan un poco («Comprimir más»). */
  puedeMas: boolean;
  avisos: string[];
}

const ZIP = ["docx", "pptx", "xlsx", "odt", "odp", "ods"];
const IMG: Record<string, ImgMime> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const ACEPTA = ["pdf", ...ZIP, ...Object.keys(IMG)];
const VIEJOS: Record<string, string> = { doc: ".docx", ppt: ".pptx", xls: ".xlsx" };

export function parseLimite(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Escribe el límite en MB, por ejemplo 10 o 2,5.");
  return Math.round(n * 1e6);
}

type Paso = (i: number) => Promise<{ bytes: Uint8Array; ext?: string; avisos?: string[] }>;

export async function comprimirArchivo(f: { name: string; bytes: Uint8Array }, limite: number | null, masFuerte: boolean, codec: Codec, onStep?: (i: number) => void) {
  const ext = (f.name.split(".").pop() ?? "").toLowerCase();
  if (VIEJOS[ext]) throw new Error(`«${f.name}» es de un formato antiguo. Guárdalo primero como ${VIEJOS[ext]} y vuelve a intentarlo.`);
  let paso: Paso;
  let verificar: (b: Uint8Array) => Promise<unknown>;
  if (ext === "pdf") {
    paso = async (i) => ({ bytes: await compressPdf(f.bytes, STEPS[i], codec) });
    verificar = (b) => PDFDocument.load(b, { updateMetadata: false });
  } else if (ZIP.includes(ext)) {
    paso = (i) => compressZip(f.bytes, STEPS[i], codec);
    verificar = (b) => JSZip.loadAsync(b);
  } else if (IMG[ext]) {
    paso = async (i) => {
      const r = i === 0 ? null : await recompress(f.bytes, IMG[ext], STEPS[i]!, codec);
      return r ? { bytes: r.bytes, ext: r.mime === "image/jpeg" ? "jpg" : "png" } : { bytes: f.bytes };
    };
    verificar = async () => undefined;
  } else throw new Error(`«${f.name}» no es un formato que se pueda comprimir aquí.`);

  const ultimo = masFuerte ? ULTIMO : PISO;
  const orden = limite === null ? [PISO] : Array.from({ length: ultimo + 1 }, (_, i) => i);
  let mejor = { bytes: f.bytes, ext: undefined as string | undefined };
  const avisos = new Set<string>();
  let fallo = false;
  for (const i of orden) {
    onStep?.(i);
    let r;
    try {
      r = await paso(i);
      await verificar(r.bytes);
    } catch {
      fallo = true;
      break;
    }
    r.avisos?.forEach((a) => avisos.add(a));
    if (r.bytes.length < mejor.bytes.length) mejor = { bytes: r.bytes, ext: r.ext };
    if (limite !== null && mejor.bytes.length <= limite) break;
  }
  if (fallo) avisos.add("No se pudo comprimir este archivo (¿está dañado o protegido con contraseña?). Se deja igual.");
  else if (mejor.bytes === f.bytes && (limite === null || f.bytes.length > limite)) avisos.add("Ya estaba lo más liviano posible sin perder calidad.");

  const cabe = limite === null || mejor.bytes.length <= limite;
  const name = mejor.ext && mejor.ext !== ext ? f.name.replace(/\.[^.]+$/, `.${mejor.ext}`) : f.name;
  const informe: Informe = { antes: f.bytes.length, despues: mejor.bytes.length, limite, cabe, puedeMas: !cabe && !masFuerte && !fallo, avisos: [...avisos] };
  return { name, bytes: mejor.bytes, informe };
}
