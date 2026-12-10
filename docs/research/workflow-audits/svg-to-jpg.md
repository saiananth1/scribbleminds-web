# Workflow audit — Convert SVG to JPG (`svg-to-jpg`)

- **Slug:** `svg-to-jpg`
- **Category:** Image conversion pair (SVG → JPG)
- **Scribbleminds public route:** `/image-tools/svg-to-jpg/`
- **Scribbleminds app route:** `/app/svg-to-jpg/`
- **Competitor:** CloudConvert — SVG to JPG
- **Competitor URL actually used:** https://cloudconvert.com/svg-to-jpg (page loads normally, HTTP 200; interactive upload/configure/convert/download steps below were **not** performed — no desktop browser attached to this audit session, see Blockers)
- **Fixture:** `tests/fixtures/image-tools/local.svg` (182 bytes, self-contained markup with one remote `<image href="https://files.invalid/asset.png">` reference; `viewBox="0 0 48 24"`, no explicit width/height attributes)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local at `http://127.0.0.1:4321` (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Convert/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus the conversion source (`src/tools/image/image-tool.ts`, `process-image.ts`, `image-codecs.ts`, `formats.ts`, `conversion-marketing.ts`). Competitor internals were audited from the live landing page content (fetched 2026-12-10).

## Competitor workflow, step by step (CloudConvert SVG to JPG)

Landing content as published on the competitor page itself (paraphrased, short labels only). Post-upload steps were not observed hands-on.

1. **Landing / upload screen** — Hero headed as an "SVG to JPG Converter" with a format-direction switcher (SVG → JPG). A "Select File" button plus an "or drop your file here" drop zone. Pitch line: converts and rasterizes vector files online; supports SVG plus other vector inputs (PDF, EPS named); options let the user control resolution, quality, and file size. Short format blurbs describe SVG (scalable vector graphics, XML-based, supports animation, lossless data) and JPG (lossy photo compression roughly 10:1–20:1, smaller files for web publishing). Links onward to an SVG converter hub and a JPG converter hub.
2. **Configure screen** — Not observed hands-on (blocked). The landing page only states that options control resolution, quality, and file size. Exact option labels, defaults, and ranges were **not observed** — treat as blocked, not as requirements.
3. **Processing state** — Not observed (blocked).
4. **Result screen** — Not observed (blocked).
5. **Download behaviour** — Not observed hands-on (blocked). Exact filename pattern, format/size prompts, single vs ZIP packaging, and Share/Print/Continue actions are unverified.
6. **Reset / add-more / start-over** — Not observed (blocked).
7. **Errors and limits** — No explicit file-size, dimension, or free-tier caps are stated on the fetched landing content. Guest quotas, login walls, paywalls, or watermarks on download were **not observed** (blocked).

## Control inventory (competitor — from published landing content only; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Format direction (SVG to JPG) | converter switcher | SVG → JPG | Selects input/output pair | — |
| Select File | button | — | Opens file picker for the source file | Not observed hands-on |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed hands-on |
| Conversion options (resolution, quality, file size) | settings panel (stated, not seen) | Not observed | Controls output resolution/quality/size per landing copy | Blocked |
| SVG Converter / JPG Converter links | links | — | Navigate to format hub pages | — |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through the image-tool sources (not hands-on clicked — no browser attached).

1. **Landing / public page (`/image-tools/svg-to-jpg/`)** — Editorial page: "Convert SVG to JPG", how-it-works steps, transparency/encoding/limits notes, sibling-format links (SVG→PNG, SVG→WebP, Upscale, Images to PDF), five FAQs (transparency composited on white; viewBox sizing + excluded fonts/scripts/animation; quality-92 lossy trade-off; 16 MB / 4,096 px / 12.5 MP ceilings; local-only processing with metadata stripped).
2. **Upload screen (`/app/svg-to-jpg/`)** — Drop zone with "Choose SVG or drag files here" and formats note "SVG (.svg) · 1 file · 16 MB per file". File input accepts `.svg,image/svg+xml`, single-file only. "Clear selection" hidden until a file is chosen; "Upload again" replaces the file mid-session.
3. **Configure screen** — There are no option fields for this pair (`conversionDefinition('svg','jpg')` passes no fields): no quality, resolution, scale, or background-color controls. Behaviour notes only: self-contained SVG rasterized at declared pixel size (or viewBox size); external resources omitted; no animation in output; JPG lossy with transparency on white; 4,096 px / 12.5 MP ceilings; 8-bit sRGB; metadata removed.
4. **Upload validation / edge case (code-traced, one pair edge case)** — Fixture `local.svg` exercises the external-resource edge: `rasterizeSvg` rejects `<!DOCTYPE`/`<!ENTITY` blocks and non-SVG roots with the invalid-file message; reads explicit `width`/`height` pixel attributes and falls back to viewBox width/height when missing or percentage-based (fixture → 48×24 px); rejects zero/missing sizes as invalid and sizes over 4,096 px per side or 12.5 MP with the dimensions message; forces width/height attributes, strips `animate`/`animateMotion`/`animateTransform`/`set` tags, renders via `Image` + canvas in an image context (scripts blocked, remote document requests disabled — the fixture's `https://files.invalid/asset.png` reference cannot load, so the remote layer is silently absent from the raster), then hands a PNG to the encoder worker as `from: 'png'`.
5. **Processing state** — "Convert SVG to JPG" runs the local pipeline (SVG raster → worker encode, 35 s device timeout). No progress percentage in source; abort on navigation.
6. **Result screen** — "Your image is ready to download." One row per file with a "Download image" link (blob URL + `download` attribute). Filename is `<stem>.jpg` (no `-jpg` suffix; edit suffixes are for editing tools only; duplicates get `-2`, `-3`). Result dimensions equal the SVG display size (fixture → 48×24). Optional "Share privately" flow: recipient email + expiry choices (24 h / 48 h / 72 h / 7 days / 14 days / 30 days / 3 months), requires sign-in check first.
7. **Download behaviour** — Single `.jpg` file, quality-92 JPEG, alpha flattened against solid white (`#FFFFFF`), 8-bit sRGB, metadata stripped. No size prompt, no ZIP (single-file tool), no rename field, no Print action.
8. **Reset / add-more / start-over** — No add-more (single file; "Upload again" replaces). "Clear selection" empties files/results and returns focus to the chooser. Converting again after a result replaces the Downloads section.
9. **Errors and limits** — Invalid file: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize dimensions: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." Encode failure, 35 s timeout, and worker-start failure each have their own message. Hard caps: 1 file, 16 MB in, 4,096 px per side, 12.5 MP, no external resources, no animation carried over.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert click, result render, Download capture (filename, bytes, pixel check), and the Share flow were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Remote-asset SVGs fail silently on the missing layer** — the fixture's remote `<image>` is dropped with no warning, so a user converting a logo that references an external file gets a partial raster (red block only) with no explanation. If scope stays self-contained-only, the empty/missing-layer case deserves a targeted notice rather than a silent partial image.

### P1 (usability)

1. **No output-size control vs competitor's resolution option** — SVGs have no intrinsic pixels; output size is locked to declared/viewBox size (fixture → tiny 48×24 JPG). The competitor advertises resolution control. A width/scale selector (capped at 4,096 px / 12.5 MP) would cover icons and logos exported for slides and portals.
2. **No quality control vs competitor's quality option** — quality is fixed at 92 with no trade-off choice for upload portals with byte ceilings. The public page itself suggests Resize/Compress companions for oversize files, but the tool offers no in-place quality or target-size path.
3. **No pre-convert transparency/size summary** — users learn about white compositing and viewBox sizing only from notes/FAQs. A one-line pre-convert summary ("48 × 24 px · transparency becomes white · quality 92") would prevent surprise outputs.
4. **Result filename is fixed-pattern** — always `<stem>.jpg` with no rename option; repeated revisions collide with the browser's dedup naming.

### P2 (polish)

1. **No batch conversion** — single file only; whether the competitor offers batch for this pair is unverified (blocked), so do not build batch on this audit's authority.
2. **No post-result continue actions** — result offers Download + Share only; sibling paths (SVG→PNG for transparency, Upscale, Images to PDF) live on the public page but not beside the Download.
3. **Share flow is sign-in gated mid-result** — expected (private links need an account), but the inline "Checking sign-in…" state plus new-tab sign-in round-trip is heavier than Download; keep Download fully guest-local (already true).

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts except the existing Share flow.

### Screens and states

1. **Empty state (no file)** — keep hero "Choose SVG or drag files here" + "SVG (.svg) · 1 file · 16 MB per file". **Do now:** no change.
2. **File ready (pre-convert)** — **Do now:** add a read-only summary line under the file row: "{width} × {height} px · transparent areas become white · quality 92". Dimensions come from the same width/height-or-viewBox parse the processor uses; if parsing fails, show the existing invalid-file message instead of a summary.
3. **Missing-layer notice** — **Do now:** when the SVG references remote assets (`http(s)` hrefs, `xlink:href`, external `fill="url()"`, `@import`, or `<image>` with a non-data/blob URL), show a dismissible notice: "External images, fonts, and styles are left out of the JPG. Embed them in the SVG for a complete picture." Detection is a pre-raster text scan; conversion still proceeds.
4. **Processing** — keep "Convert SVG to JPG" → local encode; **Do now:** no change.
5. **Result** — keep "Your image is ready to download." + "Download image" (`<stem>.jpg`) + Share privately. **Do now:** append companion links under Downloads: "Need transparency? SVG to PNG · Need it bigger? Upscale Image" (plain links to the two app routes). No ZIP, no rename.
6. **Error states** — keep all current messages verbatim. **Do now:** no new error copy beyond the missing-layer notice above (which is a notice, not a blocking error).

### Copy (original wording — do not copy competitor text)

- Summary line: "{width} × {height} px · transparent areas become white · quality 92".
- Missing-layer notice: "External images, fonts, and styles are left out of the JPG. Embed them in the SVG for a complete picture."
- Companion line: "Need transparency? SVG to PNG · Need it bigger? Upscale Image".

### Responsive

- ≤640 px: summary line and notice wrap below the file row; Convert button stays ≥44 px; result row stacks filename above Download/Share (verify at 360 px, no horizontal overflow).

### Keyboard / accessibility

- Summary line uses `role="status"`; notice uses `role="note"` (not `alert` — conversion is not blocked) with a keyboard-reachable dismiss button; focus stays on the Convert button when the notice appears.
- Existing live regions for errors and results unchanged.

### Edge cases

- `local.svg` (viewBox-only 48×24 + remote image ref): converts to a 48×24 JPG, remote layer absent, missing-layer notice shown, white backdrop.
- SVG with explicit `width`/`height` in px: rasterizes at those pixels (capped at 4,096/12.5 MP).
- Percentage or missing sizes without a usable viewBox: invalid-file message (already true).
- `<!DOCTYPE`/`<!ENTITY` payloads: rejected with the invalid-file message (already true; no rendering attempted).
- Animated SVG (`animate`/`set`/SMIL): animation tags stripped, static first-frame-style raster (already true).
- Re-convert after result: replaces Downloads; re-upload replaces file and clears summary/notice (follow existing clear path).
- Oversize raster (>4,096 px/side or >12.5 MP): dimensions message; public page already points to Resize/Compress companions.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/local.svg`, click Convert: a 48×24 `.jpg` downloads as `local.jpg` with white backdrop and no remote layer.
- [ ] Missing-layer notice appears for the fixture with the exact copy above and a working dismiss button; conversion still succeeds.
- [ ] Pre-convert summary shows "48 × 24 px · transparent areas become white · quality 92" for the fixture.
- [ ] Explicit-size SVG rasterizes at its declared pixels; oversize SVG shows the dimensions error.
- [ ] `<!DOCTYPE`/`<!ENTITY` SVG is rejected with the invalid-file message.
- [ ] Animated SVG exports a static frame with no animation carried over.
- [ ] "Download image" works guest-local with no sign-in; Share still follows the existing sign-in + expiry flow.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only run (upload → convert → download → dismiss notice) completes with accurate live-region announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, options, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/svg-to-jpg/` was created and is empty.
- **Competitor download observed: no.** All post-upload CloudConvert steps (options panel, Convert, processing, result, Download, quotas/paywalls) are unverified — treat them as blocked, not as requirements. Only the landing page (fetched 2026-12-10) is evidenced: direction switcher, Select File + drop zone, resolution/quality/file-size options claim, format blurbs.
- **Our download observed: no (hands-on).** Convert → `local.jpg` (48×24, quality-92, white composite) is verified in source (`process-image.ts` raster + `image-codecs.ts` JPEG path, `process-image.ts` filename rule) and both routes serve HTTP 200, but no file was uploaded, converted, or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/local.svg` (182 bytes; viewBox 48×24 fallback confirmed; one remote `https://files.invalid/asset.png` ref confirmed; no DOCTYPE/ENTITY; no animation tags) — doubles as the required pair edge case (external-resource SVG).
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk all controls, capture Convert/Download with filename + bytes + pixel dimensions) from a browser-attached session, save captures to `.scratch/workflow-audits/svg-to-jpg/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
