# Workflow audit — psd-to-tiff (Convert PSD to TIFF)

- Slug: `psd-to-tiff`
- Category: image (conversion pair, PSD → TIFF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/psd-to-tiff/
- Scribbleminds app route: http://127.0.0.1:4321/app/psd-to-tiff/
- Competitor: CloudConvert — https://cloudconvert.com/psd-to-tiff (page exists; real web converter, not a 404 and not redirected to the generic catalog)
- Fixture: `tests/fixtures/image-tools/layers.psd` (908 bytes; Adobe Photoshop Image, 48 × 24, 8-bit RGB mode 3 with 4 channels; copied to `.scratch/workflow-audits/psd-to-tiff/layers.psd`)
- Access state: guest (no login on either side; Scribbleminds needs no account for convert/download)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via static page fetch + HTML source (interactive browser unavailable in this session, so upload/process/download clicks were not performed — see Evidence and blockers). All competitor copy below is paraphrased.

### 1. Landing / upload screen
- Heading states the tool converts PSD files to TIFF; sub-copy says files convert online, with support for common image formats and options controlling resolution, quality, and file size.
- Format cards describe PSD (Photoshop bitmap that can hold layers, vector/raster/text content, Gray/CMYK/RGB coding) and TIFF (tagged container supporting vector and bitmap content, lossy and lossless compression paths, header-based image info suited to high-color files). Each links to its family converter (`/psd-converter`, `/tiff-converter`).
- Format switcher shows `PSD → to → TIFF` cards; each card is a button that opens a format picker (confirmed in HTML: "Input format: PSD. Click to change.", "Output format: TIFF. Click to change."). A middle swap/operation control exists but renders disabled on this pair.
- Primary controls: a dropzone ("Select your file to convert / or drop your file here"), a "Select File" button, a file-source dropdown (chevron next to Select File), and a hidden multi-file `<input type="file" multiple>`.
- Fallback catalog https://cloudconvert.com/image-converter lists every supported input family and links to this dedicated page; no redirect was needed (direct `/psd-to-tiff` URL returned 200).

### 2. Configure screen
- Not visible pre-upload in fetched markup. Intro copy promises options for resolution, quality, and file size, but no option names, defaults, or ranges could be verified without uploading a file.
- Expected post-upload step (UNVERIFIED): file row appears with a Convert action and per-format settings; option inventory, validation messages, and multi-file handling could not be observed.

### 3. Processing state
- Not observed (no upload performed). Expected pattern is an upload progress → conversion progress → result transition; duration, cancellability, and error surfacing are unverified.

### 4. Result screen (unverified — not reachable without an interactive browser)
- Expected per the generic flow: converted file row(s) with download action(s), plus add-more/start-over navigation. Button labels, preview presence, ZIP-vs-single behaviour, and continue-to-another-tool actions could not be verified.

### Download behaviour
- NOT observed (no interactive browser; no upload performed, no file downloaded).
- Filename pattern, file size, single-vs-ZIP behaviour, and any free-tier prompts/paywalls are all unverified. Static landing copy advertises a free and fast service, but the actual download click was never executed — do not treat the download as confirmed free.

### Reset / add-more / start-over behaviour
- Not verified (same blocker). The hidden file input carries `multiple`, but whether this pair accepts batches or resets cleanly after a result is unknown.

## Error and limit behaviour (competitor)
- Not verified. No explicit size, pixel-dimension, page, or color-mode limits were captured from the fetched landing text for this pair. PSD family notes mention Gray/CMYK/RGB support, but how this pair handles CMYK/grayscale PSDs, missing composite previews, oversize files, or corrupt inputs could not be observed.

## Control inventory (competitor — from fetched markup, not clicks)
| Control | Type | Default / options | Behaviour when used (observed or unverified) |
|---|---|---|---|
| Input format card (PSD) | format-picker button | PSD selected | UNVERIFIED: expected to open input-format list |
| Output format card (TIFF) | format-picker button | TIFF selected | UNVERIFIED: expected to open output-format list |
| Swap/operation control | disabled button ("Operation: convert") | convert only | Disabled on this pair; no action |
| Dropzone text + cloud-upload icon | drop target / affordance | — | UNVERIFIED: expected to accept dropped files |
| Select File | primary button | — | UNVERIFIED: expected to open file dialog |
| File-source chevron | dropdown trigger | — | UNVERIFIED: expected to offer alternate sources (e.g. URL/cloud) |
| Hidden file input | file input (`multiple`) | — | UNVERIFIED: receives chosen files |
| PSD Converter / TIFF Converter links | links | — | Navigate to family converter pages |
| Image-converter catalog tiles (3FR…XPS) | links | — | Navigate to sibling converters |

## Our current workflow (Scribbleminds)

Reconstructed from live page-text fetch of both routes plus source read (`src/tools/definitions/psd-to-tiff/definition.ts`, `processor.ts`, `src/tools/image/image-tool.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`). Interactive clicks/screenshots were impossible (no browser attached); control behaviour below is code- and page-text-derived and marked as such.

### 1. Landing / upload (public route)
- Dropzone with "Choose PSD" button plus "or drag files here" text; accepts `.psd` only (MIME `image/vnd.adobe.photoshop`), exactly 1 file, max 16 MB per file.
- Limits line visible on page: "PSD (.psd) · 1 file · 16 MB per file".
- Marketing body states: 100% browser-local conversion; extracts the saved 8-bit RGB composite while preserving full 8-bit alpha transparency at original display dimensions; supports `.psd` up to 16 MB, 4,096 px per side, 12.5 MP across desktop and mobile.
- How-to (4 steps): choose/drag PSD → review format note (composite preview extracted, no Photoshop needed) → click Convert → save `.tiff` via download button or Share privately.
- 6 FAQs (transparency intact in TIFF; layers not editable; Zip/8-bit sRGB encoding; file/pixel/frame limits; local processing + metadata stripped; free on all platforms), 6 feature blocks, guides, and related tools (PSD→PNG/JPG/WebP, Crop, Images to PDF).

### 2. Configure / workspace (app route)
- Same single-file input; action button "Convert PSD to TIFF" (per instructions copy); processing note "This tool processes files on your device."
- No user-facing settings: fixed pipeline — decode saved composite → normalize to 8-bit sRGB (ICC → sRGB, strip metadata, depth 8) → Zip-compressed single-page TIFF. No quality slider, DPI, compression-mode, or page selector exists by design.
- Code path: `imageProcessor({from:'psd', to:'tiff'})` → WASM worker (`MagickFormat.Psd` read, `frameCount: 1`, `validateFrames` + dimension caps, `autoOrient`, sRGB transform, `strip`, `depth=8`) → `prepareOutput` sets Zip compression for TIFF → `verifyOutput` re-identifies as TIFF. Cancellation honoured via AbortSignal; 35 s worker timeout maps to the timeout message.

### 3. Processing
- Code-derived: local WASM decode/encode in a Web Worker; status/progress surfaced by the generic browser workflow (`browser-workflow.ts`); abort disposes the worker.

### 4. Result
- Code/page-text-derived: success text "Your image is ready to download." with "Download image" button; output filename = input basename with `.tiff` extension (sanitized, duplicate-safe); result row shows dimensions (width × height); "Share privately" available (recipient-email-locked expiring link; sign-in-gated).
- Expected output for fixture: `layers.tiff`, 48 × 24, single-page Zip-compressed 8-bit sRGB TIFF with alpha preserved.

### Errors / limits (ours — code-verified messages)
- Unreadable/unsupported file (wrong magic, non-8-bit/non-RGB, missing composite, corrupt) → "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (`invalid`).
- `identify()` gate for PSD: magic `8BPS`, version 1, depth 8, color mode 3 (RGB). Grayscale/CMYK/LAB or >8-bit PSDs are rejected with `invalid`.
- Over 4,096 px per side or 12.5 MP → "This image exceeds the dimension or frame limits…" (`dimensions`).
- Encode failure → "The requested image could not be encoded…"; worker start failure and 35 s timeout have their own messages.

## Edge case tested (ours — one pair, code/headless-verified, no browser clicks)
- Fixture `layers.psd`: 908 bytes, `8BPS` v1, 4 channels, height 24, width 48, depth 8, mode 3 (RGB). `identify()` passes (depth 8 + mode RGB), well under the 16 MB / 4,096 px / 12.5 MP ceilings.
- Composite/layers: filename implies layered artwork, but the engine reads only the saved composite (`frameCount: 1`) — layers, smart objects, masks, and live effects are discarded by design. PSDs saved without Maximize Compatibility (no composite) fail with `invalid`.
- RAW-look: not applicable (PSD is not a demosaiced camera RAW; no camera-WB path like DNG/CR2). Color handling is ICC → 8-bit sRGB normalization, so extreme HDR/wide-gamut source colors map into sRGB.
- Dimensions: expected output preserves 48 × 24 exactly (no resize step in this tool). TIFF side keeps full 8-bit alpha in a single losslessly Zip-compressed page.

## Gap analysis

### P0 (missing / broken)
1. P0-1 — No upload/convert/download click-through was possible in this session (no interactive browser), so our live workflow is code- and page-text-verified only. Before building on this audit, replay the fixture through the real UI and confirm the success message, downloaded filename (`layers.tiff`), and 48 × 24 dimensions.
2. P0-2 — Competitor upload → options → processing → result → download flow entirely unverified (same blocker). Do not treat any claimed CloudConvert result-screen behaviour, option set, filename pattern, or free-download claim as a requirement.

### P1 (usability)
1. P1-1 — PSDs without a saved composite (Maximize Compatibility off), CMYK/grayscale, or 16/32-bit PSDs fail with the generic `invalid` message. Users get no specific guidance (e.g. "re-save as 8-bit RGB with Maximize Compatibility enabled"). Consider a PSD-specific hint if support tickets show confusion — parity risk only, competitor handling unknown.
2. P1-2 — No pre-convert feedback: users learn about oversize dimensions or unsupported color modes only after pressing Convert. A lightweight header check (magic/depth/mode/dimensions) with an inline note could pre-warn, consistent with the existing limits line.
3. P1-3 — Zero conversion settings on either confirmed side (competitor options unverified; ours fixed by design). Users wanting uncompressed TIFF, DPI tags, or multipage output have no path — acceptable for the stated archival/print use case, but document the Zip-only choice near download.

### P2 (polish)
1. P2-1 — No preview/zoom before download; users convert blind. A thumbnail with width × height after decode (the result row already reports dimensions) would help, matching sibling image-pair tools.
2. P2-2 — TIFF output filename uses `.tiff` (per `outputProfiles.tiff.extension`); some desktop tools prefer `.tif`. Both are valid TIFF; keep `.tiff` but ensure the `accepts` list (`.tif`, `.tiff`) is visible wherever re-upload is suggested.
3. P2-3 — Competitor family pages cross-link many output options (AVIF/BMP/EPS/GIF/ICO/JPG/PDF/PNG/TIFF/WebP…); ours correctly links only verified siblings (PNG/JPG/WebP + Crop/Images-to-PDF). Keep the verified-only set; do not add unverified targets.

## Intern implementation spec

Build/keep three states with original wording (do not copy competitor text):

1. **Upload screen** — dropzone + "Choose PSD" button; accept `.psd` (`image/vnd.adobe.photoshop`), 1 file, 16 MB max. Show limits line verbatim: "PSD (.psd) · 1 file · 16 MB per file". Invalid file (wrong extension, empty, oversize, non-PSD magic, CMYK/gray/>8-bit/no-composite) → inline error "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Keep Clear/Upload-again controls.
2. **Ready/convert screen** — file chip (name + size) + primary button "Convert PSD to TIFF". No settings (fixed: saved-composite read, 8-bit sRGB normalize, metadata stripped, Zip-compressed single-page TIFF). Show note "This tool processes files on your device."
3. **Result screen** — success text "Your image is ready to download.", "Download image" button (filename `<input-basename>.tiff`, sanitized, duplicate-safe), dimensions chip (e.g. 48 × 24), plus secondary "Share privately" (sign-in-gated, recipient email + expiry + copy link). Keep "Convert another" / "Upload again" reset.
- **Responsive**: dropzone full-width on ≤640 px; buttons ≥44 px targets; result actions stack vertically on mobile.
- **Keyboard/a11y**: dropzone focusable and Enter/Space-triggered; file input has accessible label; errors announced via `role="alert"`; focus moves to success heading on completion; all buttons real `<button>`s with visible focus rings.
- **Edge cases**: empty/oversize/non-PSD → invalid message; CMYK/grayscale/16-bit/no-composite PSD → invalid message (consider future PSD-specific hint); >4,096 px per side or >12.5 MP → dimensions message; worker/timeout/encode failures → their mapped messages; download filename sanitized (`/ \ control-chars` → `_`, fallback `image.tiff`); TIFF verify-identifies as `tiff` or the encode error fires.

## Acceptance checklist
- [ ] Fixture `layers.psd` uploads, converts, and downloads a single-page Zip-compressed 8-bit sRGB TIFF named `layers.tiff` at 48 × 24 with alpha preserved.
- [ ] Each error message triggers for its case (wrong extension, empty, oversize, CMYK/gray/16-bit PSD, no-composite PSD, over-dimension image) and is announced to screen readers.
- [ ] Conversion runs with network disabled (fully local); only Share causes a network request; output metadata (GPS/ICC/serials) is stripped.
- [ ] Keyboard-only flow (choose → convert → download) works with visible focus throughout.
- [ ] Mobile 360 px layout: no horizontal scroll, stacked result actions.
- [ ] No competitor copy, artwork, or assets used anywhere in UI or code.

## Evidence and blockers
- Fixture: `tests/fixtures/image-tools/layers.psd` (verified: 908 bytes, `8BPS` v1, 4 ch, 24 rows, 48 cols, depth 8, mode 3/RGB → passes `identify()`; copied to `.scratch/workflow-audits/psd-to-tiff/layers.psd`).
- Headless check: node header parse only (magic/version/channels/dims/depth/mode); no output TIFF rendered (WASM engine requires a browser worker; no browser attached).
- Competitor: landing + catalog pages fetched (200, no redirect); post-upload options/processing/result/download unobserved — no upload, no Convert click, no download.
- Our side: public + app routes fetched (200); workflow behaviour code-derived (`image-tool.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`, `browser-workflow.ts`); no live convert/download performed.
- Screenshots: **0 taken — BLOCKED**: no interactive browser attached to this session (`tabs.list` returned `connected:false`), so landing/upload/options/processing/result screenshots and download observation on both sites were impossible.
- Competitor download observed: **NO** (blocked, same reason).

## Screenshots
(none — blocked, see above)

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
