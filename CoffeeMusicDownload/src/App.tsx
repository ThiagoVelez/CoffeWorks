// CoffeeMusicDownload: descarga canciones, álbumes, playlists y videos de YouTube y YouTube Music para escucharlos sin internet.
// Usa los complementos yt-dlp y FFmpeg; cada canción es un trabajo de la cola.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Download,
  FolderOpen,
  ListChecks,
  ListMusic,
  Loader2,
  Minus,
  Music2,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Video,
  X,
} from "lucide-react";
import { askConfirm, DialogHost, toast } from "./studio/Dialogs";
import { appWindow, isTauri } from "./studio/desktop";
import { ThemeSwitch } from "./theme/ThemeSwitch";
import { argsDescarga, carpetaPlaylist, plantillaSalida } from "./descargas/argumentos";
import { normalizarEnlace } from "./descargas/enlaces";
import { enlaceValido } from "./descargas/errores";
import { motor } from "./descargas/motor";
import { leerProgreso } from "./descargas/progreso";
import type { Elemento, Formato, Info, Opciones } from "./descargas/tipos";

const ACENTO = "#c2255c";

const CALIDADES: Record<Formato, { value: string; label: string }[]> = {
  mp3: [
    { value: "320", label: "320 kbps (máxima)" },
    { value: "192", label: "192 kbps" },
    { value: "128", label: "128 kbps (ocupa menos)" },
  ],
  m4a: [{ value: "320", label: "Original de la fuente" }],
  mp4: [
    { value: "1080", label: "Hasta 1080p (Full HD)" },
    { value: "720", label: "Hasta 720p (HD)" },
    { value: "480", label: "Hasta 480p (ocupa menos)" },
  ],
};

type Estado = "espera" | "descargando" | "convirtiendo" | "listo" | "error" | "cancelado";

const enCurso = (estado: Estado) => estado === "espera" || estado === "descargando" || estado === "convirtiendo";

interface Tarea {
  key: string;
  elemento: Elemento;
  opciones: Opciones;
  salida: string;
  carpeta: string;
  estado: Estado;
  fraccion: number | null;
  mensaje: string;
  ruta: string;
}

