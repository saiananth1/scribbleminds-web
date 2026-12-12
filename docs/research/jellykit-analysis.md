# Jellykit (`jellykit.org`) Reverse-Engineering & Catalog Analysis

Captured on 2026-12-12 from live static assets served by `https://jellykit.org` (HTML, `sitemap.xml`, `jellykit.css`, `main-J4eB9CKW.js`, `workbench-BJkoJN8o.js`, and lazy-loaded suite chunks).

---

## 1. Executive Summary

- **Scale:** **559 tools** organized into **13 categories** (`developer`, `images`, `utilities`, `pdf`, `text`, `data`, `media`, `design`, `business`, `social`, `files`, `security`, `career`), all pre-rendered as static bilingual pages (`/tools/<slug>` and `/zh/tools/<slug>`, **1,120 URLs** in `sitemap.xml`).
- **Execution model:** **39 tools** use dedicated custom interactive workspaces (e.g., `image-crop`, `pdf-studio`, `remove-background`, `json-formatter`, `http-client`, `screen-recorder`), while the remaining **520 tools** run through a single **declarative form-schema workbench** backed by **13 consolidated suite engines**.
- **How "works offline" is implemented:**
  - Every tool processes inputs **100% locally in the browser** with zero file uploads and zero processing APIs, enforced by a strict HTTP `Content-Security-Policy` (`connect-src 'self' https://umami.nots.top blob: data:`).
  - **Important nuance:** `jellykit.org` is **not** a Service Worker PWA (`/sw.js`, `/manifest.json`, and `/manifest.webmanifest` all return `404`). "Works offline / local-first" means **zero-server client-side computation** once the static HTML and JS/vendor assets are loaded (or present in browser HTTP cache), not installable airplane-mode offline caching from cold boot.
- **Why it loads fast despite 559 tools:** Jellykit avoids multi-megabyte WASM runtimes like FFmpeg WASM, ImageMagick WASM, and LibreOffice WASM. Instead, it combines **`pdf-lib`**, **self-hosted `PDF.js`**, **`fflate`**, **`PapaParse`**, **`qrcode`**, native **Browser Web APIs** (`Canvas 2D`, `AudioContext`, `MediaRecorder`, `Web Crypto`, `BarcodeDetector`), and compact **pure-JS encoders/parsers** (GIF89a, RIFF/WAV, Code128/EAN-13/UPC-A, DOCX/PPTX XML text extraction).

---

## 2. Category & Execution Breakdown

| Category Slug | English | Chinese | Total Tools | Interactive Mounts | Schema-Driven |
| --- | --- | --- | ---: | ---: | ---: |
| `developer` | Developer | 开发 | 107 | 10 | 97 |
| `images` | Images | 图片 | 98 | 10 | 88 |
| `utilities` | Utilities | 实用工具 | 81 | 5 | 76 |
| `pdf` | PDF | PDF | 59 | 10 | 49 |
| `text` | Text | 文本 | 51 | 1 | 50 |
| `data` | Data | 数据 | 38 | 0 | 38 |
| `media` | Media | 媒体 | 37 | 3 | 34 |
| `design` | Design | 设计 | 23 | 0 | 23 |
| `business` | Business | 商业 | 22 | 0 | 22 |
| `social` | Social | 社交 | 18 | 0 | 18 |
| `files` | Files | 文件 | 13 | 0 | 13 |
| `security` | Security | 安全 | 9 | 0 | 9 |
| `career` | Career | 求职 | 3 | 0 | 3 |
| **Total** | | | **559** | **39** | **520** |

### Suite Routing Distribution (All 559 Tools)

In `workbench-BJkoJN8o.js`, `ge(slug)` resolves every non-interactive tool to one of **13 lazy-loaded suite modules** (via an explicit lookup map `t` in `main-J4eB9CKW.js`, prefix matching like `pdf-*` / `image-*` / `csv-*`, or fallback to `basic`):

| Engine / Suite | Tools Served | Primary Responsibilities |
| --- | ---: | --- |
| `images-suite` | 104 | Canvas filters/effects, batch image ops, mockups, ASCII/sprites, GIF89a encoding/decoding, PDF page rendering |
| `calc-suite` | 92 | Unit conversions, finance/ROI/tax/marketing calculators, math solvers, date/time, Code128/EAN-13/UPC-A barcodes |
| `dev-suite` | 79 | Code formatters/minifiers, CIDR/IPv4/IPv6/chmod/SemVer, TOTP, Web Crypto SSH/RSA keys, OG/code-to-image |
| `design-files-media-suite` | 60 | CSS generators (glassmorphism/neumorphism/brutalism/blobs), media trim/speed/pitch/reverse/fade/convert, file compare/AES encrypt |
| `text-suite` | 54 | Line transforms, regex extractors, Markdown↔HTML, fancy Unicode text, AES-GCM text encryption |
| `pdf-suite` | 46 | `pdf-lib` page ops, N-up/booklet imposition, password protect/unlock, structure/font/attachment inspection, pure-JS DOCX/PPTX→PDF |
| `interactive-mount` | 39 | Custom two-panel interactive studios (`pdf-studio`, `image-crop`, `remove-background`, `http-client`, `qr-studio`, recorders, etc.) |
| `basic` | 36 | Core text/color/CSS/UUID/password/hash/career generators |
| `data-suite` | 33 | CSV/JSON studio, JSON Schema, JSON Path, JSON→TypeScript/SQL, statistics/percentile |
| `data` | 5 | `csv-json`, `json-csv`, `csv-preview`, `csv-cleaner`, `csv-duplicates` (PapaParse) |
| `files` | 4 | `file-info` (hex magic bytes), `sha256`, `zip-create`, `zip-extract` (`fflate`) |
| `pdf` | 3 | `pdf-rotate`, `pdf-delete-pages`, `pdf-reverse` |
| `media` | 3 | `media-info`, `video-frame`, `audio-trim` |
| `images` | 1 | `image-rotate` |

---

## 3. Technical Architecture (How It Works)

### 3.1 Build, Hosting, and Security Perimeter

- **Build & Delivery:** Vite + Rolldown static site behind Cloudflare (`cf-cache-status: HIT`). Every tool has a pre-rendered ~9.6 KB HTML page (`/tools/<slug>`, `/zh/tools/<slug>`) with `canonical`, `hreflang` (`en`, `zh-CN`, `x-default`), OpenGraph tags, and JSON-LD structured data.
- **CSP Enforcement:** Every response sends:
  ```text
  default-src 'self' blob: data:;
  script-src 'self' 'unsafe-inline' https://umami.nots.top;
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data:;
  media-src 'self' blob: data:;
  connect-src 'self' https://umami.nots.top blob: data:;
  worker-src 'self' blob:;
  frame-src 'self' blob: data:;
  ```
  - This guarantees **no third-party upload or processing API can be called** (only `umami.nots.top` analytics is whitelisted).
  - **Two observed exceptions in code:**
    1. `http-client` runs user-triggered `fetch()` calls from the browser (which fail on non-CORS/CSP targets and output a copyable `curl` fallback command).
    2. `remove-background` (`assets/bg-removal-ai-FXViQeY3.js` → `assets/dist-CvNfn3mL.js`) bundles `@imgly/background-removal` without overriding `publicPath`, so `dist-CvNfn3mL.js` references `https://staticimgly.com/@imgly/background-removal-data/${PACKAGE_VERSION}/dist/` — which conflicts with `connect-src 'self'` unless already cached or overridden.

### 3.2 Two-Tier Runtime Shell

1. **Global Shell (`assets/main-J4eB9CKW.js`, 128 KB):**
   - Embeds the lightweight metadata catalog (`var e` / `var o`) for all 559 tools (`[slug, enTitle, zhTitle, enDesc, zhDesc]`) plus the explicit tool→suite map (`var t`).
   - Powers the collapsible category sidebar, `Ctrl/Cmd+K` instant search `<dialog>`, `Ctrl/Cmd+O` / drag-and-drop / clipboard paste **Smart Dropzone** (`ae(file)` inspects MIME/extension and suggests 3–4 matching tools), theme toggle (`localStorage["jellykit-theme"]`), and language switcher.
2. **Unified Workbench (`assets/workbench-BJkoJN8o.js`, 86 KB):**
   - Lazy-loaded only on `/tools/*` pages.
   - **Interactive branch (`ie` Set, 39 slugs):** Mounts bespoke two-panel workspaces (`leftBody`, `rightBody`, `rightActions`) for complex tools (`pdf-studio`, `pdf-editor`, `pdf-viewer`, `pdf-sign`, `pdf-watermark`, `pdf-merge`, `pdf-split`, `pdf-compress`, `pdf-to-images`, `images-to-pdf`, `image-compress`, `image-resize`, `image-convert`, `image-crop`, `screenshot-studio`, `gif-maker`, `favicon-generator`, `remove-background`, `qr-generator`, `json-formatter`, `diff-checker`, `regex-tester`, `jwt-decoder`, `markdown-preview`, `base64`, `html-playground`, `css-playground`, `javascript-playground`, `http-client`, `keyboard-tester`, `stopwatch`, `timer`, `pomodoro-timer`, `webcam-photo`, `voice-recorder`, `screen-recorder`, `webcam-recorder`).
   - **Declarative schema branch (520 tools):** Looks up fields in `re` / `ne()` (`file`, `text`, `textarea`, `number`, `select`, `color`, `date`, `optional`) and renders a standardized Input → Output form.
   - **Live debounced execution:** Auto-runs processing ~240 ms after typing/changing parameters for non-video/audio tools; renders text (`<pre>` truncated at 600 lines / 120 KB in DOM while preserving 100% in Copy & Download), JSON syntax highlighting, HTML tables, color swatches, `<audio>`/`<video>` players, Before/After image comparison, `Print / Save as PDF`, and Blob downloads with automatic `URL.revokeObjectURL()` cleanup.
   - **Procedural "Try Sample" Generators:** Built directly into `workbench-BJkoJN8o.js` — generates synthetic 2-tone RIFF WAV audio, 2-frame GIF89a images, 2-file ZIP archives (`fflate`), 640×400 Canvas PNGs, 2-page `pdf-lib` PDFs, and sample CSV/JSON/YAML/XML/SQL/JWT strings in memory with zero sample asset downloads.

### 3.3 Bundle & Dependency Inventory (Observed Chunk Sizes & Libraries)

