// Prueba de extremo a extremo de «Comprimir archivos» en el navegador.
// Uso: npm run e2e   (arranca Vite en el puerto 1442 si no está corriendo). CAPTURA=/carpeta guarda capturas.

import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const URL_APP = "http://localhost:1442/";

async function servidor() {
  try {
    await fetch(URL_APP);
    return null;
  } catch {
    const p = spawn("npx", ["vite", "--port", "1442", "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try { await fetch(URL_APP); return p; } catch { /* aún no */ }
    }
    throw new Error("Vite no arrancó");
  }
}

const paso = (t) => console.log(`✓ ${t}`);
const captura = process.env.CAPTURA;

/** Foto de prueba: degradado con ruido, pesada en PNG. */
function fotoPng(w, h, semilla) {
  const p = new PNG({ width: w, height: h });
  let s = semilla;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 60 - 30;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      p.data[i] = (x / w) * 200 + 20 + rnd();
      p.data[i + 1] = (y / h) * 200 + 20 + rnd();
      p.data[i + 2] = 120 + rnd();
      p.data[i + 3] = 255;
    }
  return PNG.sync.write(p);
}

const vite = await servidor();
const nav = await chromium.launch();
try {
  const p = await nav.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(URL_APP);

  const primero = await p.locator("main section h2").first().textContent();
  assert.equal(primero.trim(), "Comprimir");
  paso("«Comprimir» es el primer grupo");

  await p.click('[data-tool="compress"]');
  const a = fotoPng(2400, 1800, 1), b = fotoPng(2000, 1500, 7);
  await p.setInputFiles("[data-file-input]", [
    { name: "portada.png", mimeType: "image/png", buffer: a },
    { name: "anexo.png", mimeType: "image/png", buffer: b },
  ]);
  await p.fill('[data-option="limit"]', "1");
  await p.click("[data-run]");
  await p.waitForFunction(() => document.querySelectorAll("[data-informe]").length === 2, null, { timeout: 60000 });
  const textos = await p.locator("[data-informe]").allTextContents();
  for (const t of textos) assert.match(t, /cabe en 1 MB/);
  const nombres = await p.locator("[data-results] [data-nombre]").allTextContents();
  assert.deepEqual(nombres, ["portada.jpg", "anexo.jpg"]);
  paso("dos fotos con límite 1 MB: cada una cabe y pasa a .jpg");
  if (captura) await p.screenshot({ path: `${captura}/comprimir-cabe.png`, fullPage: true });

  await p.fill('[data-option="limit"]', "0,05");
  await p.click("[data-run]");
  await p.waitForSelector("[data-mas]", { timeout: 60000 });
  assert.match(await p.locator("[data-informe]").first().textContent(), /tu límite es 0,05 MB/);
  const antes = Number(await p.locator("[data-informe]").first().getAttribute("data-despues"));
  paso("límite imposible sin pérdida: avisa y ofrece «Comprimir más»");
  if (captura) await p.screenshot({ path: `${captura}/comprimir-mas.png`, fullPage: true });

  await p.click("[data-mas]");
  await p.waitForFunction((x) => Number(document.querySelector("[data-informe]")?.getAttribute("data-despues")) < x, antes, { timeout: 60000 });
  paso("«Comprimir más» deja el archivo aún más liviano");

  // PDF y Word reales con el códec del navegador, sin límite.
  const pdf = await PDFDocument.create();
  const pg = pdf.addPage([595, 842]);
  pg.drawText("Trabajo final", { x: 50, y: 780, size: 24, font: await pdf.embedFont(StandardFonts.Helvetica) });
  pg.drawImage(await pdf.embedPng(a), { x: 50, y: 300, width: 480, height: 360 });
  const pdfBytes = Buffer.from(await pdf.save());
  const z = new JSZip();
  z.file("[Content_Types].xml", '<Types><Default Extension="png" ContentType="image/png"/></Types>');
  z.file("word/_rels/document.xml.rels", '<Relationships><Relationship Id="rId1" Target="media/image1.png"/></Relationships>');
  z.file("word/media/image1.png", b);
  const docx = Buffer.from(await z.generateAsync({ type: "uint8array" }));
  await p.click("button[title='Quitar']");
  await p.click("button[title='Quitar']");
  await p.setInputFiles("[data-file-input]", [
    { name: "trabajo.pdf", mimeType: "application/pdf", buffer: pdfBytes },
    { name: "informe.docx", mimeType: "application/octet-stream", buffer: docx },
  ]);
  await p.fill('[data-option="limit"]', "");
  await p.click("[data-run]");
  await p.waitForFunction(() => document.querySelectorAll("[data-informe]").length === 2, null, { timeout: 60000 });
  const despues = (await p.locator("[data-informe]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-despues")))));
  assert.ok(despues[0] < pdfBytes.length / 2 && despues[1] < docx.length / 2, `pesos: ${despues}`);
  paso("PDF y Word con fotos, sin límite: quedan en menos de la mitad");

  await p.fill('[data-option="limit"]', "abc");
  await p.click("[data-run]");
  await p.waitForSelector("[data-error]");
  assert.match(await p.locator("[data-error]").textContent(), /Escribe el límite en MB/);
  paso("un límite inválido da un mensaje claro");

  assert.deepEqual(errores, []);

  // WebView sin OffscreenCanvas (WebKitGTK antiguo en Linux): debe seguir funcionando.
  const v = await nav.newPage();
  await v.addInitScript(() => { delete window.OffscreenCanvas; });
  await v.goto(URL_APP);
  await v.click('[data-tool="compress"]');
  await v.setInputFiles("[data-file-input]", [{ name: "foto.png", mimeType: "image/png", buffer: b }]);
  await v.click("[data-run]");
  await v.waitForSelector("[data-informe], [data-error]", { timeout: 60000 });
  assert.equal(await v.locator("[data-error]").count(), 0, await v.locator("[data-error]").allTextContents().then(String));
  assert.ok(Number(await v.locator("[data-informe]").getAttribute("data-despues")) < b.length / 2);
  paso("funciona también sin OffscreenCanvas");
} finally {
  await nav.close();
  vite?.kill();
}
