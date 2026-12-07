// Lee las líneas `progress=…` que escribe yt-dlp con nuestras plantillas.

export type Progreso = { fase: "descargando"; fraccion: number | null } | { fase: "convirtiendo" } | { fase: "listo"; ruta: string };

const num = (s: string | undefined) => {
  const n = Number(s);
  return s && s !== "NA" && Number.isFinite(n) && n > 0 ? n : null;
};

export function leerProgreso(valor: string): Progreso | null {
  const [tipo, ...resto] = valor.trim().split(" ");
  if (tipo === "dl") {
    const hecho = num(resto[0]) ?? 0;
    const total = num(resto[1]) ?? num(resto[2]);
    return { fase: "descargando", fraccion: total ? Math.min(1, hecho / total) : null };
  }
  if (tipo === "post") return { fase: "convirtiendo" };
  if (tipo === "done") return { fase: "listo", ruta: resto.join(" ") };
  return null;
}