| Asset / Chunk | Raw Size | Third-Party Libraries / Browser APIs Used |
| --- | ---: | --- |
| `jellykit.css` | 76,386 B | Design tokens (`--paper`, `--surface`, `--ink`, hard offset shadows `--sh`), light/dark themes, 13 category accent variables |
| `assets/main-J4eB9CKW.js` | 128,483 B | Catalog registry (559 tools), search, shortcuts, smart dropzone |
| `assets/workbench-BJkoJN8o.js` | 86,360 B | Form schema DSL, live runner, procedural sample generators, 8 built-in interactive widgets (timers, playgrounds, HTTP client) |
| `assets/pdf-suite-CASgaDLw.js` | 565,318 B | `pdf-lib` (bundled) + `fflate` + custom PDF structure/font/attachment inspector, N-up/booklet, `pdf.encrypt()`, DOCX/PPTX XML text extraction |
| `assets/es-CTfotRVk.js` | 419,861 B | Standalone `pdf-lib` shared chunk |
| `/vendor/pdf.min.mjs` + `pdf.worker.min.mjs` | self-hosted | `PDF.js` (loaded via `assets/pdfjs-loader-BBN14BPh.js`, 2,275 B) |
| `assets/dist-CvNfn3mL.js` | 82,074 B | `@imgly/background-removal` (ISNet ONNX, loaded by `bg-removal-ai-FXViQeY3.js`, 8,264 B) |
| `assets/dev-suite-a_c6O8Y2.js` | 26,548 B | Pure JS formatters/CIDR/SemVer/TOTP + `crypto.subtle` (RSA/ECDSA/HMAC) + Canvas (OG/code images) |
| `assets/calc-suite-DXmkf6Bl.js` | 25,744 B | Pure JS math/finance/date/unit calculators + Code128B/EAN-13/UPC-A SVG encoders + `BarcodeDetector` |
| `assets/design-files-media-suite-Cj031M_l.js` | 22,972 B | `AudioContext` / `OfflineAudioContext`, pure-JS WAV PCM, `<video>` + `<canvas>` + `MediaRecorder`, `crypto.subtle` AES-GCM, `fflate` |
| `assets/images-suite-BME9fS_H.js` | 19,661 B | Canvas 2D pixel pipelines, `ImageDecoder`, pure-JS GIF89a encoder & pure-JS GIF frame decoder, `fflate` |
| `assets/papaparse.min-ft78FtxW.js` | 18,823 B | `PapaParse` CSV/TSV parser |
| `assets/basic-BblCLySC.js` | 16,855 B | Core text/color/CSS/UUID/hash/career generators |
| `assets/browser-CDg6crag.js` | 13,301 B | `fflate` (`zipSync`, `unzipSync`, `zlibSync`, `unzlibSync`, `inflateSync`) |
| `assets/text-suite-DIwMz2-e.js` | 12,169 B | Pure JS text/Markdown/HTML transforms + `crypto.subtle` PBKDF2/AES-GCM |
| `assets/dist-BJrmHKyY.js` | 10,615 B | `qrcode` generator |
| `assets/data-suite-GW_uXnqY.js` | 9,479 B | `PapaParse` + JSON/YAML/SQL/Stats transforms |
| `assets/data-ChOQVJTD.js` | 4,145 B | Core CSV/JSON operations |
| `assets/media-B3IChNCi.js` | 2,785 B | `AudioContext` WAV trim + `<video>` frame grabber |
| `assets/pdf-BRIdaKal.js` | 2,373 B | Core `pdf-lib` rotate/delete/reverse |
| `assets/files-BAIQhelL.js` | 1,508 B | File hex header, `crypto.subtle.digest('SHA-256')`, `fflate` ZIP with 100 MiB expand guard |
| `assets/images-Cv36_3Fn.js` | 1,169 B | `createImageBitmap` + Canvas `toBlob` rotate/convert |

### 3.4 REA Static Bundle Verification (`rea_6e58739a`)

All 47 `/assets/*.js` chunks and 2 `/vendor/*.mjs` files (`4,494,318` bytes across 49 JS files, `269,608` AST nodes in structure-only pass) were mirrored locally to `/tmp/jellykit_bundle` and analyzed via `analyze_javascript_application`, `inspect_analysis_view`, and `trace_application_feature`:

- **Full-bundle structural pass (`structure-only`, 49 JS files):** `269,608` AST nodes, `277` findings, `0` parse failures.
- **Core shell + suites semantic pass (`complete`, 12 Jellykit-authored files: `main`, `workbench`, `pdfjs-loader`, `bg-removal-ai`, `files`, `media`, `images`, `images-suite`, `design-files-media-suite`, `dev-suite`, `text-suite`, `data-suite`):** `67,448` AST nodes, `244` findings, `34,595` data-flow relations, `6,514` call-flow relations, `209` boundary relations, `3` request relations, `8` timer relations.
  - **`service-worker` / `worker` nodes:** `0` across all 12 core modules (only `pdfjs-loader` sets `GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs"`).
  - **`storage` nodes:** `5` `localStorage` observations (`getItem`/`setItem` in `main-J4eB9CKW.js`); no IndexedDB or cookie writes observed in those 12 modules.
  - **`endpoint` nodes:** Only `1` literal network call (`fetch(e, t)` inside `http-client` in `workbench-BJkoJN8o.js` line 90, where the target URL comes from user input) plus `1` low-confidence literal string false-positive (`"$.tools[0]"` in sample data). Zero hardcoded backend APIs exist in the core shell or suites.
  - **Feature trace (`workbench-BJkoJN8o.js`):** `150` traced nodes, `338` traced edges, `39` terminal paths (`188` observed facts, `294` inferred facts).
- **Interactive chunks pass (`22` `*-interactive-*.js` files `structure-only`, plus `6` flagship interactive studios `complete`):**
  - `0` `storage`, `0` `endpoint`, `0` `worker`, and `0` `service-worker` facts across the `22` interactive chunks (`76,867` AST nodes) and `0` `request` relations across the `6` flagship interactive studios (`image-compress`, `image-crop`, `pdf-compress`, `pdf-interactive`, `pdf-sign`, `bg-removal-ai`; `25,938` AST nodes).
  - `pdf-compress-interactive-DyoK2vKk.js` (`20,084` B) avoids `qpdf-wasm` by pairing `pdf-lib`, `PDF.js`, and `fflate` with a custom PNG Paeth-predictor decoder to extract and recompress embedded PDF XObject image streams directly on Canvas.

---

## 4. Comparison with Scribbleminds & Reverse-Engineering Takeaways

### 4.1 Current Scribbleminds Baseline (Verified in Workspace)

- `src/tools/definitions/` currently contains **126 tool directories** (**41 PDF** and **85 image** tools; note [README.md](../../README.md) still states 112 and [tool-sources.md](tool-sources.md) lists 115 before recent Office/PDF/A additions in `ssrPageSlugs` in [catalog.ts](../../src/tools/catalog.ts)).
- **Depth vs. Breadth:**
  - **Where Scribbleminds is deeper:** Scribbleminds invests in full-fidelity engines per tool — ImageMagick WASM for 14 image input families (including CR2/DNG RAW, PSD, TIFF, ICO, TGA, HEIC), `qpdf-wasm` for true structural PDF compression & AES-256 unlock/protect, `Tesseract.js` for real OCR text layers, pixel-rebuild `redact-pdf`, and LibreOffice WASM (`@matbee/libreoffice-converter`) / server jobs for Office conversions.
  - **Where Jellykit trades fidelity for breadth & bundle lightness:** Several long-tail Jellykit tools in `pdf-suite` and `design-files-media-suite` are lightweight heuristics rather than full document engines:
    - `pdf-redact` in `pdf-suite` draws a fixed black rectangle at `(48, height - 110)` rather than removing underlying text/pixels.
    - `docx-to-pdf` and `pptx-to-pdf` unzip `word/document.xml` / `ppt/slides/slide*.xml` with `fflate` and draw plain ASCII-filtered text onto blank `pdf-lib` pages rather than rendering styles, tables, or images.
    - `video-converter` / `video-compress` / `video-resize` re-record `<video>` frames onto `<canvas>` using `MediaRecorder` (`captureStream`) in real time rather than transcoding containers/codecs with FFmpeg WASM.
    - `image-convert` relies on browser `Canvas.toBlob` (PNG/JPEG/WebP), lacking RAW/PSD/TIFF/ICO/TGA decoding.

### 4.2 High-Leverage Patterns Worth Adopting

1. **Suite Consolidation for Lightweight Categories:** Instead of one `processor.ts` + one `definition.ts` per utility, simple text/dev/data/calculator/crypto tools can share a declarative field schema + suite router (`~15–25 KB` per 50–90 tools).
2. **Native-API-First Media/Crypto/Archive Tools:** Using `fflate` (13 KB), `AudioContext` + pure-JS WAV, `crypto.subtle`, `BarcodeDetector`, and `<iframe sandbox>` unlocks dozens of high-utility browser tools (ZIP, hash, audio trim/tone/normalize, SVG/CSS/code formatters, QR/barcodes) with near-zero bundle weight.
3. **Procedural Sample Fixtures:** Generating tiny valid PNG/PDF/WAV/GIF/ZIP sample inputs directly in JS eliminates static sample file hosting and lets every visitor test any tool in one click.
4. **Homepage Smart Dropzone + `Cmd+K` Search:** Routing dropped or pasted files directly to compatible tools (`PDF` → Merge/Split/Compress, `PNG` → Compress/Resize/Convert, `ZIP` → Extract) turns the homepage into an active launcher.
5. **True Offline Support (Optional PWA Layer):** Adding a versioned Service Worker (caching static HTML shell + `/assets/*` + `/vendor/*` WASM assets) would give Scribbleminds genuine airplane-mode offline execution — going one step further than Jellykit's zero-server-upload model.

---

## 5. Complete Verified Inventory of All 559 Jellykit Tools

