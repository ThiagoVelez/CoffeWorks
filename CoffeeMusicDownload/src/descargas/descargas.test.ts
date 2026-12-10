import { test } from "node:test";
import assert from "node:assert/strict";
import { argsDescarga, argsInfo, carpetaPlaylist, plantillaSalida } from "./argumentos";
import { esEnlaceAlbum, esYouTubeMusic, normalizarEnlace, sinTopic } from "./enlaces";
import { leerProgreso } from "./progreso";
import { leerInfo } from "./info";
import { enlaceValido, mensajeError } from "./errores";

const item = { id: "abc", url: "https://www.youtube.com/watch?v=abc", titulo: "Canción", duracion: 200 };

test("argsInfo pide la lista plana en JSON", () => {
  assert.deepEqual(argsInfo("https://youtu.be/x"), ["-J", "--flat-playlist", "--no-warnings", "https://youtu.be/x"]);
});

test("MP3 a 320 kbps con carátula y metadatos, sin playlist y con ffmpeg", () => {
  const a = argsDescarga(item, { formato: "mp3", calidad: "320" }, "/ruta/salida/01 - %(title)s.%(ext)s", "/addons/ffmpeg");
  const par = (k: string) => a[a.indexOf(k) + 1];
  assert.equal(par("-f"), "bestaudio/best");
  assert.ok(a.includes("-x"));
  assert.equal(par("--audio-format"), "mp3");
  assert.equal(par("--audio-quality"), "320K");
  for (const f of ["--embed-thumbnail", "--embed-metadata", "--no-playlist", "--newline", "--no-simulate", "--windows-filenames"]) assert.ok(a.includes(f), f);
  assert.equal(par("--ffmpeg-location"), "/addons/ffmpeg");
  assert.equal(par("-o"), "/ruta/salida/01 - %(title)s.%(ext)s");
  assert.equal(a.at(-1), item.url);
});

test("M4A sin recodificar la calidad", () => {
  const a = argsDescarga(item, { formato: "m4a", calidad: "320" }, "o", "f");
  assert.equal(a[a.indexOf("--audio-format") + 1], "m4a");
  assert.ok(!a.includes("--audio-quality"));
});

test("MP4 hasta 720p une video y audio en MP4", () => {
  const a = argsDescarga(item, { formato: "mp4", calidad: "720" }, "o", "f");
  assert.match(a[a.indexOf("-f") + 1], /^bv\*\[height<=720\]/);
  assert.equal(a[a.indexOf("--merge-output-format") + 1], "mp4");
  assert.ok(!a.includes("-x"));
});

test("plantilla de salida: numerada en playlists y carpeta sin caracteres prohibidos", () => {
  assert.equal(carpetaPlaylist("C:\\Música", 'Mix: "Fiesta" 2026/2027?'), "C:\\Música\\Mix Fiesta 2026-2027");
  assert.equal(carpetaPlaylist("/home/a/Música", "  "), "/home/a/Música/Playlist");
  assert.equal(plantillaSalida("/m/Lista", 3, 12), "/m/Lista/03 - %(title)s.%(ext)s");
  assert.equal(plantillaSalida("/m/Lista", 7, 150), "/m/Lista/007 - %(title)s.%(ext)s");
  assert.equal(plantillaSalida("C:\\Música", null, 1), "C:\\Música\\%(title)s.%(ext)s");
});

test("progreso: descargando, convirtiendo y listo", () => {
  assert.deepEqual(leerProgreso("dl 500 1000 NA"), { fase: "descargando", fraccion: 0.5 });
  assert.deepEqual(leerProgreso("dl 250 NA 1000.0"), { fase: "descargando", fraccion: 0.25 });
  assert.deepEqual(leerProgreso("dl 250 NA NA"), { fase: "descargando", fraccion: null });
  assert.deepEqual(leerProgreso("post ExtractAudio"), { fase: "convirtiendo" });
  assert.deepEqual(leerProgreso("done /m/Lista/01 - Canción.mp3"), { fase: "listo", ruta: "/m/Lista/01 - Canción.mp3" });
  assert.equal(leerProgreso("otra cosa"), null);
});

test("info de una playlist", () => {
  const i = leerInfo(JSON.stringify({ _type: "playlist", title: "Fiesta", entries: [
    { id: "a", url: "https://www.youtube.com/watch?v=a", title: "Uno", duration: 61.5, channel: "Banda" },
    { id: "b", title: "[Private video]", duration: null },
    { id: "c", title: "Tres", duration: 120 },
  ] }));
  assert.equal(i.tipo, "playlist");
  assert.equal(i.titulo, "Fiesta");
  assert.deepEqual(i.elementos.map((e) => [e.titulo, e.duracion, e.disponible]), [["Uno", 62, true], ["[Private video]", null, false], ["Tres", 120, true]]);
  assert.equal(i.elementos[2].url, "https://www.youtube.com/watch?v=c");
  assert.equal(i.elementos[0].autor, "Banda");
});

