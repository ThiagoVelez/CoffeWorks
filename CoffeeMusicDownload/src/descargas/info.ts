// Interpreta la salida de `yt-dlp -J --flat-playlist`.

import type { Elemento, Info } from "./tipos";

interface Crudo {
  _type?: string;
  id?: string;
  title?: string;
  url?: string;
  webpage_url?: string;
  original_url?: string;
  duration?: number | null;
  channel?: string;
  uploader?: string;
  thumbnail?: string;
  thumbnails?: { url: string }[];
  entries?: Crudo[];
}

const NO_DISPONIBLE = /^\[(private|deleted) video\]$/i;

function elemento(c: Crudo): Elemento {
  const titulo = c.title?.trim() || "Sin título";
  const url = (c.url && /^https?:/.test(c.url) ? c.url : null) ?? c.webpage_url ?? c.original_url ?? `https://www.youtube.com/watch?v=${c.id}`;
  return {
    id: c.id ?? url,
    url,
    titulo,
    duracion: typeof c.duration === "number" ? Math.round(c.duration) : null,
    autor: c.channel ?? c.uploader,
    disponible: !NO_DISPONIBLE.test(titulo),
  };
}

export function leerInfo(json: string): Info {
  const c = JSON.parse(json) as Crudo;
  if (c._type === "playlist" && Array.isArray(c.entries)) {
    return { tipo: "playlist", titulo: c.title?.trim() || "Playlist", elementos: c.entries.filter(Boolean).map(elemento) };
  }
  const e = elemento(c);
  return { tipo: "video", titulo: e.titulo, miniatura: c.thumbnail ?? c.thumbnails?.at(-1)?.url, elementos: [e] };
}