### Images (`images` · 图片) — 98 tools (10 interactive, 88 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `image-compress` | Image Compressor | `interactive-mount` | Compress JPG, PNG, and WebP locally with format control, Target KB, Before/After compare, and unlimited batch ZIP. |
| 2 | `image-resize` | Image Resizer | `interactive-mount` | Resize images locally by pixels, percentage, longest side, or social presets with aspect lock and batch ZIP. |
| 3 | `image-convert` | Image Converter | `interactive-mount` | Convert between PNG, JPEG and WebP directly in your browser. |
| 4 | `image-rotate` | Image Rotator | `images` | Rotate images by 90°, 180° or 270° and flip horizontally or vertically. |
| 5 | `image-crop` | Image Cropper | `interactive-mount` | Interactive browser image cropper with drag handles, aspect & social presets, circle crop, rotation, and lossless export. |
| 6 | `photo-editor` | Photo Editor | `images-suite` | Photo Editor running locally in your browser with zero uploads. |
| 7 | `screenshot-studio` | Screenshot Studio | `interactive-mount` | Screenshot Studio running locally in your browser with zero uploads. |
| 8 | `pdf-to-images` | PDF to Images | `interactive-mount` | Render pages to PNG or JPEG at any DPI |
| 9 | `remove-metadata` | Remove Metadata | `images-suite` | Strip EXIF and GPS data without re-encoding |
| 10 | `image-metadata` | Image Metadata | `images-suite` | Image Metadata — Inspect EXIF, camera, GPS and dimensions |
| 11 | `image-optimizer` | Image Optimizer | `images-suite` | Image Optimizer — One-click WebP optimization for the web |
| 12 | `batch-resize` | Batch Resize | `images-suite` | Batch Resize — Resize dozens of images at once |
| 13 | `batch-convert` | Batch Convert | `images-suite` | Batch Converter — Convert many images to one format |
| 14 | `batch-compress` | Batch Compress | `images-suite` | Batch Compressor — Compress a whole folder of images |
| 15 | `image-redact` | Image Redact | `images-suite` | Blur & Redact — Hide faces, names and numbers before sharing |
| 16 | `image-pixelate` | Image Pixelate | `images-suite` | Pixelate — Pixelate selected areas of an image |
| 17 | `image-split` | Image Split | `images-suite` | Image Splitter — Cut an image into a grid of tiles |
| 18 | `image-combine` | Image Combine | `images-suite` | Image Combiner — Join images side by side or stacked |
| 19 | `contact-sheet` | Contact Sheet | `images-suite` | Contact Sheet — Lay out many images in a captioned grid |
| 20 | `color-extractor` | Color Extractor | `images-suite` | Color Extractor — Pull the dominant colors out of an image |
| 21 | `image-palette` | Image Palette | `images-suite` | Palette from Image — Turn a photo into a CSS-ready palette |
| 22 | `image-dimensions` | Image Dimensions | `images-suite` | Image Dimensions — Width, height, aspect ratio and megapixels |
| 23 | `image-compare` | Image Compare | `images-suite` | Image Compare — Compare two images with a slider or difference view |
| 24 | `image-watermark` | Image Watermark | `images-suite` | Image Watermark — Stamp text across one or many images |
| 25 | `image-filters` | Image Filters | `images-suite` | Image Filters — Apply film looks like Noir, Warm and Matte |
| 26 | `image-effects` | Image Effects | `images-suite` | Image Effects — 21 effects: duotone, halftone, sketch, emboss, edges, posterize and more |
| 27 | `grayscale-image` | Grayscale Image | `images-suite` | Grayscale Image — Convert a photo to black and white |
| 28 | `sepia-filter` | Sepia Filter | `images-suite` | Sepia Filter — Warm vintage brown tones |
| 29 | `invert-image` | Invert Image | `images-suite` | Invert Colors — Negative of an image |
| 30 | `duotone-generator` | Duotone Generator | `images-suite` | Duotone Effect — Map shadows and highlights to two colors |
| 31 | `posterize-image` | Posterize Image | `images-suite` | Posterize Image — Reduce to a few color levels |
| 32 | `threshold-image` | Threshold Image | `images-suite` | Black & White Threshold — Pure black and white, adjustable cutoff |
| 33 | `emboss-image` | Emboss Image | `images-suite` | Emboss Effect — Raised relief look |
| 34 | `edge-detection` | Edge Detection | `images-suite` | Edge Detection — Sobel edges: outlines of an image |
| 35 | `photo-to-sketch` | Photo To Sketch | `images-suite` | Photo to Pencil Sketch — Turn a photo into a pencil drawing |
| 36 | `halftone-generator` | Halftone Generator | `images-suite` | Halftone Generator — Comic-style dot screens |
| 37 | `pixel-art-maker` | Pixel Art Maker | `images-suite` | Pixelate Image — Blocky pixel-art look for the whole image |
| 38 | `colorize-image` | Colorize Image | `images-suite` | Colorize Image — Tint a whole image with one color |
| 39 | `vignette-effect` | Vignette Effect | `images-suite` | Vignette — Darken the edges to focus attention |
| 40 | `film-grain` | Film Grain | `images-suite` | Film Grain — Add analog grain and noise |
| 41 | `blur-image` | Blur Image | `images-suite` | Blur Image — Blur a whole image (for backgrounds) |
| 42 | `sharpen-image` | Sharpen Image | `images-suite` | Sharpen Image — Crisper detail |
| 43 | `gamma-correction` | Gamma Correction | `images-suite` | Gamma Correction — Brighten or darken midtones |
| 44 | `hue-shift` | Hue Shift | `images-suite` | Hue Shift — Rotate every color around the color wheel |
| 45 | `solarize-image` | Solarize Image | `images-suite` | Solarize — Partially inverted, surreal tones |
| 46 | `image-color-blindness` | Image Color Blindness | `images-suite` | Color Blindness Check (Image) — Preview a screenshot or chart under four types of color blindness |
| 47 | `image-viewer` | Image Viewer | `images-suite` | Image Viewer — Zoom, pan and flip through images with the keyboard |
| 48 | `image-transform` | Image Transform | `images-suite` | Rotate, Flip & Crop (Batch) — Rotate, flip, crop to a ratio and frame, one image or hundreds |
| 49 | `image-flip` | Image Flip | `images-suite` | Image Flipper — Mirror an image horizontally or vertically |
| 50 | `batch-rotate` | Batch Rotate | `images-suite` | Batch Rotate — Rotate or flip many images at once |
| 51 | `batch-crop` | Batch Crop | `images-suite` | Batch Crop to Ratio — Crop many images to 1:1, 4:5, 16:9 and more |
| 52 | `image-border` | Image Border | `images-suite` | Add Border & Frame — Borders, padding, shadows and a background around photos |
| 53 | `rounded-corners` | Rounded Corners | `images-suite` | Rounded Corners — Round the corners of any image (transparent PNG) |
| 54 | `circle-crop` | Circle Crop | `images-suite` | Circle Crop — Crop to a circle, for avatars and profile photos |
| 55 | `screenshot-stitch-vertical` | Screenshot Stitch Vertical | `images-suite` | Stitch Screenshots (Vertical) — Combine screenshots into one long image |
| 56 | `screenshot-stitch-horizontal` | Screenshot Stitch Horizontal | `images-suite` | Stitch Images (Side by Side) — Join images left to right |
| 57 | `browser-mockup` | Browser Mockup | `images-suite` | Browser Mockup — Put a screenshot in a browser window |
| 58 | `macos-window-frame` | macOS Window Frame | `images-suite` | macOS Window Frame — Screenshot in a macOS window with traffic lights |
| 59 | `windows-window-frame` | Windows Window Frame | `images-suite` | Windows Window Frame — Screenshot in a Windows-style title bar |
| 60 | `phone-mockup` | Phone Mockup | `images-suite` | Phone Mockup — Screenshot inside a modern phone frame |
| 61 | `laptop-mockup` | Laptop Mockup | `images-suite` | Laptop Mockup — Screenshot on a laptop screen |
| 62 | `jpg-to-png` | JPG To PNG | `images-suite` | JPG to PNG — Convert JPG images to PNG, one or many |
| 63 | `png-to-jpg` | PNG To JPG | `images-suite` | PNG to JPG — Convert PNG images to JPG, one or many |
| 64 | `jpg-to-webp` | JPG To WebP | `images-suite` | JPG to WebP — Convert JPG images to WebP, one or many |
| 65 | `png-to-webp` | PNG To WebP | `images-suite` | PNG to WebP — Convert PNG images to WebP, one or many |
| 66 | `webp-to-jpg` | WebP To JPG | `images-suite` | WebP to JPG — Convert WebP images to JPG, one or many |
| 67 | `webp-to-png` | WebP To PNG | `images-suite` | WebP to PNG — Convert WebP images to PNG, one or many |
| 68 | `avif-to-jpg` | AVIF To JPG | `images-suite` | AVIF to JPG — Convert AVIF images to JPG, one or many |
| 69 | `avif-to-png` | AVIF To PNG | `images-suite` | AVIF to PNG — Convert AVIF images to PNG, one or many |
| 70 | `bmp-to-png` | BMP To PNG | `images-suite` | BMP to PNG — Convert BMP images to PNG, one or many |
| 71 | `gif-to-png` | GIF To PNG | `images-suite` | GIF to PNG — Convert GIF images to PNG, one or many |
| 72 | `gif-maker` | GIF Maker | `interactive-mount` | GIF Maker — Animated GIFs from a sequence of images |
| 73 | `favicon-generator` | Favicon Generator | `interactive-mount` | Favicon Generator — favicon.ico, PNG favicons, Apple touch and PWA icons from a logo or letter |
| 74 | `text-favicon` | Letter / Emoji Favicon | `images-suite` | A favicon from a letter, initials or an emoji |
| 75 | `image-to-ico` | Image to ICO | `images-suite` | Image to ICO — Convert PNG, JPG or SVG to a multi-size .ico file |
| 76 | `app-icon-generator` | App Icon Generator | `images-suite` | App Icon Generator — Every iOS and Android launcher icon size from one image |
| 77 | `remove-background` | Remove Background | `interactive-mount` | AI Background Remover — Remove any photo background locally with ISNet AI and swap transparent or solid colors |
| 78 | `remove-white-background` | Remove White Background | `images-suite` | Remove White Background — Turn white pixels transparent, including inside letters |
| 79 | `signature-extractor` | Signature Extractor | `images-suite` | Signature Extractor — Lift a handwritten signature off paper as a transparent PNG |
| 80 | `green-screen-remover` | Green Screen Remover | `images-suite` | Green Screen Remover — Chroma-key green or blue backgrounds with spill suppression |
| 81 | `meme-generator` | Meme Generator | `images-suite` | Meme Generator — Classic top and bottom text on any image |
| 82 | `add-caption` | Add Caption | `images-suite` | Add Caption to Image — A clean caption bar above or below an image |
| 83 | `add-text-to-image` | Add Text To Image | `images-suite` | Add Text to Image — Place text with outline, font and position on a photo |
| 84 | `image-to-ascii` | Image To ASCII | `images-suite` | Image to ASCII Art — Text art from an image, plain, Unicode blocks or coloured HTML |
| 85 | `sprite-sheet-generator` | Sprite Sheet Generator | `images-suite` | Sprite Sheet Generator — Pack icons or frames into one PNG with CSS and JSON |
| 86 | `placeholder-image` | Placeholder Image Generator | `images-suite` | Dummy images of any size as PNG, JPG, WebP or SVG |
| 87 | `image-to-base64` | Image To Base64 | `images-suite` | Image to Base64 — Encode an image as a Base64 data URI for HTML or CSS |
| 88 | `batch-images` | Batch Images | `images-suite` | Batch Image Processor — Resize, convert and compress many images to a ZIP |
| 89 | `pdf-images` | PDF Images | `images-suite` | Extract PDF Images — Save the images embedded inside a PDF |
| 90 | `svg-to-png` | SVG to PNG | `images-suite` | SVG to PNG — Rasterize SVG at any size |
| 91 | `color-blindness-simulator` | Color Blindness Simulator | `images-suite` | Color Blindness Simulator — See images and palettes as people with color vision deficiencies do |
| 92 | `background-generator` | Background Generator | `images-suite` | Wallpapers: mesh, gradients, noise and patterns at any size |
| 93 | `mesh-gradient-generator` | Mesh Gradient Generator | `images-suite` | Soft, blended multi-color gradients |
| 94 | `pattern-generator` | Pattern Generator | `images-suite` | Dots, grids, stripes, waves, checks and geometric patterns |
| 95 | `noise-texture-generator` | Noise Texture Generator | `images-suite` | Grainy textures as PNG |
| 96 | `css-pattern-generator` | CSS Pattern Generator | `images-suite` | Patterns you can copy as pure CSS backgrounds |
| 97 | `gif-frames` | GIF Frames | `images-suite` | GIF Frame Extractor — Split an animated GIF into individual frames |
| 98 | `webcam-photo` | Webcam Photo | `interactive-mount` | Take photos with your camera, with a countdown |

