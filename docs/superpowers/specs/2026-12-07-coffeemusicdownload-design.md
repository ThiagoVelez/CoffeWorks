# CoffeeMusicDownload — diseño

## Por qué

Un amigo del usuario quiere bajar canciones y playlists de YouTube (y a veces videos) a su PC para escucharlas sin internet y usarlas en proyectos o eventos.

## Objetivos

- App nueva **CoffeeMusicDownload** en la categoría **Multimedia** (junto a CoffeeEdit y CoffeeLive). Necesita internet.
- Pegar un enlace de **una canción/video o una playlist** → «Buscar» muestra título, duración y (en playlists) la lista con casillas para desmarcar.
- Formatos: **Música MP3** (320, 192 o 128 kbps; por defecto 320), **Música M4A**, **Video MP4** (1080p, 720p, 480p; por defecto 1080p).
- Carpeta de destino elegible (por defecto Música del usuario para audio, Videos para video). Cada playlist en su propia carpeta, canciones numeradas en su orden («01 - Título.mp3»).
- MP3/M4A con carátula y metadatos (título, artista) incrustados.
- Cola de descargas, una a la vez, con progreso por elemento, cancelar, reintentar y «Abrir carpeta». Un error en una canción no detiene el resto.
- Aviso breve y visible: descargar solo lo que se tiene derecho a guardar; poner música en público puede requerir licencia.

## No objetivos

- Spotify, Apple Music, Deezer, Tidal u otros servicios con protección anticopia (DRM): no se rompe ninguna protección. Si se pega uno de esos enlaces, mensaje claro.
- Reproductor de música, búsqueda dentro de YouTube, descargas en paralelo.

## Enfoque

Único sensato (aprobado): **yt-dlp como complemento nuevo** («Motor de descargas yt-dlp») + el complemento **FFmpeg** existente para convertir a MP3/M4A, unir video+audio en MP4 e incrustar carátulas. Descartados: programar la descarga de YouTube dentro de la app (se rompe con cada cambio de YouTube) y usar webs «convertidoras» (lentas, anuncios, inestables).

- **Instalación:** yt-dlp publica un ejecutable suelto (no ZIP): `yt-dlp.exe` en Windows y `yt-dlp_linux` en Linux, desde `github.com/yt-dlp/yt-dlp/releases/latest/download/`. El sistema de complementos aprende a instalar «binarios directos» (descargar a la carpeta del complemento y, en Linux, `chmod +x`), en vez de apt (la versión de apt suele estar vieja y no funciona con YouTube).
- **Actualización:** al abrir la app (una vez por sesión) se ejecuta `yt-dlp -U` en segundo plano; si falla, se sigue con la versión instalada.
- **Información:** `yt-dlp -J --flat-playlist <url>` (por `core_addon_run`) da la playlist o el video.
- **Descarga:** cada elemento es un trabajo de `core_job_start` (progreso por eventos, cancelable). yt-dlp escribe el progreso en la salida estándar como `progress=…` con `--progress-template`, que es el formato que ya entiende el ejecutor de trabajos.
- **Interfaz de prueba en navegador:** sin Tauri (desarrollo y e2e) la app usa un puente simulado con una playlist de ejemplo.

## Integración en la suite

Icono propio (frambuesa `#c2255c`, nota musical con flecha de descarga), catálogo del Launcher (`apps.rs`, `tauriBridge.ts`, puerto 1446, sin tipo de archivo propio), complemento en `coffee-core/addons.rs` y en el catálogo del Launcher, scripts de build/dev, instalador, CI (cargo y pruebas), README, temas y versión 2.20.0.

## Decisiones del constructor

Textos exactos, distribución de la pantalla y mensajes de error amigables.
