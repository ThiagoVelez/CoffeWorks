// Reconoce y limpia enlaces de YouTube y YouTube Music antes de pasárselos a yt-dlp.

import type { Fuente } from "./tipos";

/** Parámetros de rastreo que no cambian lo que se descarga. */
const RASTREO = /^(si|feature|pp|utm_\w+)$/i;

const esYouTube = (host: string) => /(^|\.)youtube\.com$|^youtu\.be$/i.test(host);

const leer = (texto: string): URL | null => {
  try {
    return new URL(texto);
  } catch {
    return null;
  }
};

/** Añade https:// si falta. */
export const conProtocolo = (texto: string) => (/^https?:\/\//i.test(texto.trim()) ? texto.trim() : `https://${texto.trim()}`);

/**
 * Deja el enlace listo para yt-dlp: añade https://, quita parámetros de rastreo (`si=`…) y,
 * en una canción abierta desde una radio o mix automático (`watch?v=…&list=RD…`), quita la
 * lista para bajar solo esa canción en vez de un mix de 50.
 */
export function normalizarEnlace(texto: string): string {
  const completo = conProtocolo(texto);
  const u = leer(completo);
  if (!u || !esYouTube(u.hostname)) return completo;
  for (const k of [...u.searchParams.keys()]) if (RASTREO.test(k)) u.searchParams.delete(k);
  if (u.searchParams.get("v") && /^RD/.test(u.searchParams.get("list") ?? "")) {
    for (const k of ["list", "index", "start_radio"]) u.searchParams.delete(k);
  }
  return u.toString();
}

/** ¿El enlace es de music.youtube.com? */
export function esYouTubeMusic(texto: string | undefined): boolean {
  if (!texto) return false;
  return leer(conProtocolo(texto))?.hostname.toLowerCase() === "music.youtube.com";
}

export const fuenteDe = (texto: string | undefined): Fuente => (esYouTubeMusic(texto) ? "youtube-music" : "youtube");

/** ¿El id es de un álbum? (`OLAK5uy_…` como playlist o `MPREb_…` en /browse/). */
export const esIdAlbum = (id: string | undefined) => !!id && /^(OLAK5uy_|MPREb_)/.test(id);

/** ¿El enlace apunta a un álbum? */
export function esEnlaceAlbum(texto: string | undefined): boolean {
  const u = texto ? leer(conProtocolo(texto)) : null;
  if (!u || !esYouTube(u.hostname)) return false;
  return esIdAlbum(u.searchParams.get("list") ?? undefined) || /^\/browse\/MPREb_/.test(u.pathname);
}

/** Los canales automáticos de YouTube Music se llaman «Artista - Topic». */
export const sinTopic = (nombre: string | undefined) => nombre?.replace(/\s+-\s+Topic$/i, "").trim() || undefined;