test("info de un solo video", () => {
  const i = leerInfo(JSON.stringify({ _type: "video", id: "z", title: "Solo", duration: 30, webpage_url: "https://www.youtube.com/watch?v=z", uploader: "Yo", thumbnail: "https://i/x.jpg" }));
  assert.equal(i.tipo, "video");
  assert.equal(i.elementos.length, 1);
  assert.equal(i.elementos[0].url, "https://www.youtube.com/watch?v=z");
  assert.equal(i.miniatura, "https://i/x.jpg");
});

test("enlaces: vacíos o servicios con protección anticopia", () => {
  assert.equal(enlaceValido("https://www.youtube.com/playlist?list=PL1"), null);
  assert.equal(enlaceValido("youtube.com/watch?v=1"), null);
  assert.match(enlaceValido("hola")!, /Pega un enlace/);
  assert.match(enlaceValido("https://open.spotify.com/playlist/1")!, /Spotify/);
  assert.match(enlaceValido("https://music.apple.com/x")!, /protección anticopia/);
});

test("errores de yt-dlp en palabras simples", () => {
  assert.match(mensajeError("ERROR: [youtube] x: Private video. Sign in"), /privado/);
  assert.match(mensajeError("ERROR: [youtube] x: Video unavailable"), /no está disponible/);
  assert.match(mensajeError("ERROR: Sign in to confirm your age"), /edad/);
  assert.match(mensajeError("ERROR: unable to download video data: HTTP Error 403: Forbidden"), /actualiz/);
  assert.match(mensajeError("ERROR: Unsupported URL: https://x"), /no es compatible/);
  assert.match(mensajeError("urlopen error [Errno 11001] getaddrinfo failed"), /internet/);
  assert.equal(mensajeError("algo raro"), "algo raro");
});

// --- YouTube Music ---------------------------------------------------------------------------

test("enlaces: añade https, quita el rastreo y la radio automática", () => {
  assert.equal(normalizarEnlace("music.youtube.com/watch?v=abc&si=XyZ"), "https://music.youtube.com/watch?v=abc");
  assert.equal(normalizarEnlace(" https://youtu.be/abc?si=XyZ "), "https://youtu.be/abc");
  // Canción abierta desde una radio o mix: solo esa canción.
  assert.equal(normalizarEnlace("https://music.youtube.com/watch?v=abc&list=RDAMVMabc&si=1"), "https://music.youtube.com/watch?v=abc");
  assert.equal(normalizarEnlace("https://www.youtube.com/watch?v=abc&list=RDabc&start_radio=1&index=2"), "https://www.youtube.com/watch?v=abc");
  // Las playlists y álbumes de verdad se quedan como están.
  assert.equal(normalizarEnlace("https://music.youtube.com/playlist?list=OLAK5uy_abc&si=1"), "https://music.youtube.com/playlist?list=OLAK5uy_abc");
  assert.equal(normalizarEnlace("https://www.youtube.com/watch?v=abc&list=PL123"), "https://www.youtube.com/watch?v=abc&list=PL123");
  assert.equal(normalizarEnlace("https://music.youtube.com/browse/MPREb_abc"), "https://music.youtube.com/browse/MPREb_abc");
  assert.equal(normalizarEnlace("music.youtube.com/channel/UCabc"), "https://music.youtube.com/channel/UCabc");
  // Otros sitios: solo se añade https.
  assert.equal(normalizarEnlace("ejemplo.com/a?si=1"), "https://ejemplo.com/a?si=1");
});

test("enlaces: YouTube Music y álbumes", () => {
  assert.ok(esYouTubeMusic("music.youtube.com/watch?v=a"));
  assert.ok(esYouTubeMusic("https://MUSIC.youtube.com/playlist?list=PL1"));
  assert.ok(!esYouTubeMusic("https://www.youtube.com/watch?v=a"));
  assert.ok(!esYouTubeMusic(undefined));
  assert.ok(esEnlaceAlbum("https://music.youtube.com/playlist?list=OLAK5uy_abc"));
  assert.ok(esEnlaceAlbum("https://music.youtube.com/browse/MPREb_abc"));
  assert.ok(!esEnlaceAlbum("https://music.youtube.com/playlist?list=PL1"));
  assert.ok(!esEnlaceAlbum("https://music.youtube.com/channel/UCabc"));
  for (const u of ["music.youtube.com/watch?v=a", "https://music.youtube.com/browse/MPREb_x", "https://music.youtube.com/channel/UCx"]) assert.equal(enlaceValido(u), null, u);
});

test("artistas sin « - Topic»", () => {
  assert.equal(sinTopic("Daft Punk - Topic"), "Daft Punk");
  assert.equal(sinTopic("Topic Band"), "Topic Band");
  assert.equal(sinTopic(undefined), undefined);
});

