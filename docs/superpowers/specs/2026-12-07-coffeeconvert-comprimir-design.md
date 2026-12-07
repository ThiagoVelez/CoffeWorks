# CoffeeConvert — Comprimir archivos hasta un límite

## Por qué

Estudiantes que suben trabajos a plataformas de universidad o colegio (Classroom, Moodle, Teams…) chocan con el límite de peso por archivo, distinto en cada plataforma (2, 5, 10, 30 MB…). Hoy terminan subiendo a Drive y mandando el enlace. Queremos que el archivo **quepa** sin que la calidad se vea peor.

## Objetivos

- Una herramienta «Comprimir archivos» que acepte **PDF, Word, PowerPoint, Excel** (docx/pptx/xlsx y odt/odp/ods) y **fotos** (jpg, png, webp).
- El usuario escribe libremente el **límite por archivo en MB**. La app comprime **lo justo** para quedar por debajo, empezando por lo que no se nota.
- Si no cabe sin pérdida visible: lo dice («quedó en 7,8 MB, tu límite es 5 MB») y ofrece **«Comprimir más (se notará un poco)»**. Nunca baja la calidad visible sin que el usuario lo pida.
- Informe por archivo: antes → después, si cabe, y avisos (p. ej. «el video ocupa 40 MB y no se comprime»).
- Funciona sin instalar complementos.

## No objetivos

- Comprimir video o audio dentro de presentaciones (solo se avisa cuánto pesan).
- Formatos binarios antiguos (.doc, .ppt, .xls): mensaje que sugiere guardarlos como .docx/.pptx/.xlsx.
- Partir un archivo en varios.

## Anti-objetivos (sería un fracaso aunque «funcione»)

- Texto que deja de ser seleccionable o se ve borroso (el modo actual «Fuerte» que convierte páginas en imagen desaparece).
- Un archivo de salida que no abre o pierde contenido.
- Un archivo de salida más pesado que el original.

## Enfoques

- **A. Todo en la app (elegido por el usuario).** Office/ODF son ZIP: se recomprimen sus imágenes y se reempaqueta. En PDF se recomprimen las imágenes una a una con pdf-lib y el texto/vectores quedan intactos. Sin instalación; algunos tipos de imagen de PDF poco comunes se dejan como están.
- B. Ghostscript como complemento: algo mejor en PDF, pero exige instalar y no cubre Office. Queda como posible extra futuro.

## Diseño

**Escalera de calidad.** Pasos en orden, de menos a más agresivo; se prueba cada paso sobre el archivo completo y se entrega el **primero que cabe**:

| Paso | Imágenes (lado mayor máx.) | JPEG | ¿Se nota? |
|---|---|---|---|
| 0 | sin tocar; solo reempaquetar (ZIP nivel 9, PDF con object streams, sin miniaturas) | — | no |
| 1 | 3000 px | 0,85 | no |
| 2 | 2400 px | 0,82 | no |
| 3 | 2000 px | 0,80 | no |
| 4 | 1600 px | 0,75 | no (piso «sin pérdida visible») |
| 5 | 1280 px | 0,65 | un poco — solo con «Comprimir más» |
| 6 | 1000 px | 0,55 | sí — solo con «Comprimir más» |

Sin límite escrito se aplica el paso 4 (lo más liviano sin pérdida visible). Si el archivo ya cabe, solo paso 0 (o se devuelve igual).

**Reglas por imagen.** Solo se reemplaza una imagen si la nueva pesa menos. Fotos opacas en PNG pasan a JPEG; PNG con transparencia sigue en PNG (solo se achica). Imágenes pequeñas (< 50 KB) no se tocan.

**Office/ODF.** Se recorren `word/media`, `ppt/media`, `xl/media`, `Pictures/`. Si una imagen cambia de extensión (png→jpeg) se renombra y se actualizan sus referencias en los `.rels`/XML, `[Content_Types].xml` y `META-INF/manifest.xml`. Video/audio se cuentan para el aviso.

**PDF.** Objetos imagen con `DCTDecode` (RGB/gris) o `FlateDecode` 8 bits (RGB/gris/ICCBased de 3 o 1 componentes, con o sin predictor PNG) se decodifican, achican y vuelven a JPEG; se actualizan Width/Height/Filter/DecodeParms. Se conserva la SMask (transparencia). CMYK, Indexed, máscaras, JBIG2, CCITT, JPX: se dejan intactos.

**Verificación.** Cada salida se vuelve a abrir (pdf-lib / JSZip) antes de entregarla; si falla o no es más liviana, se entrega el original con un aviso.

**Códec inyectable.** La lógica es pura y recibe un `Codec` (decodificar/codificar JPEG y PNG). En la app usa canvas (`createImageBitmap` + `OffscreenCanvas`); en las pruebas de Node, `jpeg-js` + `pngjs` (solo devDependencies). El reescalado es propio (promedio por área) para que sea igual en ambos.

**Interfaz.** Reemplaza a la herramienta «Comprimir PDF» (mismo id `compress`) en un grupo propio «Comprimir» al principio de la lista. Opción «Límite por archivo (MB)» numérica, vacía por defecto. Los resultados muestran el informe; si alguno no cupo, aparece el botón «Comprimir más (se notará un poco)» que repite con los pasos 5–6.

## Pruebas

Unitarias (Node) con archivos generados: docx/pptx/xlsx con fotos grandes, PDF con imagen JPEG y Flate, foto PNG; verifican que la salida abre, pesa menos, cabe cuando es posible, conserva el texto del PDF y respeta el piso sin «Comprimir más». E2E en Playwright del flujo con límite.

## Decisiones del constructor

Nombres internos, mensajes exactos y el umbral de 50 KB son ajustables si las pruebas lo piden.
