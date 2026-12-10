// Tipos compartidos de CoffeeMusicDownload.

export type Formato = "mp3" | "m4a" | "mp4";

/** De dónde viene el enlace: YouTube normal o YouTube Music (music.youtube.com). */
export type Fuente = "youtube" | "youtube-music";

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
  album?: string;
  fuente?: Fuente;
  /** Falso en videos privados o borrados de una playlist. */
  disponible: boolean;
}

export interface Info {
  tipo: "playlist" | "video";
  fuente: Fuente;
  /** Playlist que es un álbum (`OLAK5uy_…` o `/browse/MPREb_…`). */
  album: boolean;
  titulo: string;
  /** Artista del álbum o canal de la playlist, si se sabe. */
  autor?: string;
  miniatura?: string;
  elementos: Elemento[];
}