const duracion = (s: number | null) => (s === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

const Logo = <img src="/app-icon.png" alt="" className="w-8 h-8" draggable={false} />;

export const App: React.FC = () => {
  const [listo, setListo] = useState<boolean | null>(null);
  const [instalando, setInstalando] = useState(false);
  const [url, setUrl] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [opciones, setOpciones] = useState<Opciones>({ formato: "mp3", calidad: "320" });
  const [carpetas, setCarpetas] = useState({ musica: "", videos: "" });
  const [carpetaPropia, setCarpetaPropia] = useState<string | null>(null);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  /** Descargas marcadas para cancelar; null cuando no se está eligiendo. */
  const [paraCancelar, setParaCancelar] = useState<Set<string> | null>(null);
  const [menuCancelar, setMenuCancelar] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const activa = useRef<string | null>(null);
  /** Cancelada justo cuando arrancaba, antes de que el motor tuviera el trabajo. */
  const cancelarAlArrancar = useRef<string | null>(null);
  const actualizado = useRef(false);

  const carpeta = carpetaPropia ?? (opciones.formato === "mp4" ? carpetas.videos : carpetas.musica);

  // Motor instalado; al abrir, se actualiza yt-dlp una vez (YouTube cambia a menudo).
  useEffect(() => {
    void motor.carpetas().then(setCarpetas);
    void motor.listo().then((ok) => {
      setListo(ok);
      if (ok && !actualizado.current) {
        actualizado.current = true;
        void motor.actualizar();
      }
    });
  }, []);

  const instalar = async () => {
    setInstalando(true);
    try {
      const ok = await motor.instalar();
      setListo(ok);
      if (ok) toast("Motor de descargas listo");
    } finally {
      setInstalando(false);
    }
  };

  const actualizarMotor = async () => toast(await motor.actualizar(), "info");

  const buscar = async () => {
    setError(null);
    const motivo = enlaceValido(url);
    if (motivo) return setError(motivo);
    if (!listo) return setError("Primero instala el motor de descargas (arriba).");
    setBuscando(true);
    setInfo(null);
    try {
      const i = await motor.info(normalizarEnlace(url));
      setInfo(i);
      setMarcados(new Set(i.elementos.filter((e) => e.disponible).map((e) => e.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBuscando(false);
    }
  };

  const pegar = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setUrl(t.trim());
    } catch {
      toast("No se pudo leer el portapapeles: pega con Ctrl+V.", "error");
    }
  };

  const cambiarFormato = (formato: Formato) => setOpciones({ formato, calidad: CALIDADES[formato][0].value });

  const elegirCarpeta = async () => {
    const c = await motor.elegirCarpeta();
    if (c) setCarpetaPropia(c);
  };

  const elegidos = useMemo(() => (info ? info.elementos.filter((e) => e.disponible && marcados.has(e.id)) : []), [info, marcados]);

  const descargar = () => {
    if (!info || !elegidos.length) return;
    const dir = info.tipo === "playlist" ? carpetaPlaylist(carpeta, info.titulo) : carpeta;
    const total = info.elementos.length;
    const nuevas: Tarea[] = elegidos.map((e) => ({
      key: `${e.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      elemento: e,
      opciones,
      carpeta: dir,
      salida: plantillaSalida(dir, info.tipo === "playlist" ? info.elementos.indexOf(e) + 1 : null, total),
      estado: "espera",
      fraccion: null,
      mensaje: "",
      ruta: "",
    }));
    setTareas((t) => [...t, ...nuevas]);
    toast(nuevas.length === 1 ? "Añadida a la cola" : `${nuevas.length} canciones añadidas a la cola`, "info");
  };

  const cambiar = useCallback((key: string, cambio: Partial<Tarea>) => setTareas((ts) => ts.map((t) => (t.key === key ? { ...t, ...cambio } : t))), []);

  // Cola: una descarga a la vez, en orden.
  useEffect(() => {
    if (activa.current) return;
    const t = tareas.find((x) => x.estado === "espera");
    if (!t) return;
    activa.current = t.key;
    cambiar(t.key, { estado: "descargando", fraccion: 0, mensaje: "" });
    void (async () => {
      try {
        const args = argsDescarga(t.elemento, t.opciones, t.salida, await motor.ffmpegDir());
        if (cancelarAlArrancar.current === t.key) {
          cambiar(t.key, { estado: "cancelado", fraccion: null });
          return;
        }
        const r = await motor.descargar(t.key, args, (valor) => {
          const p = leerProgreso(valor);
          if (!p) return;
          if (p.fase === "descargando") cambiar(t.key, { estado: "descargando", fraccion: p.fraccion });
          else if (p.fase === "convirtiendo") cambiar(t.key, { estado: "convirtiendo", fraccion: 1 });
          else cambiar(t.key, { ruta: p.ruta });
        });
        cambiar(t.key, r.ok ? { estado: "listo", fraccion: 1 } : r.cancelado ? { estado: "cancelado", fraccion: null } : { estado: "error", mensaje: r.mensaje });
      } catch (e) {
        cambiar(t.key, { estado: "error", mensaje: e instanceof Error ? e.message : String(e) });
      } finally {
        activa.current = null;
        cancelarAlArrancar.current = null;
        setTareas((ts) => [...ts]);
      }
    })();
  }, [tareas, cambiar]);

  const pendientes = tareas.filter((t) => enCurso(t.estado)).length;
  const hechas = tareas.filter((t) => t.estado === "listo").length;

  /**
   * Cancela varias descargas a la vez. Las que esperan se marcan canceladas en el mismo paso, así la
   * cola no arranca la siguiente cuando se detiene la que está bajando.
   */
  const cancelarVarias = useCallback((keys: Set<string>) => {
    setTareas((ts) => ts.map((t) => (keys.has(t.key) && t.estado === "espera" ? { ...t, estado: "cancelado", fraccion: null } : t)));
    if (activa.current && keys.has(activa.current)) {
      cancelarAlArrancar.current = activa.current;
      void motor.cancelar(activa.current);
    }
  }, []);

  const cancelarTodas = async () => {
    setMenuCancelar(false);
    const keys = new Set(tareas.filter((t) => enCurso(t.estado)).map((t) => t.key));
    if (!keys.size) return;
    const ok = await askConfirm({
      title: "Cancelar todas las descargas",
      message: keys.size === 1 ? "Se detiene la descarga que queda en la cola." : `Se detienen las ${keys.size} descargas que quedan en la cola. Las que ya están listas no se borran.`,
      confirmLabel: "Cancelar todas",
      cancelLabel: "Seguir descargando",
      danger: true,
    });
    if (!ok) return;
    cancelarVarias(keys);
    setParaCancelar(null);
    toast(keys.size === 1 ? "Descarga cancelada" : `${keys.size} descargas canceladas`, "info");
  };

  const elegirParaCancelar = () => {
    setMenuCancelar(false);
    setParaCancelar(new Set());
  };

  // Solo cuentan las marcadas que siguen en curso (una pudo terminar mientras se elegía).
  const marcadasCancelar = paraCancelar ? tareas.filter((t) => enCurso(t.estado) && paraCancelar.has(t.key)) : [];

  const cancelarMarcadas = () => {
    if (!marcadasCancelar.length) return;
    cancelarVarias(new Set(marcadasCancelar.map((t) => t.key)));
    toast(marcadasCancelar.length === 1 ? "Descarga cancelada" : `${marcadasCancelar.length} descargas canceladas`, "info");
    setParaCancelar(null);
  };

  // Sin nada en curso no hay qué cancelar: se cierran el menú y la selección.
  useEffect(() => {
    if (pendientes) return;
    setMenuCancelar(false);
    setParaCancelar(null);
  }, [pendientes]);

  // El menú se cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!menuCancelar) return;
    const fuera = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuCancelar(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setMenuCancelar(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [menuCancelar]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#f8f5f6] text-[#2a1d22]" data-app="coffeemusicdownload">
      <header data-tauri-drag-region className="h-14 shrink-0 flex items-center gap-3 px-4 border-b border-[#ecdfe4] bg-white">
        {Logo}
        <div data-tauri-drag-region className="flex flex-col leading-tight">
          <span className="font-bold text-[15px]">CoffeeMusicDownload</span>
          <span className="text-[11px] text-[#7a6670]">Canciones, álbumes y playlists de YouTube y YouTube Music para escuchar sin internet</span>
        </div>
        <div data-tauri-drag-region className="flex-1" />
        {listo && (
          <button type="button" onClick={() => void actualizarMotor()} className="flex items-center gap-1.5 text-xs text-[#7a6670] hover:text-black px-2 h-8 rounded-lg hover:bg-[#f6eef1]" title="YouTube cambia a menudo: si algo deja de bajar, actualiza el motor">
            <RefreshCw size={14} /> Actualizar motor
          </button>
        )}
        <ThemeSwitch />
        {isTauri && (
          <div className="flex items-center gap-0.5 ml-2">
            <button type="button" onClick={() => void appWindow.minimize()} title="Minimizar" className="w-8 h-8 grid place-items-center rounded hover:bg-[#f6eef1]">
              <Minus size={14} />
            </button>
            <button type="button" onClick={() => void appWindow.toggleMaximize()} title="Maximizar" className="w-8 h-8 grid place-items-center rounded hover:bg-[#f6eef1]">
              <Square size={12} />
            </button>
            <button type="button" onClick={() => void appWindow.close()} title="Cerrar" className="w-8 h-8 grid place-items-center rounded hover:bg-red-600 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-auto">
        <div className="max-w-6xl mx-auto px-6 py-6 grid lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
          <section className="flex flex-col gap-4 min-w-0">
            {listo === false && (
              <div className="rounded-2xl border border-[#f0c8d6] bg-[#fdf1f5] p-4 flex flex-wrap items-center gap-3" data-motor>
                <Download size={20} style={{ color: ACENTO }} />
                <div className="flex-1 min-w-[16rem] text-sm">
                  <p className="font-semibold">Falta el motor de descargas</p>
                  <p className="text-[#7a6670]">Se instala una sola vez: yt-dlp (18 MB), que baja de YouTube y YouTube Music, y FFmpeg (90 MB), que convierte a MP3 y MP4.</p>
                </div>
                <button type="button" disabled={instalando} onClick={() => void instalar()} className="h-10 px-5 rounded-xl text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2" style={{ background: ACENTO }} data-instalar>
                  {instalando && <Loader2 size={15} className="animate-spin" />} Instalar
                </button>
              </div>
            )}

            <div className="rounded-2xl bg-white border border-[#ecdfe4] p-5 flex flex-col gap-3">
              <h1 className="text-xl font-bold">¿Qué quieres descargar?</h1>
              <p className="text-sm text-[#7a6670]">Pega el enlace de una canción, un álbum, un video o una playlist completa de YouTube o YouTube Music.</p>
              <div className="flex gap-2">
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void buscar()}
                  placeholder="https://music.youtube.com/playlist?list=…  o  https://www.youtube.com/…"
                  className="flex-1 min-w-0 h-11 rounded-xl border border-[#e2d2d9] bg-white px-3 text-sm outline-none focus:border-[#c2255c]"
                  data-url
                />
                <button type="button" onClick={() => void pegar()} title="Pegar enlace" className="h-11 w-11 grid place-items-center rounded-xl border border-[#e2d2d9] hover:bg-[#f6eef1]">
                  <ClipboardPaste size={17} />
                </button>
                <button type="button" disabled={buscando || !url.trim()} onClick={() => void buscar()} className="h-11 px-5 rounded-xl text-white text-sm font-semibold disabled:opacity-40 flex items-center gap-2" style={{ background: ACENTO }} data-buscar>
                  {buscando ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Buscar
                </button>
              </div>
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 text-red-800 text-sm p-3 flex gap-2" data-error>
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {error}
                </div>
              )}
              <p className="text-[11px] text-[#9a8790]">
                Descarga solo lo que tengas derecho a guardar (música libre, tu propio contenido o lo que el autor permite). Poner música en un evento público puede requerir licencia.
              </p>
            </div>

            {info && (
              <div className="rounded-2xl bg-white border border-[#ecdfe4] p-5 flex flex-col gap-4" data-resultado>
                <div className="flex items-start gap-3">
                  {info.miniatura ? (
                    <img src={info.miniatura} alt="" className={`${info.fuente === "youtube-music" ? "w-16" : "w-28"} h-16 rounded-lg object-cover bg-[#f6eef1]`} />
                  ) : (
                    <span className="w-11 h-11 rounded-xl grid place-items-center shrink-0" style={{ background: "#fbe7ee", color: ACENTO }}>
                      {info.tipo === "playlist" ? <ListMusic size={20} /> : <Music2 size={20} />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] uppercase tracking-wider font-bold text-[#9a8790]" data-etiqueta>
                        {info.tipo === "playlist"
                          ? info.album
                            ? `Álbum · ${info.elementos.length} ${info.elementos.length === 1 ? "canción" : "canciones"}`
                            : `Playlist · ${info.elementos.length} elementos`
                          : info.fuente === "youtube-music"
                            ? "Canción"
                            : "Canción o video"}
                      </p>
                      {info.fuente === "youtube-music" && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#fbe7ee", color: ACENTO }} data-fuente="youtube-music">
                          YouTube Music
                        </span>
                      )}
                    </div>
                    <h2 className="font-bold truncate">{info.titulo}</h2>
                    {info.autor && <p className="text-sm text-[#7a6670] truncate" data-autor>{info.autor}</p>}
                  </div>
                </div>

                {info.tipo === "playlist" && (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3 text-xs text-[#7a6670]">
                      <span>
                        {elegidos.length} de {info.elementos.filter((e) => e.disponible).length} marcadas
                      </span>
                      <button type="button" className="underline" onClick={() => setMarcados(new Set(info.elementos.filter((e) => e.disponible).map((e) => e.id)))}>
                        Marcar todas
                      </button>
                      <button type="button" className="underline" onClick={() => setMarcados(new Set())}>
                        Ninguna
                      </button>
                    </div>
                    <ul className="max-h-80 overflow-auto rounded-xl border border-[#f0e6ea] divide-y divide-[#f4ecef]">
                      {info.elementos.map((e, i) => (
                        <li key={e.id} data-elemento>
                          <label className={`flex items-center gap-3 px-3 h-11 text-sm ${e.disponible ? "cursor-pointer hover:bg-[#fbf6f8]" : "opacity-50"}`}>
                            <input
                              type="checkbox"
                              disabled={!e.disponible}
                              checked={e.disponible && marcados.has(e.id)}
                              onChange={(ev) =>
                                setMarcados((m) => {
                                  const n = new Set(m);
                                  if (ev.target.checked) n.add(e.id);
                                  else n.delete(e.id);
                                  return n;
                                })
                              }
                              style={{ accentColor: ACENTO }}
                            />
                            <span className="w-7 text-right text-xs text-[#9a8790] tabular-nums">{i + 1}</span>
                            <span className="flex-1 min-w-0 truncate">
                              {e.disponible ? e.titulo : "No disponible (video privado o borrado)"}
                              {e.autor && <span className="text-[#9a8790]"> · {e.autor}</span>}
                            </span>
                            <span className="text-xs text-[#9a8790] tabular-nums">{duracion(e.duracion)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1 text-xs text-[#5d4a52]">
                    Formato
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f6eef1]" role="radiogroup">
                      {(
                        [
                          ["mp3", "Música MP3", Music2],
                          ["m4a", "Música M4A", Music2],
                          ["mp4", "Video MP4", Video],
                        ] as const
                      ).map(([f, label, Icono]) => (
                        <button
                          key={f}
                          type="button"
                          role="radio"
                          aria-checked={opciones.formato === f}
                          onClick={() => cambiarFormato(f)}
                          className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${opciones.formato === f ? "bg-white shadow-sm" : "text-[#7a6670]"}`}
                          style={opciones.formato === f ? { color: ACENTO } : undefined}
                          data-formato={f}
                        >
                          <Icono size={14} /> {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex flex-col gap-1 text-xs text-[#5d4a52]">
                    Calidad
                    <select value={opciones.calidad} onChange={(e) => setOpciones({ ...opciones, calidad: e.target.value })} className="h-11 rounded-xl border border-[#e2d2d9] bg-white px-2 text-sm" data-calidad>
                      {CALIDADES[opciones.formato].map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[14rem] flex items-center gap-2 text-sm">
                    <FolderOpen size={16} className="text-[#9a8790] shrink-0" />
                    <span className="truncate" title={carpeta} data-carpeta>
                      {carpeta || "Carpeta del usuario"}
                      {info.tipo === "playlist" && <span className="text-[#9a8790]"> / {info.titulo}</span>}
                    </span>
                    <button type="button" onClick={() => void elegirCarpeta()} className="text-xs font-semibold underline" style={{ color: ACENTO }}>
                      Cambiar
                    </button>
                  </div>
                  <button type="button" disabled={!elegidos.length} onClick={descargar} className="h-11 px-6 rounded-xl text-white font-semibold disabled:opacity-40 flex items-center gap-2" style={{ background: ACENTO }} data-descargar>
                    <Download size={16} /> Descargar {elegidos.length > 1 ? elegidos.length : ""}
                  </button>
                </div>
              </div>
            )}
          </section>

          <aside className="rounded-2xl bg-white border border-[#ecdfe4] p-4 flex flex-col gap-3 lg:sticky lg:top-6" data-cola>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm">Descargas</h2>
              <span className="flex-1 text-xs text-[#9a8790]">{tareas.length ? `${hechas} listas${pendientes ? ` · ${pendientes} en curso` : ""}` : ""}</span>
              {pendientes > 0 && !paraCancelar && (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuCancelar((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={menuCancelar}
                    className="h-8 px-2.5 rounded-lg border border-[#e2d2d9] text-xs font-semibold flex items-center gap-1 hover:bg-[#f6eef1]"
                    data-menu-cancelar
                  >
                    Cancelar <ChevronDown size={13} />
                  </button>
                  {menuCancelar && (
                    <div role="menu" className="absolute right-0 top-9 z-10 w-60 rounded-xl border border-[#ecdfe4] bg-white shadow-lg p-1 flex flex-col">
                      <button type="button" role="menuitem" onClick={elegirParaCancelar} className="flex items-center gap-2 px-3 h-9 rounded-lg text-sm text-left hover:bg-[#f6eef1]" data-elegir-cancelar>
                        <ListChecks size={15} className="text-[#7a6670]" /> Elegir cuáles cancelar
                      </button>
                      <button type="button" role="menuitem" onClick={() => void cancelarTodas()} className="flex items-center gap-2 px-3 h-9 rounded-lg text-sm text-left text-red-700 hover:bg-red-50" data-cancelar-todas>
                        <X size={15} /> Cancelar todas ({pendientes})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {paraCancelar && (
              <div className="rounded-xl border border-[#f0c8d6] bg-[#fdf1f5] p-3 flex flex-col gap-2 text-xs" data-seleccion-cancelar>
                <p className="text-[#5d4a52]">Marca las descargas que quieres cancelar.</p>
                <div className="flex items-center gap-3 text-[#7a6670]">
                  <span>
                    {marcadasCancelar.length} de {pendientes} marcadas
                  </span>
                  <button type="button" className="underline" onClick={() => setParaCancelar(new Set(tareas.filter((t) => enCurso(t.estado)).map((t) => t.key)))}>
                    Marcar todas
                  </button>
                  <button type="button" className="underline" onClick={() => setParaCancelar(new Set())}>
                    Ninguna
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!marcadasCancelar.length}
                    onClick={cancelarMarcadas}
                    className="h-9 px-4 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-40"
                    data-cancelar-marcadas
                  >
                    Cancelar {marcadasCancelar.length ? marcadasCancelar.length : ""}
                  </button>
                  <button type="button" onClick={() => setParaCancelar(null)} className="h-9 px-4 rounded-lg border border-[#e2d2d9] bg-white font-semibold" data-volver>
                    Volver
                  </button>
                </div>
              </div>
            )}
            {!tareas.length && <p className="text-sm text-[#9a8790] py-6 text-center">Aquí aparecerán tus descargas.</p>}
            <ul className="flex flex-col gap-2 max-h-[calc(100vh-13rem)] overflow-auto">
              {tareas.map((t) => (
                <TareaFila
                  key={t.key}
                  t={t}
                  marcada={paraCancelar && enCurso(t.estado) ? paraCancelar.has(t.key) : null}
                  onMarcar={(v) =>
                    setParaCancelar((m) => {
                      if (!m) return m;
                      const n = new Set(m);
                      if (v) n.add(t.key);
                      else n.delete(t.key);
                      return n;
                    })
                  }
                  onCancelar={() => cancelarVarias(new Set([t.key]))}
                  onReintentar={() => cambiar(t.key, { estado: "espera", mensaje: "", fraccion: null })}
                  onAbrir={() => void motor.abrir(t.carpeta)}
                />
              ))}
            </ul>
            {tareas.some((t) => t.estado === "listo" || t.estado === "cancelado") && (
              <button type="button" className="self-start text-xs underline text-[#7a6670]" onClick={() => setTareas((ts) => ts.filter((t) => t.estado !== "listo" && t.estado !== "cancelado"))}>
                Quitar las terminadas
              </button>
            )}
          </aside>
        </div>
      </main>
      <DialogHost />
    </div>
  );
};

const TEXTO: Record<Estado, string> = {
  espera: "En espera",
  descargando: "Descargando",
  convirtiendo: "Convirtiendo…",
  listo: "Listo",
  error: "Error",
  cancelado: "Cancelada",
};

const TareaFila: React.FC<{
  t: Tarea;
  /** null: no se está eligiendo qué cancelar (o la descarga ya terminó). */
  marcada: boolean | null;
  onMarcar: (v: boolean) => void;
  onCancelar: () => void;
  onReintentar: () => void;
  onAbrir: () => void;
}> = ({ t, marcada, onMarcar, onCancelar, onReintentar, onAbrir }) => {
  const Fila = marcada === null ? "div" : "label";
  return (
    <li
      className={`rounded-xl border p-3 flex flex-col gap-1.5 text-sm ${marcada ? "border-[#f0c8d6] bg-[#fdf1f5]" : "border-[#f0e6ea]"}`}
      data-tarea
      data-estado={t.estado}
      data-ruta={t.ruta}
    >
      <Fila className={`flex items-center gap-2 ${marcada === null ? "" : "cursor-pointer"}`}>
        {marcada !== null && (
          <input type="checkbox" checked={marcada} onChange={(e) => onMarcar(e.target.checked)} style={{ accentColor: ACENTO }} aria-label={`Marcar «${t.elemento.titulo}» para cancelar`} data-marcar-cancelar />
        )}
        {t.estado === "listo" ? (
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
        ) : t.estado === "error" ? (
          <AlertTriangle size={16} className="text-red-600 shrink-0" />
        ) : t.opciones.formato === "mp4" ? (
          <Video size={16} className="text-[#9a8790] shrink-0" />
        ) : (
          <Music2 size={16} className="text-[#9a8790] shrink-0" />
        )}
        <span className="flex-1 min-w-0 truncate" title={t.elemento.titulo}>
          {t.elemento.titulo}
        </span>
        <span className="text-[10px] uppercase font-bold text-[#9a8790]">{t.opciones.formato}</span>
      </Fila>
      {(t.estado === "descargando" || t.estado === "convirtiendo") && (
        <div className="h-1.5 rounded-full bg-[#f4e6ec] overflow-hidden">
          <div className={`h-full transition-all ${t.fraccion === null ? "w-1/3 animate-pulse" : ""}`} style={{ width: t.fraccion === null ? undefined : `${Math.round(t.fraccion * 100)}%`, background: ACENTO }} />
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-[#7a6670]">
        <span className="flex-1 min-w-0">
          {TEXTO[t.estado]}
          {t.estado === "descargando" && t.fraccion !== null && ` ${Math.round(t.fraccion * 100)} %`}
          {t.estado === "error" && <span className="block text-red-700">{t.mensaje}</span>}
        </span>
        {enCurso(t.estado) && marcada === null && (
          <button type="button" onClick={onCancelar} className="underline" data-cancelar>
            Cancelar
          </button>
        )}
        {(t.estado === "error" || t.estado === "cancelado") && (
          <button type="button" onClick={onReintentar} className="flex items-center gap-1 underline" data-reintentar>
            <RotateCcw size={12} /> Reintentar
          </button>
        )}
        {t.estado === "listo" && (
          <button type="button" onClick={onAbrir} className="flex items-center gap-1 font-semibold" style={{ color: ACENTO }} data-abrir>
            <FolderOpen size={12} /> Abrir carpeta
          </button>
        )}
      </div>
    </li>
  );
};
