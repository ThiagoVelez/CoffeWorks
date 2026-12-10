// Puente con el motor de descargas. En la app de escritorio usa los complementos
// yt-dlp y FFmpeg (coffee-core); en el navegador (desarrollo y pruebas) simula
// una playlist para poder probar la interfaz sin internet.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isTauri } from "../studio/desktop";
import { ensureAddon, addonStatus } from "../studio/addons";
import { argsInfo } from "./argumentos";
import { leerInfo } from "./info";
import { mensajeError } from "./errores";
import type { Info } from "./tipos";

export interface Resultado {
  ok: boolean;
  cancelado: boolean;
  mensaje: string;
}

export interface Motor {
  /** ¿Están instalados yt-dlp y FFmpeg? */
  listo(): Promise<boolean>;
  /** Ofrece instalar lo que falte. */
  instalar(): Promise<boolean>;
  /** Actualiza yt-dlp (YouTube cambia a menudo). Devuelve un texto corto. */
  actualizar(): Promise<string>;
  info(url: string): Promise<Info>;
  carpetas(): Promise<{ musica: string; videos: string }>;
  elegirCarpeta(): Promise<string | null>;
  ffmpegDir(): Promise<string>;
  descargar(id: string, args: string[], progreso: (valor: string) => void): Promise<Resultado>;
  cancelar(id: string): Promise<void>;
  abrir(ruta: string): Promise<void>;
}

const escritorio: Motor = {
  async listo() {
    const [y, f] = await Promise.all([addonStatus("ytdlp"), addonStatus("ffmpeg")]);
    return !!y?.installed && !!f?.installed;
  },
  async instalar() {
    return (await ensureAddon("ytdlp", "CoffeeMusicDownload")) && (await ensureAddon("ffmpeg", "CoffeeMusicDownload"));
  },
  async actualizar() {
    try {
      const out = await invoke<string>("core_addon_run", { id: "ytdlp", args: ["-U"], input: null });
      return /up to date|está actualizado/i.test(out) ? "El motor ya estaba al día." : "Motor de descargas actualizado.";
    } catch {
      return "No se pudo actualizar el motor; se usa la versión instalada.";
    }
  },
  async info(url) {
    try {
      return leerInfo(await invoke<string>("core_addon_run", { id: "ytdlp", args: argsInfo(url), input: null }), url);
    } catch (e) {
      throw new Error(mensajeError(String(e instanceof Error ? e.message : e)));
    }
  },
  async carpetas() {
    const [musica, videos] = await Promise.all([invoke<string>("core_music_dir"), invoke<string>("core_videos_dir")]);
    return { musica, videos };
  },
  elegirCarpeta: () => invoke<string | null>("core_pick_folder", { title: "Carpeta para las descargas" }),
  async ffmpegDir() {
    return (await invoke<string | null>("core_addon_dir", { id: "ffmpeg" })) ?? "";
  },
  async descargar(id, args, progreso) {
    return new Promise<Resultado>((resolve, reject) => {
      const quitar: (() => void)[] = [];
      const fin = (r: Resultado) => {
        quitar.forEach((q) => q());
        resolve(r);
      };
      void (async () => {
        quitar.push(
          await listen<{ id: string; data: Record<string, string> }>("coffee-job-progress", (e) => {
            if (e.payload.id === id && e.payload.data.progress) progreso(e.payload.data.progress);
          }),
          await listen<{ id: string; ok: boolean; cancelled: boolean; message: string }>("coffee-job-ended", (e) => {
            if (e.payload.id !== id) return;
            fin({ ok: e.payload.ok, cancelado: e.payload.cancelled, mensaje: e.payload.ok ? "" : mensajeError(e.payload.message) });
          }),
        );
        try {
          await invoke("core_job_start", { id, addon: "ytdlp", args });
        } catch (e) {
          quitar.forEach((q) => q());
          reject(e);
        }
      })();
    });
  },
  async cancelar(id) {
    await invoke("core_job_cancel", { id });
  },
  async abrir(ruta) {
    await invoke("core_open_external", { target: ruta });
  },
};

// --- Simulación para el navegador ---------------------------------------------------------

