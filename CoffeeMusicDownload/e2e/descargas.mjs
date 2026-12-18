// Prueba de extremo a extremo de CoffeeMusicDownload en el navegador (motor simulado).
// Uso: npm run e2e   (arranca Vite en el puerto 1446 si no está corriendo). CAPTURA=/carpeta guarda capturas.

import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const URL_APP = "http://localhost:1446/";

async function servidor() {
  try {
    await fetch(URL_APP);
    return null;
  } catch {
    const p = spawn("npx", ["vite", "--port", "1446", "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try { await fetch(URL_APP); return p; } catch { /* aún no */ }
    }
    throw new Error("Vite no arrancó");
  }
}

const paso = (t) => console.log(`✓ ${t}`);
const captura = process.env.CAPTURA;

const vite = await servidor();
const nav = await chromium.launch();
try {
  const p = await nav.newPage({ viewport: { width: 1280, height: 860 } });
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(URL_APP);

  await p.waitForSelector("[data-motor]");
  if (captura) await p.screenshot({ path: `${captura}/musica-inicio.png` });
  await p.click("[data-instalar]");
  await p.waitForSelector("[data-motor]", { state: "detached" });
  paso("sin motor ofrece instalarlo; al instalar desaparece el aviso");

  await p.fill("[data-url]", "https://open.spotify.com/playlist/37i9");
  await p.click("[data-buscar]");
  assert.match(await p.locator("[data-error]").textContent(), /Spotify/);
  paso("un enlace de Spotify explica que tiene protección anticopia");

  await p.fill("[data-url]", "https://www.youtube.com/playlist?list=PL123");
  await p.press("[data-url]", "Enter");
  await p.waitForSelector("[data-resultado]");
  assert.equal(await p.locator("[data-elemento]").count(), 5);
  assert.equal(await p.locator("[data-elemento] input:disabled").count(), 1);
  await p.locator("[data-elemento]").nth(1).locator("input").uncheck();
  assert.match(await p.locator("[data-descargar]").textContent(), /Descargar 3/);
  assert.equal(await p.locator("[data-calidad]").inputValue(), "320");
  assert.match(await p.locator("[data-carpeta]").textContent(), /Música/);
  paso("playlist: 5 canciones, la privada no se puede marcar, se desmarca una");
  if (captura) await p.screenshot({ path: `${captura}/musica-playlist.png` });

  await p.click("[data-descargar]");
  await p.waitForFunction(() => document.querySelectorAll('[data-tarea][data-estado="listo"], [data-tarea][data-estado="error"]').length === 3, null, { timeout: 30000 });
  const listos = p.locator('[data-tarea][data-estado="listo"]');
  assert.equal(await listos.count(), 2);
  const rutas = await listos.evaluateAll((els) => els.map((e) => e.getAttribute("data-ruta")));
  assert.ok(rutas.some((r) => r.startsWith("/home/demo/Música/Fiesta de fin de año/05 - ")), rutas.join(" | "));
  assert.ok(rutas.some((r) => r.startsWith("/home/demo/Música/Fiesta de fin de año/01 - ")), rutas.join(" | "));
  assert.match(await p.locator('[data-tarea][data-estado="error"]').textContent(), /no está disponible/);
  paso("se descargan en orden, numeradas en su carpeta; el error de una no frena las demás");
  if (captura) await p.screenshot({ path: `${captura}/musica-cola.png` });

  await p.fill("[data-url]", "https://www.youtube.com/watch?v=abc");
  await p.click("[data-buscar]");
  await p.waitForSelector("[data-resultado]");
  await p.click('[data-formato="mp4"]');
  assert.equal(await p.locator("[data-calidad]").inputValue(), "1080");
  assert.match(await p.locator("[data-carpeta]").textContent(), /Videos/);
  await p.click("[data-descargar]");
  await p.locator('[data-tarea][data-estado="descargando"] [data-cancelar]').first().click();
  await p.waitForSelector('[data-tarea][data-estado="cancelado"]');
  paso("video MP4 1080p a la carpeta Videos, y se puede cancelar");

  await p.click('[data-tarea][data-estado="cancelado"] [data-reintentar]');
  await p.waitForFunction(() => document.querySelectorAll('[data-tarea][data-estado="listo"]').length === 3, null, { timeout: 30000 });
  paso("reintentar una cancelada la descarga");

  assert.equal(await p.locator("[data-fuente]").count(), 0);
  await p.fill("[data-url]", "music.youtube.com/playlist?list=OLAK5uy_demo&si=rastreo");
  await p.click("[data-buscar]");
  await p.waitForSelector('[data-fuente="youtube-music"]');
  assert.match(await p.locator("[data-etiqueta]").textContent(), /Álbum · 4 canciones/);
  assert.equal(await p.locator("[data-resultado] h2").textContent(), "Café de madrugada");
  assert.equal(await p.locator("[data-autor]").textContent(), "Banda Ejemplo");
  assert.equal(await p.locator("[data-elemento]").count(), 4);
  const lista = await p.locator("[data-elemento]").allTextContents();
  assert.ok(lista.every((t) => !/Topic/.test(t)), lista.join(" | "));
  assert.match(lista[2], /Banda Ejemplo, Invitada/);
  await p.click('[data-formato="mp3"]');
  await p.click("[data-descargar]");
  await p.waitForFunction(() => document.querySelectorAll('[data-tarea][data-estado="listo"]').length === 7, null, { timeout: 30000 });
  const rutasAlbum = await p.locator('[data-tarea][data-estado="listo"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-ruta")));
  assert.ok(rutasAlbum.some((r) => r.startsWith("/home/demo/Música/Café de madrugada/04 - ")), rutasAlbum.join(" | "));
  paso("álbum de YouTube Music: insignia, «Álbum · 4 canciones», artistas sin «Topic» y descarga en su carpeta");
  if (captura) await p.screenshot({ path: `${captura}/musica-youtube-music.png` });

  // Cancelar varias a la vez: elegir cuáles, o todas.
  const contar = (estado) => p.locator(`[data-tarea][data-estado="${estado}"]`).count();
  const enCola = () => p.evaluate(() => document.querySelectorAll('[data-tarea][data-estado="espera"], [data-tarea][data-estado="descargando"], [data-tarea][data-estado="convirtiendo"]').length);
  const listosAntes = await contar("listo");
  await p.fill("[data-url]", "https://www.youtube.com/playlist?list=PL123");
  await p.click("[data-buscar]");
  await p.waitForSelector("[data-resultado]");
  await p.click("[data-descargar]");
  await p.click("[data-menu-cancelar]");
  await p.click("[data-elegir-cancelar]");
  await p.waitForSelector("[data-seleccion-cancelar]");
  const casillas = p.locator('[data-tarea][data-estado="espera"] [data-marcar-cancelar]');
  assert.equal(await casillas.count(), 3);
  await casillas.nth(1).check();
  await casillas.nth(2).check();
  assert.match(await p.locator("[data-cancelar-marcadas]").textContent(), /Cancelar 2/);
  if (captura) await p.screenshot({ path: `${captura}/musica-elegir-cancelar.png` });
  await p.click("[data-cancelar-marcadas]");
  await p.waitForSelector("[data-seleccion-cancelar]", { state: "detached" });
  assert.equal(await contar("cancelado"), 2);
  await p.waitForFunction(() => !document.querySelector('[data-tarea][data-estado="espera"], [data-tarea][data-estado="descargando"], [data-tarea][data-estado="convirtiendo"]'), null, { timeout: 30000 });
  assert.equal(await contar("listo"), listosAntes + 2);
  assert.equal(await contar("cancelado"), 2);
  paso("elegir cuáles cancelar: las marcadas se cancelan y las demás siguen bajando");

  await p.click("[data-descargar]");
  assert.equal(await enCola(), 4);
  await p.click("[data-menu-cancelar]");
  assert.match(await p.locator("[data-cancelar-todas]").textContent(), /Cancelar todas \(4\)/);
  if (captura) await p.screenshot({ path: `${captura}/musica-menu-cancelar.png` });
  await p.click("[data-cancelar-todas]");
  await p.getByRole("button", { name: "Seguir descargando" }).click();
  assert.equal(await enCola(), 4);
  await p.click("[data-menu-cancelar]");
  await p.click("[data-cancelar-todas]");
  await p.getByRole("button", { name: "Cancelar todas", exact: true }).click();
  await p.waitForFunction(() => !document.querySelector('[data-tarea][data-estado="espera"], [data-tarea][data-estado="descargando"], [data-tarea][data-estado="convirtiendo"]'), null, { timeout: 5000 });
  await p.waitForTimeout(1500);
  assert.equal(await enCola(), 0);
  assert.equal(await contar("cancelado"), 6);
  assert.equal(await contar("listo"), listosAntes + 2);
  assert.equal(await p.locator("[data-menu-cancelar]").count(), 0);
  paso("cancelar todas pide confirmación y detiene la cola entera sin tocar las listas");

  assert.deepEqual(errores, []);
} finally {
  await nav.close();
  vite?.kill();
}
