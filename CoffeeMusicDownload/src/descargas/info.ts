// Interpreta la salida de `yt-dlp -J --flat-playlist`.

import { esEnlaceAlbum, esIdAlbum, fuenteDe, sinTopic } from "./enlaces";
import type { Elemento, Fuente, Info } from "./tipos";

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
  /** Campos de música que yt-dlp rellena sobre todo en YouTube Music. */
  artist?: string;
  artists?: string[];
  track?: string;
  album?: string;
  thumbnail?: string;
  thumbnails?: { url: string }[];
  entries?: Crudo[];
}

const NO_DISPONIBLE = /^\[(private|deleted) video\]$/i;

/** yt-dlp a veces titula los álbumes «Album - Nombre» o «Album: Nombre». */
const sinPrefijoAlbum = (t: string) => t.replace(/^(album|álbum)\s*[-:–]\s*/i, "").trim();

const autorDe = (c: Crudo) => c.artists?.filter(Boolean).join(", ") || c.artist?.trim() || sinTopic(c.channel ?? c.uploader);

function elemento(c: Crudo, fuente: Fuente): Elemento {
  const original = c.title?.trim() || "Sin título";
  const dominio = fuente === "youtube-music" ? "music.youtube.com" : "www.youtube.com";
  const url = (c.url && /^https?:/.test(c.url) ? c.url : null) ?? c.webpage_url ?? c.original_url ?? `https://${dominio}/watch?v=${c.id}`;
  return {
    id: c.id ?? url,
    url,
    titulo: c.track?.trim() || original,
    duracion: typeof c.duration === "number" ? Math.round(c.duration) : null,
    autor: autorDe(c),
    album: c.album?.trim() || undefined,
    fuente: fuente === "youtube-music" || fuenteDe(url) === "youtube-music" ? "youtube-music" : "youtube",
    disponible: !NO_DISPONIBLE.test(original),
  };
}

/** `url` es el enlace que se pidió: sirve para saber si viene de YouTube Music aunque yt-dlp lo redirija. */
export function leerInfo(json: string, url?: string): Info {
  const c = JSON.parse(json) as Crudo;
  const fuente: Fuente = [url, c.original_url, c.webpage_url].some((u) => fuenteDe(u) === "youtube-music") ? "youtube-music" : "youtube";
  if (c._type === "playlist" && Array.isArray(c.entries)) {
    const album = esIdAlbum(c.id) || esEnlaceAlbum(url) || esEnlaceAlbum(c.webpage_url);
    const titulo = c.title?.trim() || (album ? "Álbum" : "Playlist");
    return {
      tipo: "playlist",
      fuente,
      album,
      titulo: (album && sinPrefijoAlbum(titulo)) || titulo,
      autor: autorDe(c),
      elementos: c.entries.filter(Boolean).map((e) => elemento(e, fuente)),
    };
  }
  const e = elemento(c, fuente);
  return { tipo: "video", fuente: e.fuente ?? fuente, album: false, titulo: e.titulo, autor: e.autor, miniatura: c.thumbnail ?? c.thumbnails?.at(-1)?.url, elementos: [e] };
}
