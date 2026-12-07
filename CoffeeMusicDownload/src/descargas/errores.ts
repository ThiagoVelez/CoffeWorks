// Mensajes claros para enlaces no válidos y errores de yt-dlp.

const PROTEGIDOS: [RegExp, string][] = [
  [/spotify\.com/i, "Spotify"],
  [/music\.apple\.com|itunes\.apple\.com/i, "Apple Music"],
  [/deezer\.com/i, "Deezer"],
  [/tidal\.com/i, "Tidal"],
  [/music\.amazon\./i, "Amazon Music"],
];

/** null si el enlace sirve; si no, el motivo. */
export function enlaceValido(texto: string): string | null {
  const t = texto.trim();
  if (!/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/|$)/i.test(t)) return "Pega un enlace de una canción, un video o una playlist (por ejemplo, de YouTube).";
  for (const [re, nombre] of PROTEGIDOS)
    if (re.test(t)) return `${nombre} protege sus canciones con protección anticopia y no se pueden descargar. Busca la canción o la playlist en YouTube y pega ese enlace.`;
  return null;
}

const REGLAS: [RegExp, string][] = [
  [/private video/i, "El video es privado: solo su dueño puede verlo."],
  [/confirm your age|age[- ]restricted/i, "YouTube pide confirmar la edad para este video y no se puede descargar sin iniciar sesión."],
  [/members[- ]only|join this channel/i, "El video es solo para miembros del canal."],
  [/video unavailable|has been removed|not available in your country/i, "El video no está disponible (se borró o está bloqueado en tu país)."],
  [/unsupported url/i, "Ese sitio no es compatible. Prueba con un enlace de YouTube."],
  [/http error 403|http error 429|sign in to confirm you.re not a bot|nsig extraction failed|requested format is not available/i, "YouTube cambió algo y el motor de descargas necesita actualizarse. Pulsa «Actualizar motor» y vuelve a intentarlo."],
  [/getaddrinfo|name or service not known|network is unreachable|timed out|connection (refused|reset)|temporary failure in name resolution/i, "No hay conexión a internet (o se cortó). Revisa el Wi-Fi y vuelve a intentarlo."],
  [/no space left/i, "No queda espacio en el disco de destino."],
  [/permission denied|access is denied/i, "No se puede escribir en la carpeta elegida. Elige otra."],
];

export function mensajeError(texto: string): string {
  for (const [re, msg] of REGLAS) if (re.test(texto)) return msg;
  return texto.replace(/^ERROR:\s*/m, "").trim() || "La descarga falló.";
}
