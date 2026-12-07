// Tipos compartidos de CoffeeMusicDownload.

export type Formato = "mp3" | "m4a" | "mp4";

export interface Opciones {
  formato: Formato;
  /** MP3: kbps ("320", "192", "128"). MP4: alto máximo ("1080", "720", "480"). */
  calidad: string;
}

export interface Elemento {
  id: string;
  url: string;
  titulo: string;
  /** Segundos, o null si no se sabe. */
  duracion: number | null;
  autor?: string;
  /** Falso en videos privados o borrados de una playlist. */
  disponible: boolean;
}

export interface Info {
  tipo: "playlist" | "video";
  titulo: string;
  miniatura?: string;
  elementos: Elemento[];
}