### PDF (`pdf` · PDF) — 59 tools (10 interactive, 49 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `pdf-merge` | Merge PDF | `interactive-mount` | Combine PDF files locally with thumbnail previews, drag-and-drop reorder, 90° rotation, and page ranges. |
| 2 | `pdf-split` | Split PDF | `interactive-mount` | Extract a specific page range into a clean standalone PDF. |
| 3 | `pdf-rotate` | Rotate PDF | `pdf` | Rotate pages by 90°, 180° or 270° and download immediately. |
| 4 | `images-to-pdf` | Images to PDF | `interactive-mount` | Combine multiple JPG, PNG or WebP images into a single PDF document. |
| 5 | `pdf-delete-pages` | Delete PDF Pages | `pdf` | Remove selected page numbers or ranges and save a clean PDF. |
| 6 | `pdf-reverse` | Reverse PDF Pages | `pdf` | Reverse the page order of a PDF document in one click. |
| 7 | `pdf-studio` | PDF Studio | `interactive-mount` | PDF Studio running locally in your browser with zero uploads. |
| 8 | `pdf-compress` | Compress PDF | `interactive-mount` | Compress PDF files locally in your browser with smart image resampling, vector text preservation, quality presets, and batch ZIP. |
| 9 | `pdf-editor` | PDF Editor | `interactive-mount` | Add text, images and signatures, fill forms, organize pages and redact PDFs |
| 10 | `pdf-unlock` | Unlock PDF | `pdf-suite` | Remove a PDF’s password or printing/copying restrictions |
| 11 | `pdf-redact` | Redact PDF (secure) | `pdf-suite` | Black out text so it’s truly removed, search or draw, then flatten |
| 12 | `pdf-viewer` | PDF Viewer | `interactive-mount` | PDF Viewer — Fast, private PDF reading with zoom and search |
| 13 | `pdf-extract` | PDF Extract | `pdf-suite` | Extract Pages — Pick pages and save them as a new PDF |
| 14 | `pdf-reorder` | PDF Reorder | `pdf-suite` | Reorder Pages — Drag pages into a new order |
| 15 | `pdf-duplicate` | PDF Duplicate | `pdf-suite` | Duplicate Pages — Copy pages within a document |
| 16 | `pdf-organizer` | PDF Organizer | `pdf-suite` | Page Organizer — Visual page grid for any document |
| 17 | `pdf-annotate` | PDF Annotate | `pdf-suite` | PDF Annotator — Highlight, underline, draw and comment |
| 18 | `pdf-sign` | PDF Sign | `interactive-mount` | Sign PDF — Draw or type a signature and place it |
| 19 | `pdf-to-text` | PDF To Text | `pdf-suite` | PDF to Text — Extract the text layer from every page |
| 20 | `pdf-inspector` | PDF Inspector | `pdf-suite` | PDF Metadata — View and edit title, author and document info |
| 21 | `pdf-remove-metadata` | PDF Remove Metadata | `pdf-suite` | Remove PDF Metadata — Strip author, software and XMP metadata |
| 22 | `pdf-size-analyzer` | PDF Size Analyzer | `pdf-suite` | PDF Size Analyzer — See what makes a PDF large: images, fonts, pages |
| 23 | `pdf-watermark` | PDF Watermark | `interactive-mount` | Add Watermark — Stamp text diagonally across pages |
| 24 | `pdf-page-numbers` | PDF Page Numbers | `pdf-suite` | Add Page Numbers — Number pages with your choice of format and position |
| 25 | `pdf-screenshot` | PDF Screenshot | `pdf-suite` | PDF Screenshot — Capture a region of a page as a crisp PNG |
| 26 | `pdf-delete-blank` | PDF Delete Blank | `pdf-suite` | Remove Pages by Range — Drop page ranges like 2-4, 9 |
| 27 | `pdf-compare` | PDF Compare | `pdf-suite` | Compare PDFs — Side-by-side, overlay, blink and difference views with per-page change scores |
| 28 | `pdf-header-footer` | PDF Header Footer | `pdf-suite` | PDF Header & Footer — Add file name, dates and page numbers to the top and bottom |
| 29 | `pdf-add-date` | PDF Add Date | `pdf-suite` | Add Date to PDF — Stamp today’s (or any) date on every page |
| 30 | `pdf-bates` | PDF Bates | `pdf-suite` | Bates Numbering — Sequential legal numbering like ACME-000001 |
| 31 | `pdf-flatten` | PDF Flatten | `pdf-suite` | Flatten PDF Form — Turn filled-in form fields into fixed page content |
| 32 | `pdf-structure` | PDF Structure | `pdf-suite` | PDF Structure Inspector — Version, pages, fonts, attachments, color spaces and annotations |
| 33 | `pdf-page-counter` | PDF Page Counter | `pdf-suite` | PDF Page Counter — How many pages: plus paper sizes and orientation |
| 34 | `pdf-page-dimensions` | PDF Page Dimensions | `pdf-suite` | PDF Page Size & Orientation — Exact size, paper name, rotation and boxes for every page |
| 35 | `pdf-version` | PDF Version | `pdf-suite` | PDF Version Checker — PDF version, encryption, tagging and fast web view |
| 36 | `pdf-fonts` | PDF Fonts | `pdf-suite` | PDF Font Inspector — Which fonts are used, embedded or substituted |
| 37 | `pdf-attachments` | PDF Attachments | `pdf-suite` | PDF Attachment Extractor — List and save files embedded inside a PDF |
| 38 | `pdf-color-space` | PDF Color Space | `pdf-suite` | PDF Color Space Inspector — Image color spaces (RGB, CMYK, gray) and annotation types |
| 39 | `text-to-pdf` | Text To PDF | `pdf-suite` | Text to PDF — Turn plain text into a clean, paginated PDF |
| 40 | `markdown-to-pdf` | Markdown to PDF | `pdf-suite` | Markdown to PDF — Print Markdown as a styled PDF (any language) |
| 41 | `docx-to-pdf` | Word to PDF | `pdf-suite` | Convert Word documents (DOCX) to PDF with selectable text |
| 42 | `pptx-to-pdf` | PowerPoint to PDF | `pdf-suite` | Convert PowerPoint slides (PPTX) to a PDF, one slide per page |
| 43 | `html-to-pdf` | HTML to PDF | `pdf-suite` | HTML to PDF — Print sanitized HTML as a PDF via your browser |
| 44 | `pdf-word-counter` | PDF Word Counter | `pdf-suite` | PDF Word Counter — Words, characters, reading time and per-page counts |
| 45 | `pdf-to-html` | PDF To HTML | `pdf-suite` | PDF to HTML — Convert the text layer into simple semantic HTML |
| 46 | `pdf-presentation` | PDF Presentation | `interactive-mount` | PDF Presentation Mode — Full-screen slides with keyboard navigation |
| 47 | `pdf-to-webp` | PDF To WebP | `pdf-suite` | PDF to WebP — Render pages as WebP images (where the browser supports it) |
| 48 | `pdf-to-jpg` | PDF To JPG | `pdf-suite` | PDF to JPG — Render pages as JPEG images |
| 49 | `pdf-to-png` | PDF To PNG | `pdf-suite` | PDF to PNG — Render pages as lossless PNG images |
| 50 | `pdf-extract-odd-even` | PDF Extract Odd Even | `pdf-suite` | Extract Odd or Even Pages — Split out odd or even pages (e.g. for duplex scans) |
| 51 | `pdf-protect` | PDF Protect | `pdf-suite` | Protect PDF — Encrypt a PDF with a password (AES-256) |
| 52 | `pdf-change-password` | PDF Change Password | `pdf-suite` | Change PDF Password — Replace the password or permissions of a protected PDF |
| 53 | `pdf-restrict` | PDF Restrict | `pdf-suite` | Restrict PDF Permissions — Block copying, editing or printing without an open password |
| 54 | `pdf-n-up` | PDF N Up | `pdf-suite` | N-up PDF (Pages per Sheet) — Put 2, 4, 6, 9 or 16 pages on each sheet to save paper |
| 55 | `pdf-booklet` | PDF Booklet | `pdf-suite` | PDF Booklet Maker — Impose pages for printing and folding into a booklet |
| 56 | `pdf-crop` | PDF Crop | `pdf-suite` | Crop PDF — Trim page margins, with automatic white-space detection |
| 57 | `pdf-resize` | PDF Resize | `pdf-suite` | Resize PDF Pages — Scale pages to A4, Letter, A3, A5 or Legal |
| 58 | `pdf-margins` | PDF Margins | `pdf-suite` | Add Margins to PDF — Add white space around pages for binding or notes |
| 59 | `pdf-interleave` | PDF Interleave | `pdf-suite` | Merge Front & Back Scans — Interleave two PDFs: front 1, back 1, front 2… |

### Data (`data` · 数据) — 38 tools (0 interactive, 38 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `csv-json` | CSV to JSON | `data` | Parse CSV tables into clean formatted JSON arrays. |
| 2 | `json-csv` | JSON to CSV | `data` | Flatten JSON object arrays into spreadsheet-ready CSV. |
| 3 | `csv-preview` | CSV Preview | `data` | Inspect delimited CSV data in a readable table view. |
| 4 | `csv-cleaner` | CSV Cleaner | `data` | Trim cell whitespace, normalize spacing and drop empty CSV rows. |
| 5 | `csv-duplicates` | CSV Duplicate Remover | `data` | Remove duplicate CSV rows while keeping the header intact. |
| 6 | `csv-studio` | CSV Studio | `data-suite` | CSV Studio running locally in your browser with zero uploads. |
| 7 | `json-studio` | JSON Studio | `data-suite` | JSON Studio running locally in your browser with zero uploads. |
| 8 | `mock-data-generator` | Mock Data Generator | `data-suite` | Synthetic users, orders and more, JSON, CSV, SQL or TypeScript |
| 9 | `csv-analyzer` | CSV Analyzer | `data-suite` | CSV Analyzer — Column types, statistics, distributions and outliers |
| 10 | `csv-chart` | CSV Chart | `data-suite` | CSV Charts — Bar, line, histogram, scatter and pie charts |
| 11 | `csv-missing` | CSV Missing | `data-suite` | Missing Value Analyzer — Find empty cells per column at a glance |
| 12 | `csv-split-column` | CSV Split Column | `data-suite` | Column Splitter — Split one column into several by a delimiter |
| 13 | `csv-merge-columns` | CSV Merge Columns | `data-suite` | Column Merger — Join columns into one with a separator |
| 14 | `csv-sort-filter` | CSV Sort Filter | `data-suite` | Sort & Filter Data — Sort by any column and filter rows instantly |
| 15 | `json-validator` | JSON Validator | `data-suite` | JSON Validator — Find syntax errors with exact line and column |
| 16 | `json-viewer` | JSON Viewer | `data-suite` | JSON Viewer — Collapsible tree view for large documents |
| 17 | `json-schema` | JSON Schema | `data-suite` | JSON Schema Generator — Infer a JSON Schema from sample data |
| 18 | `json-diff` | JSON Diff | `data-suite` | JSON Diff — Compare two JSON documents, key order ignored |
| 19 | `tsv-to-csv` | CSV · Text | `data-suite` | TSV to CSV — Tab-separated to comma-separated, with correct quoting |
| 20 | `csv-to-tsv` | CSV To TSV | `data-suite` | CSV to TSV — Comma-separated to tab-separated |
| 21 | `csv-delimiter-converter` | CSV Delimiter Converter | `data-suite` | CSV Delimiter Converter — Switch between comma, semicolon, tab and pipe |
| 22 | `csv-validator` | CSV Validator | `data-suite` | CSV Validator — Find ragged rows, duplicate headers and parse errors |
| 23 | `csv-formatter` | CSV Formatter | `data-suite` | CSV Formatter — Normalize quoting, trim cells and fix line endings |
| 24 | `statistics-calculator` | Statistics Calculator | `data-suite` | Statistics Calculator — Mean, median, mode, standard deviation, percentiles and outliers |
| 25 | `standard-deviation` | Standard Deviation Calculator | `data-suite` | Sample and population standard deviation and variance |
| 26 | `percentile-calculator` | Percentile Calculator | `data-suite` | Quartiles, IQR and P10–P99 |
| 27 | `yaml-json` | YAML · JSON | `data-suite` | YAML ⇄ JSON — Convert between YAML and JSON both ways |
| 28 | `json-minifier` | JSON Minifier | `data-suite` | JSON Minifier — Remove whitespace and see the size saved |
| 29 | `json-sort-keys` | JSON Sort Keys | `data-suite` | JSON Sort Keys — Alphabetize keys at every level |
| 30 | `json-flatten` | JSON Flatten | `data-suite` | JSON Flatten — Nested objects to dot-path keys |
| 31 | `json-unflatten` | JSON Unflatten | `data-suite` | JSON Unflatten — Dot-path keys back to nested JSON |
| 32 | `json-escape` | JSON Escape | `data-suite` | JSON Escape — Turn text into a JSON string literal |
| 33 | `json-unescape` | JSON Unescape | `data-suite` | JSON Unescape — Turn a JSON string literal back into text |
| 34 | `json-path` | JSON Path | `data-suite` | JSONPath Tester — Query JSON with $.store.book[*].title and filters |
| 35 | `json-to-typescript` | JSON to Typescript | `data-suite` | JSON to TypeScript — Generate interfaces from a JSON sample |
| 36 | `csv-to-sql` | CSV To SQL | `data-suite` | CSV to SQL INSERT — INSERT statements (and CREATE TABLE) from CSV |
| 37 | `json-to-sql` | JSON to SQL | `data-suite` | JSON to SQL INSERT — INSERT statements from an array of JSON objects |
| 38 | `mock-csv` | Mock CSV Generator | `data-suite` | Synthetic CSV datasets from a schema |