test("info de un álbum de YouTube Music", () => {
  const i = leerInfo(
    JSON.stringify({ _type: "playlist", id: "OLAK5uy_x", title: "Album - Discovery", uploader: "Daft Punk - Topic", entries: [
      { id: "a", url: "https://music.youtube.com/watch?v=a", title: "One More Time", duration: 320, channel: "Daft Punk - Topic" },
      { id: "b", title: "Digital Love", uploader: "Daft Punk - Topic", artists: ["Daft Punk", "Invitado"] },
      { id: "c", title: "Video", track: "Harder, Better", artist: "Daft Punk", album: "Discovery", channel: "Daft Punk - Topic" },
    ] }),
    "https://music.youtube.com/playlist?list=OLAK5uy_x",
  );
  assert.equal(i.fuente, "youtube-music");
  assert.equal(i.album, true);
  assert.equal(i.titulo, "Discovery");
  assert.equal(i.autor, "Daft Punk");
  assert.deepEqual(i.elementos.map((e) => e.autor), ["Daft Punk", "Daft Punk, Invitado", "Daft Punk"]);
  assert.equal(i.elementos[1].url, "https://music.youtube.com/watch?v=b");
  assert.equal(i.elementos[2].titulo, "Harder, Better");
  assert.equal(i.elementos[2].album, "Discovery");
  assert.ok(i.elementos.every((e) => e.fuente === "youtube-music"));
});

test("fuente: YouTube normal, y álbum desde /browse/ aunque yt-dlp redirija", () => {
  const yt = leerInfo(JSON.stringify({ _type: "playlist", id: "PL1", title: "Album - no es álbum", entries: [] }), "https://www.youtube.com/playlist?list=PL1");
  assert.equal(yt.fuente, "youtube");
  assert.equal(yt.album, false);
  assert.equal(yt.titulo, "Album - no es álbum");
  const browse = leerInfo(JSON.stringify({ _type: "playlist", id: "OLAK5uy_z", title: "Álbum: Nombre", webpage_url: "https://www.youtube.com/playlist?list=OLAK5uy_z", entries: [] }), "https://music.youtube.com/browse/MPREb_z");
  assert.equal(browse.fuente, "youtube-music");
  assert.equal(browse.album, true);
  assert.equal(browse.titulo, "Nombre");
  const cancion = leerInfo(JSON.stringify({ _type: "video", id: "s", title: "t", webpage_url: "https://music.youtube.com/watch?v=s", channel: "Artista - Topic" }));
  assert.equal(cancion.fuente, "youtube-music");
  assert.equal(cancion.autor, "Artista");
});

test("YouTube Music: carátula cuadrada en audio; YouTube normal y MP4 sin recorte", () => {
  const musica = { url: "https://music.youtube.com/watch?v=a", fuente: "youtube-music" as const };
  for (const formato of ["mp3", "m4a"] as const) {
    const a = argsDescarga(musica, { formato, calidad: "320" }, "o", "f");
    assert.equal(a[a.indexOf("--convert-thumbnails") + 1], "jpg");
    // Un solo argumento: yt-dlp lo separa con shlex y ffmpeg recibe crop='…':'…' entero.
    assert.equal(a[a.indexOf("--ppa") + 1], `ThumbnailsConvertor+ffmpeg_o:-c:v mjpeg -vf crop="'if(gt(ih,iw),iw,ih)':'if(gt(iw,ih),ih,iw)'"`);
    assert.ok(a.includes("--embed-thumbnail") && a.includes("--embed-metadata"));
    assert.equal(a.at(-1), musica.url);
  }
  assert.ok(!argsDescarga(item, { formato: "mp3", calidad: "320" }, "o", "f").includes("--ppa"));
  assert.ok(!argsDescarga(musica, { formato: "mp4", calidad: "720" }, "o", "f").includes("--ppa"));
});

test("metadatos: el artista que falta sale del canal sin « - Topic»", () => {
  for (const formato of ["mp3", "mp4"] as const) {
    const a = argsDescarga(item, { formato, calidad: "720" }, "o", "f");
    assert.equal(a[a.indexOf("--parse-metadata") + 1], "%(artist,uploader|)s:(?P<artist>.+?)(?: - Topic)?$");
  }
});

test("errores de YouTube Music", () => {
  assert.match(mensajeError("ERROR: [youtube] abc: This video is only available to Music Premium members"), /YouTube Music Premium/);
  assert.match(mensajeError("ERROR: [youtube] abc: Music Premium members only"), /Premium/);
  assert.match(mensajeError("ERROR: [youtube] abc: Join this channel to get access to members-only content"), /miembros del canal/);
  assert.match(mensajeError("ERROR: Unsupported URL: https://x"), /YouTube Music/);
  assert.match(enlaceValido("https://open.spotify.com/track/1")!, /YouTube o YouTube Music/);
  assert.match(enlaceValido("hola")!, /YouTube Music/);
});
