import { test } from "node:test";
import assert from "node:assert/strict";
import { argsDescarga, argsInfo, carpetaPlaylist, plantillaSalida } from "./argumentos";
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