### Developer (`developer` · 开发) — 107 tools (10 interactive, 97 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `json-formatter` | JSON Formatter | `interactive-mount` | Live JSON formatter and validator with Code/Tree views, JSONPath copy, line/column errors, and 1-click Auto-repair. |
| 2 | `url-codec` | URL Encoder / Decoder | `basic` | Encode or decode query parameters and percent-escaped URLs. |
| 3 | `timestamp` | Timestamp Converter | `basic` | Convert Unix epoch seconds or milliseconds to readable dates. |
| 4 | `base64` | Base64 Encoder / Decoder | `interactive-mount` | Encode or decode UTF-8 text as standard or URL-safe Base64. |
| 5 | `uuid-generator` | UUID Generator | `basic` | Generate random UUID v4 and time-ordered UUID v7 identifiers in bulk. |
| 6 | `jwt-decoder` | JWT Decoder | `interactive-mount` | Inspect JWT header, payload claims and expiration time locally. |
| 7 | `regex-tester` | Regex Tester | `interactive-mount` | Test regular expressions with flags, capture groups and replacement. |
| 8 | `diff-checker` | Diff Checker | `interactive-mount` | Compare two blocks of text or code line by line. |
| 9 | `html-entities` | HTML Entity Encoder | `basic` | Escape or unescape HTML special characters safely. |
| 10 | `url-parser` | URL Parser | `basic` | Break any URL into protocol, host, path, hash and query parameters. |
| 11 | `slug-generator` | Slug Generator | `basic` | Convert titles into clean, SEO-friendly URL slugs. |
| 12 | `nanoid-generator` | Nano ID Generator | `basic` | Generate compact, URL-friendly random Nano IDs using Web Crypto. |
| 13 | `timestamp-converter` | Timestamp Converter (Developer) | `dev-suite` | Unix time, ISO 8601 and time zones |
| 14 | `color-tools` | Color Picker | `dev-suite` | Pick and convert HEX, RGB, HSL, HSV and OKLCH |
| 15 | `url-cleaner` | URL Cleaner | `dev-suite` | Strip utm_, fbclid, gclid and other tracking from links |
| 16 | `regex-library` | Regex Patterns | `dev-suite` | Ready-made patterns for emails, URLs, dates and more |
| 17 | `base64-decode` | Base64 Decode | `dev-suite` | Base64 Decoder — Decode Base64 back to text or a file |
| 18 | `url-decoder` | URL Decoder | `dev-suite` | URL Decoder — Decode percent-encoded URLs and parameters |
| 19 | `html-decode` | HTML Decode | `dev-suite` | HTML Decoder — Turn &amp; and &#x27; back into characters |
| 20 | `sql-formatter` | SQL Formatter | `dev-suite` | SQL Formatter — Format and highlight SQL for many dialects |
| 21 | `sql-minifier` | SQL Minifier | `dev-suite` | SQL Minifier — Collapse SQL onto a single line |
| 22 | `yaml-formatter` | YAML | `dev-suite` | YAML Formatter — Validate and format YAML, convert to JSON |
| 23 | `xml-formatter` | XML Formatter | `dev-suite` | XML Formatter — Pretty-print, minify and validate XML |
| 24 | `xml-validator` | XML Validator | `dev-suite` | XML Validator — Check that XML is well-formed |
| 25 | `cron-helper` | Cron Expression Helper | `dev-suite` | Explain cron schedules and preview next runs |
| 26 | `http-status` | HTTP Status Codes | `dev-suite` | Every status code with meaning and usage |
| 27 | `mime-lookup` | MIME Type Lookup | `dev-suite` | Find the MIME type for an extension, or the reverse |
| 28 | `user-agent` | User-Agent Inspector | `dev-suite` | Parse browser, engine, OS and device from a UA string |
| 29 | `browser-info` | Browser Info | `dev-suite` | Screen, features and capabilities of this browser |
| 30 | `keyboard-tester` | Keyboard Inspector | `interactive-mount` | See key, code and modifiers for any keypress, plus app shortcuts |
| 31 | `hex-encoder` | Hex Encoder | `dev-suite` | Hex Encoder — Text to hexadecimal UTF-8 bytes |
| 32 | `hex-decoder` | Hex Decoder | `dev-suite` | Hex Decoder — Hexadecimal bytes back to text |
| 33 | `binary-converter` | Binary Converter | `dev-suite` | Text ⇄ Binary — Text to 8-bit binary and back |
| 34 | `ascii-converter` | ASCII Converter | `dev-suite` | Text ⇄ ASCII Codes — Characters to decimal byte values and back |
| 35 | `octal-converter` | Octal Converter | `dev-suite` | Text ⇄ Octal — Characters to octal byte values |
| 36 | `unicode-converter` | Unicode Converter | `dev-suite` | Unicode Escape Converter — Text ⇄ \u escapes, code points and back |
| 37 | `code-point-converter` | Code Point Converter | `dev-suite` | Text ⇄ Unicode Code Points — U+0041 notation for every character |
| 38 | `base32-encoder` | Base32 Encoder | `dev-suite` | Base32 Encode / Decode — RFC 4648 Base32 (used by TOTP secrets) |
| 39 | `rot13` | Rot13 | `dev-suite` | ROT13 — The classic letter-rotation cipher |
| 40 | `morse-code` | Morse Code | `dev-suite` | Morse Code Translator — Text ⇄ Morse code |
| 41 | `unicode-inspector` | Unicode Inspector | `dev-suite` | Unicode Character Inspector — Code point, UTF-8/16 bytes and type of every character |
| 42 | `utm-cleaner` | UTM Cleaner | `dev-suite` | Remove UTM campaign parameters from a link |
| 43 | `query-string-builder` | Query String Builder | `dev-suite` | Build properly encoded ?key=value strings |
| 44 | `query-string-parser` | Query String Parser | `dev-suite` | See every parameter in a URL, decoded |
| 45 | `utm-builder` | UTM Link Builder | `dev-suite` | Campaign URLs with utm_source, medium and campaign |
| 46 | `http-client` | HTTP Client | `interactive-mount` | Send GET, POST, PUT, PATCH and DELETE requests from your browser |
| 47 | `curl-converter` | cURL Converter | `dev-suite` | Turn a cURL command into fetch, Axios, Python, Go or PHP |
| 48 | `curl-generator` | cURL Generator | `dev-suite` | Build a cURL command from a request form |
| 49 | `fetch-generator` | fetch() Code Generator | `dev-suite` | JavaScript fetch code for any request |
| 50 | `axios-generator` | Axios Code Generator | `dev-suite` | Axios request code for any request |
| 51 | `httpie-generator` | HTTPie Command Generator | `dev-suite` | HTTPie commands for any request |
| 52 | `http-headers-reference` | HTTP Headers Reference | `dev-suite` | What every common request and response header does |
| 53 | `git-commands` | Git Command Reference | `dev-suite` | Everyday git commands, with undo recipes |
| 54 | `ascii-table` | ASCII Table | `dev-suite` | All 128 ASCII characters with decimal, hex, octal and binary |
| 55 | `gitignore-generator` | Gitignore Generator | `dev-suite` | Combine templates for Node, Python, Go, Rust, Next.js, IDEs and OSes |
| 56 | `conventional-commit` | Conventional Commit Builder | `dev-suite` | Well-formed commit messages with type, scope and breaking changes |
| 57 | `git-branch-name` | Git Branch Name Generator | `dev-suite` | Clean branch names from a ticket and description |
| 58 | `semver-calculator` | SemVer Calculator | `dev-suite` | Parse, compare and bump versions; check npm ranges |
| 59 | `semver-parser` | SemVer Parser | `dev-suite` | Major, minor, patch, pre-release and build parts |
| 60 | `github-url-parser` | GitHub URL Parser | `dev-suite` | Owner, repo, branch and path, plus raw, clone and ZIP links |
| 61 | `sql-insert-generator` | SQL INSERT Generator | `dev-suite` | Batch INSERTs for PostgreSQL, MySQL, SQLite and SQL Server |
| 62 | `sql-in-clause` | SQL IN Clause Generator | `dev-suite` | Turn a list of values into IN (…) |
| 63 | `mock-json` | Mock JSON Generator | `dev-suite` | Synthetic JSON records from a schema |
| 64 | `html-formatter` | HTML Formatter | `dev-suite` | HTML Formatter — Beautify HTML with consistent indentation |
| 65 | `html-minifier` | HTML Minifier | `dev-suite` | HTML Minifier — Remove whitespace and comments from HTML |
| 66 | `css-formatter` | CSS Formatter | `dev-suite` | Beautify CSS rules and media queries |
| 67 | `css-minifier` | CSS Minifier | `dev-suite` | Smaller CSS with strings and comments handled safely |
| 68 | `html-playground` | HTML / CSS / JS Playground | `interactive-mount` | Write code and see it run in a locked-down sandbox |
| 69 | `css-playground` | CSS Playground | `interactive-mount` | Try CSS against live HTML |
| 70 | `javascript-playground` | JavaScript Playground | `interactive-mount` | Run JavaScript with a console, no network access |
| 71 | `regex-escape` | Regex Escape | `dev-suite` | Escape special characters so text matches literally |
| 72 | `regex-splitter` | Regex Splitter | `dev-suite` | Split text on a regular expression |
| 73 | `regex-match-extractor` | Regex Match Extractor | `dev-suite` | Pull every match or capture group into a list |
| 74 | `jwt-generator` | JWT Generator / Signer | `dev-suite` | Sign JWTs with HS256, RS256, PS256, ES256 or EdDSA |
| 75 | `subnet-calculator` | Subnet / CIDR Calculator | `dev-suite` | Network, broadcast, host range and mask for any IPv4 CIDR |
| 76 | `cidr-splitter` | Subnet Splitter | `dev-suite` | Divide a network into equal smaller subnets |
| 77 | `ip-range-to-cidr` | IP Range to CIDR | `dev-suite` | The smallest set of CIDR blocks covering a range |
| 78 | `ipv6-calculator` | IPv6 Calculator | `dev-suite` | Compress, expand and analyse IPv6 addresses and prefixes |
| 79 | `ip-converter` | IP Address Converter | `dev-suite` | IPv4 as integer, hex, binary and IPv4-mapped IPv6 |
| 80 | `chmod-calculator` | chmod Calculator | `dev-suite` | Unix permissions: checkboxes, octal, symbolic and umask |
| 81 | `code-to-image` | Code To Image | `dev-suite` | Code to Image — Beautiful highlighted code screenshots for slides and posts |
| 82 | `camel-case` | Camel Case | `text-suite` | camelCase — Convert text to camelCase |
| 83 | `pascal-case` | Pascal Case | `text-suite` | PascalCase — Convert text to PascalCase |
| 84 | `snake-case` | Snake Case | `text-suite` | snake_case — Convert text to snake_case |
| 85 | `kebab-case` | Kebab Case | `text-suite` | kebab-case — Convert text to kebab-case |
| 86 | `whitespace-visualizer` | Whitespace Visualizer | `text-suite` | Whitespace Visualizer — Reveal tabs, NBSPs and invisible characters |
| 87 | `constant-case` | Constant Case | `text-suite` | CONSTANT_CASE — Convert text to CONSTANT_CASE |
| 88 | `dot-case` | Dot Case | `text-suite` | dot.case — Convert text to dot.case |
| 89 | `path-case` | Path Case | `text-suite` | path/case — Convert text to path/case |
| 90 | `lowercase` | Lowercase | `text-suite` | lowercase — Convert text to lowercase |
| 91 | `uppercase` | Uppercase | `text-suite` | UPPERCASE — Convert text to UPPERCASE |
| 92 | `title-case` | Title Case | `text-suite` | Title Case — Convert text to Title Case |
| 93 | `sentence-case` | Sentence Case | `text-suite` | Sentence case — Convert text to Sentence case |
| 94 | `clamp-generator` | CSS clamp() Generator | `dev-suite` | Fluid font sizes and spacing between two viewport widths |
| 95 | `hex-viewer` | Hex Viewer | `dev-suite` | Raw bytes of any file in hex and ASCII, with search and an inspector |
| 96 | `px-to-rem` | px ⇄ rem / em Converter | `dev-suite` | Pixels to rem and em (and back) for any root size |
| 97 | `viewport-calculator` | Viewport Unit Calculator | `dev-suite` | vw, vh, vmin and vmax to pixels |
| 98 | `grid-calculator` | 8px Grid Calculator | `dev-suite` | Snap sizes to an 8-point (or any) grid |
| 99 | `golden-ratio` | Golden Ratio Calculator | `dev-suite` | Split a size by φ and build a golden type scale |
| 100 | `number-base-converter` | Number Base Converter | `dev-suite` | Binary, octal, decimal, hex and any base 2–36, any size |
| 101 | `random-string` | Random String Generator | `dev-suite` | Random strings from any character set |
| 102 | `secret-generator` | Secret Key Generator | `dev-suite` | 256-bit keys as hex, Base64 or Base64URL |
| 103 | `totp-generator` | 2FA Code Generator (TOTP) | `dev-suite` | Live authenticator codes from a secret or otpauth:// link, plus setup QR codes |
| 104 | `key-pair-generator` | Key Pair Generator | `dev-suite` | Ed25519, RSA and ECDSA keys as OpenSSH, PEM and JWK |
| 105 | `ssh-key-generator` | SSH Key Generator | `dev-suite` | id_ed25519 / id_rsa key pairs ready for ~/.ssh and GitHub |
| 106 | `rsa-key-generator` | RSA Key Generator | `dev-suite` | 2048–4096-bit RSA keys in PEM (SPKI / PKCS#8) |
| 107 | `og-image-maker` | OG Image Maker | `dev-suite` | Open Graph Image (1200×630) — Link-preview images for websites and blogs |

### Text (`text` · 文本) — 51 tools (1 interactive, 50 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `word-count` | Word Counter | `basic` | Count characters, words, lines and reading time in real time. |
| 2 | `sort-lines` | Sort Lines | `basic` | Sort text lines alphabetically, numerically or in reverse. |
| 3 | `unique-lines` | Remove Duplicate Lines | `basic` | Deduplicate repeated lines while preserving original order. |
| 4 | `case-converter` | Case Converter | `basic` | Convert text to UPPER, lower, Title, camelCase, snake_case and more. |
| 5 | `text-cleaner` | Text Cleaner | `basic` | Trim spaces, collapse blank lines, strip HTML tags and remove URLs. |
| 6 | `markdown-preview` | Markdown Preview | `interactive-mount` | Convert Markdown syntax into clean sanitized HTML ready to copy or export. |
| 7 | `character-counter` | Character Counter | `basic` | Measure characters, non-space length, UTF-8 bytes, sentences and paragraphs. |
| 8 | `reading-time` | Reading Time Estimator | `basic` | Estimate silent reading and speaking duration at custom speeds. |
| 9 | `lorem-ipsum` | Lorem Ipsum Generator | `basic` | Generate clean placeholder paragraphs or sentences for layouts. |
| 10 | `markdown-editor` | Markdown Editor | `text-suite` | Markdown Editor running locally in your browser with zero uploads. |
| 11 | `text-analyzer` | Text Analyzer | `text-suite` | Text Analyzer — Words, sentences, paragraphs, reading time |
| 12 | `remove-duplicate-lines` | Remove Duplicate Lines (Text) | `text-suite` | Remove Duplicate Lines — Keep the first of every repeated line |
| 13 | `reverse-lines` | Reverse Lines | `text-suite` | Reverse Lines — Flip the order of lines |
| 14 | `remove-empty-lines` | Remove Empty Lines | `text-suite` | Remove Empty Lines — Delete blank lines |
| 15 | `extract-urls` | Extract Urls | `text-suite` | Extract URLs — Pull every link out of text |
| 16 | `extract-emails` | Extract Emails | `text-suite` | Extract Emails — Find every email address |
| 17 | `extract-hashtags` | Extract Hashtags | `text-suite` | Extract Hashtags — Collect #hashtags from posts |
| 18 | `extract-mentions` | Extract Mentions | `text-suite` | Extract Mentions — Collect @mentions from posts |
| 19 | `text-diff` | Text Diff | `text-suite` | Text Diff — Compare two versions of any text |
| 20 | `find-replace` | Find Replace | `text-suite` | Find & Replace — Replace text with plain or regex search |
| 21 | `line-numbers` | Line Numbers | `text-suite` | Line Numbers — Add or remove line numbers |
| 22 | `markdown-to-html` | Markdown to HTML | `text-suite` | Markdown to HTML — Convert Markdown to clean, sanitized HTML |
| 23 | `html-to-markdown` | HTML to Markdown | `text-suite` | HTML to Markdown — Convert HTML (sanitized first) into Markdown |
| 24 | `markdown-toc` | Markdown Toc | `text-suite` | Markdown TOC Generator — Table of contents with GitHub-style anchors |
| 25 | `markdown-link-extractor` | Markdown Link Extractor | `text-suite` | Markdown Link Extractor — Every link, image and reference in a Markdown file |
| 26 | `markdown-formatter` | Markdown Formatter | `text-suite` | Markdown Formatter — Consistent headings, bullets and spacing |
| 27 | `duplicate-word-finder` | Duplicate Word Finder | `text-suite` | Duplicate Word Finder — Overused words and accidental doubles like “the the” |
| 28 | `repeated-phrase-finder` | Repeated Phrase Finder | `text-suite` | Repeated Phrase Finder — Phrases you used more than once |
| 29 | `shuffle-lines` | Shuffle Lines | `text-suite` | Shuffle Lines — Randomize the order of lines |
| 30 | `trim-whitespace` | Trim Whitespace | `text-suite` | Trim Whitespace — Remove spaces at the start and end of every line |
| 31 | `remove-extra-spaces` | Remove Extra Spaces | `text-suite` | Remove Extra Spaces — Collapse runs of spaces into one |
| 32 | `strip-html-tags` | Strip HTML Tags | `text-suite` | Strip HTML Tags — Plain text from HTML markup |
| 33 | `smart-quotes` | Smart Quotes | `text-suite` | Smart Quotes to Straight — Replace curly quotes and apostrophes with straight ones |
| 34 | `extract-numbers` | Extract Numbers | `text-suite` | Extract Numbers — Pull every number out of text |
| 35 | `extract-phone-numbers` | Extract Phone Numbers | `text-suite` | Extract Phone Numbers — Find phone numbers in text |
| 36 | `sentence-counter` | Sentence Counter | `text-suite` | Sentence Counter — Sentences, average length and readability |
| 37 | `paragraph-counter` | Paragraph Counter | `text-suite` | Paragraph Counter — How many paragraphs, words per paragraph |
| 38 | `line-counter` | Line Counter | `text-suite` | Line Counter — Lines, blank lines and the longest line |
| 39 | `markdown-diff` | Markdown · Text | `text-suite` | Markdown Diff — Compare two Markdown documents line by line |
| 40 | `fancy-text-generator` | Fancy Text Generator | `text-suite` | Fancy Text Generator — 30 Unicode styles: bold, script, bubbles, upside-down, that paste anywhere |
| 41 | `bold-text-generator` | Bold Text Generator | `text-suite` | 𝐁𝐨𝐥𝐝 Unicode text for posts and bios |
| 42 | `italic-text-generator` | Italic Text Generator | `text-suite` | 𝘐𝘵𝘢𝘭𝘪𝘤 Unicode text that pastes anywhere |
| 43 | `cursive-text-generator` | Cursive Text Generator | `text-suite` | 𝒮𝒸𝓇𝒾𝓅𝓉 and cursive Unicode letters |
| 44 | `strikethrough-text` | Strikethrough Text | `text-suite` | S̶t̶r̶i̶k̶e̶ through text with combining marks |
| 45 | `upside-down-text` | Upside Down Text | `text-suite` | Flip text upside down (ʇxǝʇ uʍop ǝpısdn) |
| 46 | `small-caps-text` | Small Caps Text | `text-suite` | sᴍᴀʟʟ ᴄᴀᴘs Unicode text |
| 47 | `bubble-text` | Bubble Text | `text-suite` | Ⓒⓘⓡⓒⓛⓔⓓ and squared letters |
| 48 | `fancy-to-plain-text` | Fancy To Plain Text | `text-suite` | Fancy Text to Plain Text — Turn Unicode-styled text back into normal letters |
| 49 | `text-redactor` | Text Redactor | `text-suite` | Text Redactor — Black out emails, phone numbers, cards and names |
| 50 | `encrypt-text` | Encrypt Text | `text-suite` | Encrypt Text — Turn a message into password-protected Base64 |
| 51 | `decrypt-text` | Decrypt Text | `text-suite` | Decrypt Text — Read a message encrypted with Encrypt Text |

### Design (`design` · 设计) — 23 tools (0 interactive, 23 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `color` | Color Converter | `basic` | Translate colors across HEX, RGB and HSL with live swatch. |
| 2 | `gradient` | Gradient Generator | `basic` | Build linear CSS gradients with customizable angle and stops. |
| 3 | `shadow` | Shadow Generator | `basic` | Tune box-shadow offset, blur, spread and opacity visually. |
| 4 | `contrast-checker` | Contrast Checker | `basic` | Check WCAG 2.1 AA and AAA contrast ratios for foreground and background colors. |
| 5 | `svg-tools` | SVG Viewer | `design-files-media-suite` | SVG Viewer running locally in your browser with zero uploads. |
| 6 | `palette-generator` | Palette Generator | `design-files-media-suite` | Harmonies, shades, tints and full scales |
| 7 | `css-shadow` | CSS Shadow | `design-files-media-suite` | Layered CSS box-shadows with live preview |
| 8 | `border-radius` | Border Radius | `design-files-media-suite` | Per-corner border-radius CSS |
| 9 | `type-scale` | Type Scale | `design-files-media-suite` | Modular typographic scale as CSS |
| 10 | `font-pairing` | Font Pairing | `design-files-media-suite` | Try heading and body font combinations |
| 11 | `font-inspector` | Font | `design-files-media-suite` | Font Preview — Preview local font files and type specimens |
| 12 | `svg-optimizer` | SVG Optimizer | `design-files-media-suite` | SVG Optimizer — Minify SVG and strip editor metadata |
| 13 | `svg-inspector` | SVG Inspector | `design-files-media-suite` | SVG Inspector — viewBox, dimensions, elements and safety report |
| 14 | `spacing-calculator` | Spacing Calculator | `design-files-media-suite` | px ⇄ rem and spacing scales as CSS tokens |
| 15 | `text-shadow-generator` | Text Shadow Generator | `design-files-media-suite` | Layered, 3D and neo-brutal text shadows |
| 16 | `glassmorphism-generator` | Glassmorphism Generator | `design-files-media-suite` | Frosted-glass cards with backdrop blur |
| 17 | `neumorphism-generator` | Neumorphism Generator | `design-files-media-suite` | Soft UI surfaces: flat, concave, convex, pressed |
| 18 | `neo-brutalism-generator` | Neo-Brutalism Generator | `design-files-media-suite` | Thick borders, hard shadows and tactile states |
| 19 | `css-button-generator` | CSS Button Generator | `design-files-media-suite` | Solid, outline, soft and neo-brutal buttons with hover states |
| 20 | `css-blob-generator` | CSS Blob Generator | `design-files-media-suite` | Organic blob shapes with pure border-radius |
| 21 | `css-noise-generator` | CSS Noise Generator | `design-files-media-suite` | Grain texture as a tiny inline SVG |
| 22 | `responsive-font-calculator` | Responsive Font Calculator | `design-files-media-suite` | Font size that scales with the viewport, as clamp() |
| 23 | `dpi-calculator` | DPI & Print Size | `design-files-media-suite` | Pixels, inches and DPI for printing |

### Career (`career` · 求职) — 3 tools (0 interactive, 3 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `resume` | Résumé Layout | `basic` | Format structured sections into a printable résumé sheet. |
| 2 | `cover-letter` | Cover Letter Layout | `basic` | Assemble a clean, print-ready cover letter layout. |
| 3 | `keyword-match` | Job Keyword Matcher | `basic` | Compare your résumé text against a job description. |

### Files (`files` · 文件) — 13 tools (0 interactive, 13 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `file-info` | File Inspector | `files` | Inspect MIME type, byte size, timestamps and header signature. |
| 2 | `zip-create` | Create ZIP | `files` | Bundle multiple local files into a single ZIP archive. |
| 3 | `zip-extract` | Extract ZIP | `files` | Browse archive entries and save individual files locally. |
| 4 | `zip-tool` | ZIP Extractor | `design-files-media-suite` | ZIP Extractor running locally in your browser with zero uploads. |
| 5 | `file-type-detector` | File Type Detector | `design-files-media-suite` | Identify a file by its contents, not its name |
| 6 | `file-size-analyzer` | File Size Analyzer | `design-files-media-suite` | See what takes up space in a folder |
| 7 | `batch-rename` | Batch Rename | `design-files-media-suite` | Rename many files with patterns, then download as ZIP |
| 8 | `duplicate-files` | Duplicate File Finder | `design-files-media-suite` | Find identical files by content hash |
| 9 | `file-compare` | File Compare | `design-files-media-suite` | Check whether two files are byte-for-byte identical |
| 10 | `folder-inspector` | Folder Overview | `design-files-media-suite` | Count files by type across a dropped folder |
| 11 | `zip-browser` | ZIP archive | `design-files-media-suite` | Archive Browser — Look inside ZIP files without extracting |
| 12 | `encrypt-file` | Encrypt File | `design-files-media-suite` | Lock any file with a password (AES-256-GCM) |
| 13 | `decrypt-file` | Decrypt File | `design-files-media-suite` | Open a .enc file encrypted with Encrypt File |

### Utilities (`utilities` · 实用工具) — 81 tools (5 interactive, 76 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `units` | Unit Converter | `basic` | Convert length, weight, temperature and data size units. |
| 2 | `aspect-ratio` | Aspect Ratio Calculator | `basic` | Calculate simplified ratios and scale dimensions proportionally. |
| 3 | `qr` | QR Code Generator | `interactive-mount` | Generate crisp SVG and PNG QR codes for links or text. |
| 4 | `compound-interest` | Compound Interest | `basic` | Calculate year-by-year investment growth with recurring contributions. |
| 5 | `qr-generator` | QR Generator | `interactive-mount` | QR Code Generator running locally in your browser with zero uploads. |
| 6 | `length-converter` | Length Converter | `calc-suite` | Convert length units instantly |
| 7 | `weight-converter` | Weight Converter | `calc-suite` | Convert weight units instantly |
| 8 | `temperature-converter` | Temperature Converter | `calc-suite` | Convert temperature units instantly |
| 9 | `speed-converter` | Speed Converter | `calc-suite` | Convert speed units instantly |
| 10 | `area-converter` | Area Converter | `calc-suite` | Convert area units instantly |
| 11 | `volume-converter` | Volume Converter | `calc-suite` | Convert volume units instantly |
| 12 | `bytes-converter` | Bytes Converter | `calc-suite` | Convert bytes units instantly |
| 13 | `percentage-calculator` | Percentage Calculator | `calc-suite` | Percent of, what percent, change and difference |
| 14 | `percentage-change` | Percentage Change | `calc-suite` | Increase or decrease between two values |
| 15 | `ratio-calculator` | Ratio Calculator | `calc-suite` | Simplify ratios and solve a : b = c : x |
| 16 | `cagr-calculator` | CAGR Calculator | `calc-suite` | Compound annual growth rate between two values |
| 17 | `loan-calculator` | Loan Calculator | `calc-suite` | Monthly payment, total interest and amortization |
| 18 | `emi-calculator` | EMI Calculator | `calc-suite` | Equated monthly installment for any loan |
| 19 | `tip-calculator` | Tip Calculator | `calc-suite` | Tip and split the bill |
| 20 | `time-calculator` | Time Calculator | `calc-suite` | Add and subtract hours, minutes and seconds |
| 21 | `date-difference` | Date Difference | `calc-suite` | Days, weeks and business days between dates |
| 22 | `timezone-converter` | Time Zone Converter | `calc-suite` | Compare a moment across time zones |
| 23 | `resolution-calculator` | Resolution Calculator | `calc-suite` | Megapixels, aspect ratio and pixel density |
| 24 | `scientific-calculator` | Scientific Calculator | `calc-suite` | Trigonometry, logs, powers, factorials and history |
| 25 | `simple-interest` | Simple Interest | `calc-suite` | Interest on a principal without compounding |
| 26 | `sip-calculator` | SIP Calculator | `calc-suite` | Future value of a monthly investment plan |
| 27 | `inflation-calculator` | Inflation Calculator | `calc-suite` | Future cost and purchasing power over time |
| 28 | `savings-goal` | Savings Goal Calculator | `calc-suite` | How long until you reach a savings target |
| 29 | `rule-of-72` | Rule of 72 | `calc-suite` | Years for an investment to double |
| 30 | `unit-price` | Unit Price Comparison | `calc-suite` | Which pack is better value per gram, ml or piece |
| 31 | `vat-calculator` | VAT / GST / Sales Tax | `calc-suite` | Add or remove tax from a price |
| 32 | `average-calculator` | Average Calculator | `calc-suite` | Mean, sum and count of a list of numbers |
| 33 | `weighted-average` | Weighted Average | `calc-suite` | Average where each value has a weight |
| 34 | `prime-checker` | Prime Number Checker | `calc-suite` | Is it prime? Prime factorization and the next prime |
| 35 | `gcd-lcm` | GCD & LCM Calculator | `calc-suite` | Greatest common divisor and least common multiple |
| 36 | `factorial-calculator` | Factorial Calculator | `calc-suite` | Exact n! for large numbers |
| 37 | `exponent-calculator` | Exponent & Root Calculator | `calc-suite` | Powers and nth roots |
| 38 | `logarithm-calculator` | Logarithm Calculator | `calc-suite` | log in any base, ln and log₂ |
| 39 | `modulo-calculator` | Modulo Calculator | `calc-suite` | Modulo vs. remainder, and the integer quotient |
| 40 | `quadratic-solver` | Quadratic Equation Solver | `calc-suite` | Real and complex roots of ax² + bx + c |
| 41 | `fraction-calculator` | Fraction Calculator | `calc-suite` | Add, subtract, multiply and divide fractions |
| 42 | `split-bill` | Split Bill Calculator | `calc-suite` | Split a bill and tip between people |
| 43 | `proportion-calculator` | Proportion Calculator | `calc-suite` | Solve a : b = c : x and simplify ratios |
| 44 | `mortgage-calculator` | Mortgage Calculator | `calc-suite` | Monthly payment, total interest and amortization |
| 45 | `world-clock` | World Clock | `calc-suite` | Current time across cities and time zones |
| 46 | `wifi-qr` | Wi-Fi QR Code | `calc-suite` | Let guests join your Wi-Fi by scanning |
| 47 | `vcard-qr` | Contact QR Code (vCard) | `calc-suite` | A scannable business card |
| 48 | `qr-scanner` | QR Scanner | `calc-suite` | QR Code Scanner — Read QR codes from images, screenshots or your camera |
| 49 | `barcode-generator` | Barcode Generator | `calc-suite` | Code 128, EAN-13, UPC-A, EAN-8 and Code 39 |
| 50 | `ean-barcode` | EAN-13 Barcode | `calc-suite` | Retail product barcodes with automatic check digit |
| 51 | `upc-barcode` | UPC-A Barcode | `calc-suite` | US/Canada retail barcodes |
| 52 | `week-number` | Week Number | `calc-suite` | ISO week number, day of year and week date ranges |
| 53 | `iso-8601-formatter` | ISO 8601 Formatter | `calc-suite` | A date in ISO 8601, RFC 2822, Unix and more |
| 54 | `relative-time` | Relative Time | `calc-suite` | “3 days ago” or “in 2 hours” for any date |
| 55 | `countdown-timer` | Countdown | `calc-suite` | Live countdown to (or time since) any date |
| 56 | `duration-calculator` | Duration Calculator | `calc-suite` | Add durations like 1h 30m + 2:20:00, convert to ISO 8601 |
| 57 | `working-days` | Working Days Calculator | `calc-suite` | Business days between dates, skipping weekends and holidays |
| 58 | `add-days` | Add / Subtract Days | `calc-suite` | The date N days before or after another |
| 59 | `random-number` | Random Number Generator | `calc-suite` | Secure random numbers in any range, unique or sorted |
| 60 | `random-color` | Random Color Generator | `calc-suite` | Random colors with HEX, RGB and HSL |
| 61 | `random-name` | Random Name Generator | `calc-suite` | Made-up names and usernames for testing |
| 62 | `random-picker` | Random Picker | `calc-suite` | Pick winners or shuffle a list fairly |
| 63 | `dice-roller` | Dice Roller & Coin Flip | `calc-suite` | Roll any dice (d4–d100) or flip a coin |
| 64 | `roman-numerals` | Roman Numeral Converter | `calc-suite` | Numbers to Roman numerals and back (1–3999) |
| 65 | `number-to-words` | Number to Words | `calc-suite` | Write any number out in English words |
| 66 | `amount-in-words` | Amount in Words (Cheque Writer) | `calc-suite` | Money amounts written out for cheques and invoices |
| 67 | `stopwatch` | Stopwatch | `interactive-mount` | Precise stopwatch with lap times |
| 68 | `timer` | Countdown Timer | `interactive-mount` | Minutes-and-seconds timer with an alarm |
| 69 | `pomodoro-timer` | Pomodoro Timer | `interactive-mount` | Focus and break rounds (25/5/15) with sound |
| 70 | `bmi-calculator` | BMI Calculator | `calc-suite` | Body mass index and the healthy weight range for your height |
| 71 | `calorie-calculator` | Calorie Calculator (TDEE) | `calc-suite` | Daily calories to maintain, lose or gain weight |
| 72 | `age-calculator` | Age Calculator | `calc-suite` | Exact age in years, months and days, and the next birthday |
| 73 | `fuel-cost-calculator` | Fuel Cost Calculator | `calc-suite` | Trip fuel cost from distance, economy and price |
| 74 | `electricity-cost-calculator` | Electricity Cost Calculator | `calc-suite` | Running cost of a device per day, month and year |
| 75 | `pace-calculator` | Running Pace Calculator | `calc-suite` | Pace, speed and race-time predictions |
| 76 | `tone-generator` | Tone Generator | `calc-suite` | Sine, square, saw and triangle tones at any frequency |
| 77 | `noise-generator` | White / Pink / Brown Noise | `calc-suite` | Noise for focus, sleep or acoustic testing |
| 78 | `metronome` | Metronome | `calc-suite` | Accurate clicks with accents, 30–260 BPM |
| 79 | `salary-calculator` | Hourly ↔ Annual Salary | `calc-suite` | Convert between hourly, weekly, monthly and yearly pay |
| 80 | `roi-calculator` | ROI Calculator | `calc-suite` | Return on investment, with annualized return |
| 81 | `freelance-rate-calculator` | Freelance Rate Calculator | `calc-suite` | Hourly and day rate from your income goal, costs and tax |

### Business (`business` · 商业) — 22 tools (0 interactive, 22 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `discount` | Discount Calculator | `basic` | Compute final price and savings from percentage discounts. |
| 2 | `margin` | Margin Calculator | `basic` | Calculate profit margin, markup percentage and net profit. |
| 3 | `quote` | Quote Generator | `basic` | Draft itemized business quotes ready to print or save as PDF. |
| 4 | `invoice-generator` | Invoice Generator | `calc-suite` | Invoice Generator running locally in your browser with zero uploads. |
| 5 | `receipt-generator` | Receipt Generator | `calc-suite` | Receipt Generator running locally in your browser with zero uploads. |
| 6 | `bill-generator` | Simple Bill Generator | `calc-suite` | A quick bill for a customer |
| 7 | `expense-report` | Expense Report | `calc-suite` | Itemized expenses for reimbursement |
| 8 | `packing-slip` | Packing Slip | `calc-suite` | Shipment contents without prices |
| 9 | `profit-margin` | Profit Margin Calculator | `calc-suite` | Margin, markup and profit from cost and price |
| 10 | `markup-calculator` | Markup Calculator | `calc-suite` | Selling price from cost and markup |
| 11 | `break-even-calculator` | Break-even Calculator | `calc-suite` | Units and revenue needed to cover costs |
| 12 | `revenue-calculator` | Revenue Calculator | `calc-suite` | Revenue now and projected with monthly growth |
| 13 | `commission-calculator` | Commission Calculator | `calc-suite` | Sales commission and total earnings |
| 14 | `roas-calculator` | ROAS Calculator | `calc-suite` | Return on ad spend |
| 15 | `conversion-rate` | Conversion Rate Calculator | `calc-suite` | Conversions as a share of visitors |
| 16 | `ctr-calculator` | CTR Calculator | `calc-suite` | Click-through rate from impressions and clicks |
| 17 | `cpm-calculator` | CPM Calculator | `calc-suite` | Cost per thousand impressions |
| 18 | `cpc-calculator` | CPC Calculator | `calc-suite` | Cost per click |
| 19 | `invoice-hours` | Timesheet to Invoice | `calc-suite` | Turn hours × rate into an invoice |
| 20 | `purchase-order` | Purchase Order Generator | `calc-suite` | Purchase orders to send to suppliers |
| 21 | `proforma-invoice` | Proforma Invoice | `calc-suite` | A preliminary invoice for quotes and customs |
| 22 | `credit-note` | Credit Note | `calc-suite` | Credit notes for refunds and invoice corrections |

### Social (`social` · 社交) — 18 tools (0 interactive, 18 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `social-count` | Social Text Counter | `basic` | Check character counts against major social platform limits. |
| 2 | `hashtags` | Hashtag Organizer | `basic` | Clean, deduplicate and format hashtag lists for posts. |
| 3 | `share-link` | Share Link Generator | `basic` | Build pre-filled share URLs for X, LinkedIn, Reddit and email. |
| 4 | `social-image-maker` | Social Image Maker | `images-suite` | Social Image Maker running locally in your browser with zero uploads. |
| 5 | `caption-formatter` | Caption Formatter | `images-suite` | Caption Formatter running locally in your browser with zero uploads. |
| 6 | `social-image-resizer` | Social Image Resizer | `images-suite` | Social Image Resizer — Fit a photo to any platform size with safe areas |
| 7 | `instagram-post-image` | Instagram Post Image | `images-suite` | Instagram Post (1080×1080) — Square posts |
| 8 | `instagram-story-image` | Instagram Story Image | `images-suite` | Instagram Story (1080×1920) — Stories and Reels covers with safe areas |
| 9 | `x-post-image` | X Post Image | `images-suite` | X / Twitter Post Image (1600×900) — In-feed images that don’t get cropped |
| 10 | `x-header-image` | X Header Image | `images-suite` | X / Twitter Header (1500×500) — Profile header with avatar overlap guide |
| 11 | `linkedin-post-image` | Linkedin Post Image | `images-suite` | LinkedIn Post (1200×627) — Feed images and article covers |
| 12 | `linkedin-banner-image` | Linkedin Banner Image | `images-suite` | LinkedIn Banner (1584×396) — Profile background banner |
| 13 | `youtube-thumbnail-image` | Youtube Thumbnail Image | `images-suite` | YouTube Thumbnail (1280×720) — Bold thumbnails with big readable text |
| 14 | `youtube-banner-image` | Youtube Banner Image | `images-suite` | YouTube Banner (2560×1440) — Channel art with the TV/desktop/mobile safe area |
| 15 | `profile-picture-maker` | Profile Picture Maker | `images-suite` | Profile Picture Maker — Square or round avatars from any photo |
| 16 | `line-break-formatter` | Line Break Formatter | `images-suite` | Keep blank lines in Instagram and LinkedIn posts |
| 17 | `hashtag-formatter` | Hashtag Formatter | `images-suite` | Turn words into clean, unique #CamelCase hashtags |
| 18 | `thread-splitter` | Thread Splitter | `images-suite` | Thread Splitter — Split long text into numbered posts for X, Threads, Bluesky or Mastodon |

### Security (`security` · 安全) — 9 tools (0 interactive, 9 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `password` | Password Generator | `basic` | Create strong random passwords using Web Crypto randomness. |
| 2 | `passphrase` | Passphrase Generator | `basic` | Generate memorable multi-word passphrases locally. |
| 3 | `sha256` | File SHA-256 | `files` | Compute SHA-256 checksums locally to verify file integrity. |
| 4 | `random-hex` | Random Hex Generator | `basic` | Generate cryptographically secure random hex strings and keys. |
| 5 | `random-base64` | Random Base64 Key | `basic` | Create high-entropy Base64 or base64url API secrets locally. |
| 6 | `pin-generator` | PIN Generator | `basic` | Generate random numeric PIN codes of custom length locally. |
| 7 | `exif-viewer` | EXIF Viewer | `images-suite` | EXIF Viewer — See exactly what your photos reveal |
| 8 | `exif-remover` | EXIF Remover | `images-suite` | EXIF Remover — Remove location and camera data from photos |
| 9 | `jwt-inspect` | Token Inspector | `dev-suite` | Check a JWT’s claims and expiry before using it |

### Media (`media` · 媒体) — 37 tools (3 interactive, 34 schema-driven)

| # | Slug | Title (EN) | Engine / Suite | Summary |
| --- | --- | --- | --- | --- |
| 1 | `media-info` | Media Inspector | `media` | Read duration, dimensions, tracks and container metadata. |
| 2 | `video-frame` | Video Screenshot | `media` | Capture full-resolution still frames at any timestamp. |
| 3 | `audio-trim` | Audio Trimmer | `media` | Trim an audio clip by start and end time and save as WAV. |
| 4 | `audio-inspector` | Audio Inspector | `design-files-media-suite` | Audio Inspector running locally in your browser with zero uploads. |
| 5 | `video-frames` | Video Frame Extractor | `design-files-media-suite` | Video Frame Extractor running locally in your browser with zero uploads. |
| 6 | `video-trim` | Trim Video | `design-files-media-suite` | Cut a clip out of a video and save it (re-encoded in real time) |
| 7 | `audio-waveform` | Audio Waveform | `design-files-media-suite` | Waveform Viewer — Render a waveform image for any audio file |
| 8 | `video-inspector` | Video Inspector | `design-files-media-suite` | Video Metadata — Duration, resolution and frame preview |
| 9 | `video-thumbnails` | Video Thumbnails | `design-files-media-suite` | Video Thumbnails — A grid of evenly spaced thumbnails from a video |
| 10 | `video-to-gif` | Video to GIF | `design-files-media-suite` | Video to GIF — Turn a short clip into an animated GIF |
| 11 | `audio-spectrogram` | Audio Spectrogram | `design-files-media-suite` | Audio Spectrogram — See frequencies over time; find the dominant pitch |
| 12 | `extract-audio` | Extract Audio | `design-files-media-suite` | Extract Audio from Video — Save a video’s soundtrack as WAV (trim and fade optional) |
| 13 | `audio-volume` | Audio Volume | `design-files-media-suite` | Change Audio Volume — Make audio louder or quieter, with fades |
| 14 | `audio-fade` | Audio Fade | `design-files-media-suite` | Audio Fade In / Out — Add smooth fades to a clip |
| 15 | `video-crop` | Video Crop | `design-files-media-suite` | Crop Video — Crop to 1:1, 9:16, 4:5 or 16:9 |
| 16 | `video-compress` | Video Compress | `design-files-media-suite` | Compress Video — Smaller video by lowering resolution and bitrate |
| 17 | `video-resize` | Video Resize | `design-files-media-suite` | Resize Video — Scale a video down to any size |
| 18 | `mute-video` | Mute Video | `design-files-media-suite` | Remove Audio from Video — A silent copy of your video |
| 19 | `gif-maker-media` | GIF Maker Media | `design-files-media-suite` | Images to GIF — Turn a set of images into an animated GIF |
| 20 | `screen-recorder` | Screen Recorder | `interactive-mount` | Record your screen, a window or a tab, with mic and system audio |
| 21 | `webcam-recorder` | Webcam Recorder | `interactive-mount` | Record video from your camera and microphone |
| 22 | `voice-recorder` | Voice Recorder | `interactive-mount` | Record audio from your microphone, save as WebM/M4A or WAV |
| 23 | `audio-speed` | Audio Speed | `design-files-media-suite` | Change Audio Speed — Speed up or slow down audio (pitch follows, like a tape) |
| 24 | `audio-tempo` | Audio Tempo | `design-files-media-suite` | Change Tempo (Keep Pitch) — Faster or slower audio without the chipmunk effect |
| 25 | `audio-pitch` | Audio Pitch | `design-files-media-suite` | Pitch Shifter — Shift pitch up or down in semitones, keeping the length |
| 26 | `reverse-audio` | Reverse Audio | `design-files-media-suite` | Reverse Audio — Play a recording backwards |
| 27 | `normalize-audio` | Normalize Audio | `design-files-media-suite` | Normalize Audio — Raise the level so the loudest peak hits a target |
| 28 | `remove-silence` | Remove Silence | `design-files-media-suite` | Remove Silence — Cut long pauses and trim silent starts and ends |
| 29 | `stereo-to-mono` | Stereo to Mono | `design-files-media-suite` | Stereo ↔ Mono — Mix to mono, duplicate to stereo, swap or extract channels |
| 30 | `audio-converter` | Audio Converter | `design-files-media-suite` | Audio to WAV Converter — Convert MP3, M4A, Ogg, FLAC or video audio to WAV (16/24/32-bit, any sample rate) |
| 31 | `audio-joiner` | Audio Joiner | `design-files-media-suite` | Audio Joiner — Merge several audio files into one, with gaps or crossfades |
| 32 | `frequency-sweep` | Frequency Sweep | `design-files-media-suite` | A tone gliding from low to high, test speakers and hearing |
| 33 | `binaural-beats` | Binaural Beats | `design-files-media-suite` | Slightly different tones in each ear (headphones) |
| 34 | `dtmf-generator` | DTMF Tone Generator | `design-files-media-suite` | Telephone keypad tones for any number |
| 35 | `video-rotate` | Video Rotate | `design-files-media-suite` | Rotate / Flip Video — Turn a sideways video upright or mirror it |
| 36 | `video-speed` | Video Speed | `design-files-media-suite` | Change Video Speed — Speed up or slow down a video (audio pitch is kept) |
| 37 | `video-converter` | Video Converter | `design-files-media-suite` | Video Converter (WebM / MP4) — Re-encode a video to WebM or MP4, whatever this browser can encode |

---

## 6. Parity Update (2026-12-12): All 240 Gap Tools Added

A slug-by-slug comparison found Scribbleminds covered 319 of Jellykit's 559 tools
(241 identical slugs + 78 under renamed Scribbleminds slugs such as
`pdf-merge` → `merge-pdf`). The remaining **240 tools with no Scribbleminds
equivalent** have now been added, bringing the catalog to **612 tools**
(145 definition tools + 467 workbench tools; 600 pre-rendered pages + 12 SSR
Office tools). Every Jellykit tool function is now present: 481 by identical
slug plus 78 via the pre-existing renamed equivalents.

Implementation follows the existing architecture:

- **221 tools** as declarative workbench tools: a `makeJellyTool` spec in
  `src/tools/suite/registry.ts` (PHASE 4 block), a handler in the matching
  `*-extras.ts` suite module wired in front of the existing suite processor,
  and a procedural sample in `src/tools/suite/samples.ts`.
- **19 interactive tools** as custom definition workspaces with shared
  components in `src/components/interactive/` (media recorders, screenshot
  studio, image viewer, playgrounds, HTTP client, keyboard tester,
  timer/stopwatch/pomodoro/countdown/metronome, QR scanner, Markdown studio,
  PDF presentation).
- A self-contained QR encoder (`src/tools/suite/qr-code.ts`, byte mode,
  ECC-M, versions 1–9) powers `qr`, `qr-generator`, `wifi-qr`, and `vcard-qr`;
  two qpdf operations (`change-password`, `restrict`) were added to the
  existing qpdf worker for `pdf-change-password` and `pdf-restrict`.
- Video transforms re-record through `MediaRecorder` in real time (capped at
  120 s per run, disclosed in each tool's limitations); audio tempo changes
  playback rate (pitch follows), documented on the tool page.

Verified: `npm run build` passes, `npm run check` reports 0 errors, and
`tests/jellykit-parity.spec.ts` exercises representative new tools in every
category plus the interactive studios.
