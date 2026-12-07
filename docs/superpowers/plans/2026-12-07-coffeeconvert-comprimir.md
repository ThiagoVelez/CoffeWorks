# CoffeeConvert — Comprimir hasta un límite: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Herramienta «Comprimir archivos» que deja PDF, Office/ODF y fotos por debajo de un límite en MB escrito por el usuario, sin pérdida visible salvo que pida «Comprimir más».

**Architecture:** Núcleo puro en `CoffeeConvert/src/convert/compress/` que recibe un `Codec` inyectado (canvas en la app, jpeg-js + pngjs en pruebas). Una escalera de pasos se prueba sobre el archivo completo y se entrega el primero que cabe. La herramienta `compress` de `tools.ts` se reescribe y la UI muestra un informe por archivo.

**Tech Stack:** TypeScript, pdf-lib, JSZip, pako, React 19, node:test + tsx, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-coffeeconvert-comprimir-design.md`

## Global Constraints

- Sin complementos ni dependencias de ejecución nuevas; `jpeg-js@0.4.4` y `pngjs@7.0.0` solo como devDependencies.
- Escalera exacta (lado mayor px / calidad JPEG): 0 = solo reempaquetar; 1 = 3000/0,85; 2 = 2400/0,82; 3 = 2000/0,80; 4 = 1600/0,75 (piso sin pérdida visible); 5 = 1280/0,65; 6 = 1000/0,55 (5–6 solo con «Comprimir más»).
- Sin límite: paso 4. Si ya cabe: paso 0 (o el original si 0 no es más liviano).
- Nunca entregar un archivo que no abra o que pese más que el original: en ese caso, el original con aviso.
- Imágenes < 50 KB no se tocan; una imagen solo se reemplaza si la nueva pesa menos; PNG con transparencia sigue en PNG.
- Textos de la UI en español; 1 MB = 1 000 000 bytes (como lo muestran Classroom/Drive).
- Commits con los trailers de la sesión; `git checkout -- data/vault.json` antes de cada commit.

## Review Focus

- Un docx/pptx cuya imagen pasa de PNG a JPEG debe seguir abriendo: referencias en `.rels`, `[Content_Types].xml` y `manifest.xml` actualizadas (prueba en Tarea 2).
- PDF con imagen Flate con SMask (logo con transparencia): la transparencia se conserva (prueba en Tarea 3).
- PDF cifrado o dañado: no revienta; devuelve el original con aviso (prueba en Tarea 4).
- Límite inválido («abc», «0», «-3», «5,5»): coma decimal aceptada, inválidos dan error claro (prueba en Tarea 4).
- Varios archivos a la vez: el límite es por archivo y el informe sale por cada uno (prueba en Tarea 4).

---

### Task 1: Códec, reescalado y recompresión de una imagen

**Files:**
- Create: `CoffeeConvert/src/convert/compress/ladder.ts`, `.../codec.ts`, `.../image.ts`, `.../nodeCodec.ts` (solo pruebas)
- Test: `CoffeeConvert/src/convert/compress/image.test.ts`
- Modify: `CoffeeConvert/package.json` (devDeps)

**Interfaces:**
- Produces:
  - `ladder.ts`: `interface Step { maxSide: number; quality: number }`, `STEPS: (Step|null)[]` (índice 0 = null), `PISO = 4`, `ULTIMO = 6`.
  - `codec.ts`: `interface Raster { width: number; height: number; data: Uint8ClampedArray /* RGBA */ }`, `interface Codec { decode(bytes: Uint8Array, mime: string): Promise<Raster>; encodeJpeg(r: Raster, q: number): Promise<Uint8Array>; encodePng(r: Raster): Promise<Uint8Array> }`, `resize(r: Raster, maxSide: number): Raster` (promedio por área; devuelve el mismo si ya cabe), `hasAlpha(r: Raster): boolean`, `browserCodec: Codec` (createImageBitmap + OffscreenCanvas.convertToBlob).
  - `image.ts`: `recompress(bytes: Uint8Array, mime: "image/jpeg"|"image/png"|"image/webp", step: Step, codec: Codec): Promise<{ bytes: Uint8Array; mime: "image/jpeg"|"image/png" } | null>` (null = no conviene tocarla).
  - `nodeCodec.ts`: `nodeCodec: Codec`, `fotoRuido(w,h, alpha?: boolean): Raster` (imagen de prueba fotográfica, poco compresible).

- [ ] Step 1: `npm i -D jpeg-js@0.4.4 pngjs@7.0.0 @types/pngjs` en CoffeeConvert.
- [ ] Step 2: Pruebas en `image.test.ts`: `resize` de 4000×3000 a lado 1600 da 1600×1200 y conserva color medio (±2); `recompress` de un PNG opaco 3000×2000 con paso 4 devuelve `image/jpeg`, 1600 px de lado y menos bytes; PNG con alfa devuelve `image/png`; imagen < 50 KB devuelve null; si la nueva pesa más devuelve null.
- [ ] Step 3: Ejecutar `npx tsx --test src/convert/compress/image.test.ts` → FAIL (módulos no existen).
- [ ] Step 4: Implementar los cuatro archivos.
- [ ] Step 5: Repetir → PASS. Commit `feat(convert): códec y recompresión de imágenes`.

### Task 2: Office y ODF (ZIP)

**Files:** Create `compress/office.ts`; Test `compress/office.test.ts`.

**Interfaces:**
- Consumes: `recompress`, `Step`, `Codec`.
- Produces: `compressZip(bytes: Uint8Array, step: Step|null, codec: Codec): Promise<{ bytes: Uint8Array; avisos: string[] }>`; carpetas de medios `word/media/`, `ppt/media/`, `xl/media/`, `Pictures/`; `mimetype` de ODF primero y sin comprimir.

- [ ] Step 1: Pruebas (docx/pptx/xlsx/odt mínimos construidos con JSZip, con una foto PNG opaca grande): la salida abre con JSZip, pesa menos, la imagen pasó a `.jpeg` y ningún `.rels`/XML referencia ya el `.png`; `[Content_Types].xml` declara `jpeg`; en ODT `manifest.xml` actualizado y `mimetype` es la primera entrada STORE; un pptx con `ppt/media/media1.mp4` de 2 MB da aviso que contiene «video» y «2,0 MB»; con `step=null` solo reempaqueta.
- [ ] Step 2: Ejecutar → FAIL.
- [ ] Step 3: Implementar (renombrado: mismo nombre base con `.jpeg`; reemplazo de la ruta en todos los `.xml`/`.rels`; DEFLATE nivel 9).
- [ ] Step 4: Ejecutar → PASS. Commit `feat(convert): comprimir Word, PowerPoint, Excel y ODF`.

### Task 3: PDF

**Files:** Create `compress/pdf.ts`; Test `compress/pdf.test.ts`.

**Interfaces:**
- Consumes: `resize`, `Codec`, `Step`.
- Produces: `compressPdf(bytes: Uint8Array, step: Step|null, codec: Codec): Promise<Uint8Array>`.

Imágenes candidatas: `/Subtype /Image`, sin `/ImageMask true`, `BitsPerComponent 8`, ColorSpace `DeviceRGB`/`DeviceGray` o `[/ICCBased s]` con N 3/1, filtro `DCTDecode` (no CMYK) o `FlateDecode` (con `Predictor` ≥10 se desfiltra PNG). Se reescriben como JPEG (`Filter DCTDecode`, sin `DecodeParms`, nuevos `Width`/`Height`) solo si pesan menos; `SMask` se deja tal cual (pdf la escala). Guardado con `useObjectStreams: true`, sin metadatos de miniaturas (`/Thumb`).

- [ ] Step 1: Pruebas: PDF con texto «Hola mundo» y una foto JPEG 3000×2000 → con paso 4 pesa menos, el texto se sigue extrayendo (pdfjs `getTextContent`) y la imagen queda en 1600×1067; PDF con imagen Flate RGB + SMask → la imagen pasa a DCT y la SMask sigue referenciada; imagen CMYK queda intacta; `step=null` solo reempaqueta.
- [ ] Step 2: Ejecutar → FAIL.
- [ ] Step 3: Implementar.
- [ ] Step 4: Ejecutar → PASS. Commit `feat(convert): comprimir imágenes dentro de PDF`.

### Task 4: Orquestador por límite

**Files:** Create `compress/index.ts`; Test `compress/index.test.ts`.

**Interfaces:**
- Consumes: `compressZip`, `compressPdf`, `recompress`, `STEPS`, `PISO`, `ULTIMO`.
- Produces:
  - `interface Informe { antes: number; despues: number; limite: number | null; cabe: boolean; puedeMas: boolean; avisos: string[] }`
  - `parseLimite(s: string): number | null` (MB→bytes; vacío → null; lanza `Error("Escribe el límite en MB, por ejemplo 10 o 2,5.")` si inválido).
  - `comprimirArchivo(f: {name; bytes}, limite: number|null, masFuerte: boolean, codec: Codec, onStep?: (i:number)=>void): Promise<{ name: string; bytes: Uint8Array; informe: Informe }>`
  - `ACEPTA = ["pdf","docx","pptx","xlsx","odt","odp","ods","jpg","jpeg","png","webp"]`; `.doc/.ppt/.xls` → error «Guárdalo primero como .docx/.pptx/.xlsx».

Búsqueda: sin límite → paso PISO; con límite → paso 0, 1…PISO (o ULTIMO si `masFuerte`), primero que cabe; si ninguno, el más liviano con `cabe=false` y `puedeMas = !masFuerte`. Salida verificada (pdf-lib load / JSZip load); si falla o no es más liviana, original + aviso «Ya estaba lo más liviano posible sin perder calidad.» Fotos sueltas: PNG→JPEG cambia la extensión del nombre.

- [ ] Step 1: Pruebas: `parseLimite("5,5")===5_500_000`, `""→null`, `"abc"`/`"0"`/`"-3"` lanzan; archivo que ya cabe no pasa del paso 0; límite alcanzable en paso ≤4 da `cabe=true`; límite imposible da `cabe=false, puedeMas=true` y nunca usa pasos 5–6; con `masFuerte` sí; PDF dañado → original con aviso; `.doc` → error.
- [ ] Step 2: Ejecutar → FAIL.
- [ ] Step 3: Implementar.
- [ ] Step 4: Ejecutar → PASS. Commit `feat(convert): comprimir hasta un límite en MB`.

### Task 5: Herramienta, interfaz y e2e

**Files:** Modify `src/convert/tools.ts` (grupo `comprimir` primero, tool `compress` reescrita, `OutputFile.informe?: Informe`), `src/convert/organize.ts` (quitar `compressBasic` si queda sin uso, y su prueba), `src/App.tsx` (informe por resultado, botón «Comprimir más (se notará un poco)», texto del botón «Comprimir», campo numérico con `inputMode="decimal"`); Create `CoffeeConvert/e2e/comprimir.mjs`; Modify `tools.test.ts` si cuenta herramientas.

**Interfaces:** Consumes `comprimirArchivo`, `parseLimite`, `browserCodec`, `ACEPTA`, `Informe`. Opción `{ id: "limit", label: "Límite por archivo (MB)", kind: "number", default: "", placeholder: "vacío: lo más liviano sin que se note" }`; opción oculta `mas` = "1" la pone el botón.

UI del informe (`data-informe`): «12,4 MB → 4,1 MB · cabe en 5 MB ✓» o «quedó en 7,8 MB · tu límite es 5 MB»; avisos debajo.

- [ ] Step 1: e2e (Playwright contra `vite` en 1442): abrir Comprimir, subir un PNG ruidoso de ~3 MB generado en el script, límite «1», ver `data-informe` con «cabe»; con límite «0,05» ver «Comprimir más», pulsarlo y ver resultado más liviano.
- [ ] Step 2: Ejecutar → FAIL.
- [ ] Step 3: Implementar.
- [ ] Step 4: `npm test`, `npx tsc --noEmit`, e2e → PASS. Commit `feat(convert): herramienta Comprimir archivos`.

### Task 6: Cierre

- [ ] README (sección CoffeeConvert), nombre del paso de CI «Pruebas de CoffeeConvert (conversiones, organizar y comprimir)», versión `node scripts/version.mjs <siguiente menor> alpha` + `cargo update -w --offline`.
- [ ] Revisión final, push y PR.
