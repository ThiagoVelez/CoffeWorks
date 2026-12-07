// Argumentos de yt-dlp: información de un enlace y descarga de un elemento.

import type { Opciones } from "./tipos";

export const argsInfo = (url: string) => ["-J", "--flat-playlist", "--no-warnings", url];

/** El progreso sale por la salida estándar como `progress=…`, que es lo que entiende el ejecutor de trabajos. */
const PROGRESO = [
  "--newline",
  "--progress",
  "--no-colors",
  "--no-warnings",
  "--progress-template",
  "download:progress=dl %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s",
  "--progress-template",
  "postprocess:progress=post %(progress.postprocessor)s",
  "--print",
  "after_move:progress=done %(filepath)s",
  "--no-simulate",
];

export function argsDescarga(item: { url: string }, o: Opciones, salida: string, ffmpegDir: string): string[] {
  const formato =
    o.formato === "mp4"
      ? [
          "-f",
          `bv*[height<=${o.calidad}][ext=mp4]+ba[ext=m4a]/b[height<=${o.calidad}][ext=mp4]/bv*[height<=${o.calidad}]+ba/b[height<=${o.calidad}]/b`,
          "--merge-output-format",
          "mp4",
          "--embed-metadata",
        ]
      : [
          "-f",
          "bestaudio/best",
          "-x",
          "--audio-format",
          o.formato,
          ...(o.formato === "mp3" ? ["--audio-quality", `${o.calidad}K`] : []),
          "--embed-thumbnail",
          "--embed-metadata",
        ];
  return [...PROGRESO, ...formato, "--no-playlist", "--windows-filenames", "--ffmpeg-location", ffmpegDir, "-o", salida, item.url];
}

const sep = (base: string) => (base.includes("\\") && !base.includes("/") ? "\\" : "/");

/** Carpeta para una playlist dentro de `base`, con un nombre válido en Windows y Linux. */
export function carpetaPlaylist(base: string, titulo: string): string {
  const limpio =
    titulo
      .replace(/[/\\]/g, "-")
      .replace(/[<>:"|?*\u0000-\u001f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[. ]+$/, "") || "Playlist";
  return `${base.replace(/[/\\]+$/, "")}${sep(base)}${limpio}`;
}

/** Plantilla de nombre de yt-dlp: «03 - Título.ext» en playlists, «Título.ext» si es suelta. */
export function plantillaSalida(dir: string, numero: number | null, total: number): string {
  const nombre = numero === null ? "%(title)s.%(ext)s" : `${String(numero).padStart(Math.max(2, String(total).length), "0")} - %(title)s.%(ext)s`;
  return `${dir.replace(/[/\\]+$/, "")}${sep(dir)}${nombre}`;
}