const DEMO: Info = {
  tipo: "playlist",
  fuente: "youtube",
  album: false,
  titulo: "Fiesta de fin de año",
  elementos: [
    { id: "a1", url: "https://www.youtube.com/watch?v=a1", titulo: "Canción de apertura", duracion: 215, autor: "Banda Ejemplo", disponible: true },
    { id: "a2", url: "https://www.youtube.com/watch?v=a2", titulo: "Ritmo de medianoche", duracion: 187, autor: "Banda Ejemplo", disponible: true },
    { id: "a3", url: "https://www.youtube.com/watch?v=a3", titulo: "[Private video]", duracion: null, disponible: false },
    { id: "a4", url: "https://www.youtube.com/watch?v=a4-falla", titulo: "Tema que falla", duracion: 240, autor: "Otra banda", disponible: true },
    { id: "a5", url: "https://www.youtube.com/watch?v=a5", titulo: "Cierre de la noche", duracion: 301, autor: "Otra banda", disponible: true },
  ],
};

/** Álbum de YouTube Music tal como lo da yt-dlp (canales «… - Topic», título «Album - …»); pasa por leerInfo. */
const CRUDO_ALBUM = {
  _type: "playlist",
  id: "OLAK5uy_demo",
  title: "Album - Café de madrugada",
  uploader: "Banda Ejemplo - Topic",
  entries: [
    { id: "m1", url: "https://music.youtube.com/watch?v=m1", title: "Primer sorbo", duration: 198, channel: "Banda Ejemplo - Topic" },
    { id: "m2", url: "https://music.youtube.com/watch?v=m2", title: "Molienda lenta", duration: 224, channel: "Banda Ejemplo - Topic" },
    { id: "m3", url: "https://music.youtube.com/watch?v=m3", title: "Espresso a dúo", duration: 176, channel: "Banda Ejemplo - Topic", artists: ["Banda Ejemplo", "Invitada"] },
    { id: "m4", url: "https://music.youtube.com/watch?v=m4", title: "Última taza", duration: 263, channel: "Banda Ejemplo - Topic" },
  ],
};

const timers = new Map<string, () => void>();

const simulado: Motor = {
  listo: async () => localStorage.getItem("cmd-demo-motor") === "1",
  async instalar() {
    localStorage.setItem("cmd-demo-motor", "1");
    return true;
  },
  actualizar: async () => "El motor ya estaba al día.",
  async info(url) {
    await new Promise((r) => setTimeout(r, 150));
    if (/error/.test(url)) throw new Error(mensajeError("ERROR: [youtube] x: Video unavailable"));
    if (/^https:\/\/music\.youtube\.com\//.test(url)) return leerInfo(JSON.stringify(CRUDO_ALBUM), url);
    if (/list=/.test(url)) return DEMO;
    return { tipo: "video", fuente: "youtube", album: false, titulo: "Video de ejemplo", elementos: [{ id: "v1", url, titulo: "Video de ejemplo", duracion: 95, autor: "Canal", fuente: "youtube", disponible: true }] };
  },
  carpetas: async () => ({ musica: "/home/demo/Música", videos: "/home/demo/Videos" }),
  elegirCarpeta: async () => "/home/demo/Escritorio",
  ffmpegDir: async () => "/usr/bin",
  descargar(id, args, progreso) {
    const url = args.at(-1) ?? "";
    const salida = args[args.indexOf("-o") + 1] ?? "";
    const ext = args.includes("--audio-format") ? args[args.indexOf("--audio-format") + 1] : "mp4";
    return new Promise((resolve) => {
      let paso = 0;
      const t = setInterval(() => {
        paso++;
        if (url.includes("falla") && paso === 3) {
          clearInterval(t);
          timers.delete(id);
          return resolve({ ok: false, cancelado: false, mensaje: mensajeError("ERROR: [youtube] x: Video unavailable") });
        }
        if (paso <= 5) progreso(`dl ${paso * 200} 1000 NA`);
        else if (paso === 6) progreso("post ExtractAudio");
        else {
          clearInterval(t);
          timers.delete(id);
          progreso(`done ${salida.replace("%(title)s.%(ext)s", `${id}.${ext}`)}`);
          resolve({ ok: true, cancelado: false, mensaje: "" });
        }
      }, 150);
      timers.set(id, () => {
        clearInterval(t);
        timers.delete(id);
        resolve({ ok: false, cancelado: true, mensaje: "" });
      });
    });
  },
  async cancelar(id) {
    timers.get(id)?.();
  },
  async abrir() {
    /* sin escritorio */
  },
};

export const motor: Motor = isTauri ? escritorio : simulado;
