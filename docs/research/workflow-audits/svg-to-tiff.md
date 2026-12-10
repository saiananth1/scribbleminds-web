# Workflow audit — Convert SVG to TIFF (`svg-to-tiff`)

- **Slug:** `svg-to-tiff`
- **Category:** Image conversion pair (SVG → TIFF)
- **Scribbleminds public route:** `/image-tools/svg-to-tiff/`
- **Scribbleminds app route:** `/app/svg-to-tiff/`
- **Competitor:** CloudConvert — SVG to TIFF
- **Competitor URL actually used:** https://cloudconvert.com/svg-to-tiff (page loads normally, HTTP 200; interactive upload/convert/download steps below are landing-content only, not a live upload session — see Blockers). Fallback checked: https://cloudconvert.com/image-converter (loads normally; lists SVG and TIFF converter families).
- **Fixture:** `tests/fixtures/image-tools/local.svg` (182 bytes: `<svg viewBox="0 0 48 24">` with a red `<rect>` plus an external `<image href="https://files.invalid/asset.png">` — exercises the external-resource edge case; satisfies the self-contained-plus-remote-ref requirement, so no generated input was needed)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser is attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus the workspace source (`src/components/BrowserWorkflow.astro`, `src/tools/browser-workflow.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/process-image.ts`, `src/tools/image/image-worker.ts`, `src/tools/image/image-codecs.ts`, `src/tools/definitions/svg-to-tiff/*`). Competitor internals were audited from the live landing-page content (fetched 2026-12-10).

## Competitor workflow, step by step (CloudConvert SVG to TIFF)

Landing content as published on the competitor page itself (paraphrased, short labels only; nothing below is a hands-on upload observation):

1. **Landing / upload screen** — Hero headed "SVG to TIFF Converter" with a short pitch: converts and rasterizes vector files online, with options to control resolution, quality and file size. A format switcher shows SVG → TIFF. Primary action is "Select File" plus an "or drop your file here" drop zone. Below are two format blurbs: one describing SVG as a scalable XML vector format (supports animation, vector/raster/text content, lossless data, editable in drawing or text tools) and one describing TIFF as a container for graphic files supporting vector and bitmap content, lossy and lossless modes with layers, originally Aldus / later Adobe, carrying an image header so high-color images store easily. Links to the generic SVG converter and TIFF converter pages.
2. **Configure screen** — Not hands-on observed (blocked: no interactive session). The landing tagline promises options for resolution, quality and file size, but the exact option widgets for this pair (e.g. density/DPI, width/height, compression selector, wrench panel) were not visible in the fetched static content and are therefore unverified. The generic catalog page (`/image-converter`) confirms SVG and TIFF belong to its supported any-to-any image family.
3. **Processing state** — Not observed (blocked). No transient status text was captured in the fetched content.
4. **Result screen** — Not observed (blocked). No result list, preview, or continue actions verified.
5. **Download behaviour** — Download was not executed (blocked: no upload, no guest conversion run). Exact download filename pattern, extension (`.tif` vs `.tiff`), single vs ZIP packaging, and any size prompts are unverified. No claim is made here about free-vs-paywalled download.
6. **Reset / add-more / start-over** — No explicit reset, add-more-files, or start-over labels observed in the fetched content.
7. **Errors and limits** — No explicit per-pair file-size, dimension, or page caps stated on the fetched landing content. Page chrome shows Sign in / Sign up, Tools, API, and Pricing links, so a guest quota or login gate may exist past upload, but this was not probed and is recorded as unknown rather than asserted.

## Control inventory (competitor — from published landing content; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| SVG → TIFF format switcher | format selector | Source SVG, target TIFF | Changes conversion direction (links to sibling converters) | — |
| Select File | button | — | Opens file picker for the SVG source | Not probed hands-on |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not probed hands-on |
| SVG blurb + SVG Converter link | informational link | — | Navigates to generic SVG converter hub | — |
| TIFF blurb + TIFF Converter link | informational link | — | Navigates to generic TIFF converter hub | — |
| Convert options (advertised, not seen) | unknown | Advertised as resolution / quality / file size | Unverified — do not treat as requirement | Blocked |
| Download (post-conversion) | button (assumed) | — | Unverified — never reached | Blocked |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through `BrowserWorkflow.astro` + `browser-workflow.ts` + `image-tool.ts` + `process-image.ts` + `image-worker.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/svg-to-tiff/`)** — Drop zone with "Choose SVG" button and "or drag files here" hint; formats note "SVG (.svg) · 1 file · 16 MB per file". File input accepts `.svg,image/svg+xml`, single-file only. "Clear selection" hidden until a file is chosen. Public page (`/image-tools/svg-to-tiff/`) shows the same workspace plus marketing sections (how-it-works, transparency/color, encoding, privacy, companions, FAQs, related tools).
2. **Upload validation** — Single SVG only. Wrong-type / empty / over-16 MB selections show inline group errors via `browser-workflow.ts` (`wrongType`, `empty`, `fileTooLarge`); submit with no file shows the min-files message. No option fields exist for this pair, so there is no settings validation.
3. **Configure / workspace screen** — Generic (non-`pdf-converter`) workspace: preview stage (`data-generic-preview`) + file meta (`data-generic-meta`, e.g. `name (size)`), "Upload again" secondary button, panel headed "Convert SVG to TIFF" with the primary "Convert SVG to TIFF" submit button, `role="status"` status line, error summary (`role="alert"` + links), results section, and a workflow panel with the local-processing note plus limitations list. Limitations shown (from `image-tool.ts` + `conversion-marketing.ts`): self-contained SVG rasterizes at declared pixel or viewBox size with no external fetches; animation stripped to a static frame; output is a single losslessly Zip-compressed 8-bit sRGB TIFF page preserving alpha; caps of 4,096 px per side and 12.5 megapixels; 8-bit sRGB export with metadata stripped. No width/height/DPI/compression controls — conversion runs with fixed encoding.
4. **Edge case (one pair, code-traced, not live-run): external remote reference** — Fixture `local.svg` is `viewBox="0 0 48 24"` with no `width`/`height`, plus `<image href="https://files.invalid/asset.png">`. Per `rasterizeSvg` in `process-image.ts`: dimensions resolve from the viewBox to 48×24 px (percentage/missing sizes fall back to viewBox, capped at 4,096 px / 12.5 MP); `DOCTYPE`/`ENTITY` payloads are rejected as invalid; `animate*`/`set` nodes are stripped; the SVG is serialized into a blob URL and drawn via `Image` + canvas, a context in which scripts and external document requests are disabled — so the remote `files.invalid` image is omitted and only the local red rect rasterizes (right half renders empty/transparent rather than failing). A fully empty result or undersized viewBox would surface the generic invalid/dimension messages. Hands-on pixel confirmation is still required in a browser-attached session.
5. **Processing state** — Submit sets status to the localized "processing" text, disables controls (`aria-disabled` on run), dispatches `image-processing` to the preview, runs `rasterizeSvg` on the main thread then posts the PNG to the ImageMagick worker (`from: png → to: tiff`), with a 35 s timeout mapping to the timeout message. Abort via pagehide only.
6. **Result screen** — "Your image is ready to download." Downloads list shows one row: `<stem>.tiff · <size> · <W>×<H dimensions>` with a "Download image" link (blob URL + `download` attribute). Extension is the literal task target `tiff` (worker replies `extension: task.to`), so the filename is always `<sanitized-stem>.tiff` (deduped with `-2`, `-3` suffixes if needed). When the blob MIME is previewable (`png`/`jpeg`/`webp` only) an inline `<img>` is appended — TIFF blobs are not in that list, so no inline result thumbnail is rendered for this pair. A "Share" button appears only when `canShareResult` passes, opening the private one-to-one share dialog (recipient email + expiry → expiring link locked to one verified email).
7. **Reset / add-more / start-over** — No multi-file add-more (single-file schema). "Clear selection" empties files/results and focuses "Choose SVG". Header/app-shell reset aborts any job and clears results. "Upload again" reopens the picker to replace the file. Any new selection or option input clears prior results.
8. **Errors and limits** — Inline `role="alert"` errors for wrong-type/empty/oversize/no-file plus processor messages: invalid ("This file could not be read…"), dimensions, encode ("The requested image could not be encoded…"), timeout, worker-startup. Hard caps: 1 file, 16 MB in, 4,096 px per side, 12.5 MP, viewBox/width-height required (missing or percentage-only sizes without a usable viewBox → invalid), `DOCTYPE`/`ENTITY` rejected, external stylesheets/fonts/remote images omitted by design, animation stripped to first static frame. On-device only; TIFF result keeps full 8-bit alpha; EXIF/GPS/ICC metadata stripped.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload of `local.svg`, raster preview, "Convert SVG to TIFF", result row, Download, and Share were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **TIFF result has no inline visual confirmation** — `renderResults` only appends `<img>` previews for PNG/JPEG/WebP blob types, so a TIFF conversion ends with a filename + size + dimensions and no thumbnail. Users converting an SVG with an omitted remote asset (like the fixture) cannot see at a glance that the right half came out empty. This is the largest usability gap vs a competitor result preview.
3. **Remote-asset omission is silent** — external stylesheets, web fonts, linked images, and `DOCTYPE`/`ENTITY` blocks are dropped or rejected by design for offline safety, but the workspace shows no warning naming what was omitted. An SVG that looks complete in a desktop editor can rasterize visibly incomplete with only the generic success message.

### P1 (usability)

1. **No dimension readout before conversion** — the resolved raster size (e.g. 48×24 from the fixture's viewBox) is only knowable after conversion via the result dimensions line. A pre-convert line such as "Will rasterize at 48 × 24 px (from viewBox)" would prevent surprise tiny/huge TIFFs.
2. **No output-size signal for TIFF** — TIFF output is Zip-compressed but still far larger than PNG/WebP for the same pixels; the limitations list does not warn that photographic or large SVGs produce multi-MB TIFFs, nor suggest Compress/Resize follow-ups in-workspace (they exist only in marketing copy).
3. **Fixed-pattern filename with no rename** — always `<stem>.tiff` with no rename control; repeated conversions of the same SVG collide and rely on browser dedup naming.
4. **Result dimensions use raw numbers only** — the `W×H` detail has no unit or source note (e.g. "48 × 24 px, from viewBox"), which matters for SVG where size is derived, not stored.

### P2 (polish)

1. **No raster-size or DPI choice** — competitor advertises resolution/quality options; ours intentionally rasterizes at declared size only. An explicit "SVG renders at declared size; use Upscale/Resize for other sizes" hint in-workspace (not just marketing) would close the expectation gap without adding controls.
2. **Share dialog is generic** — the TIFF share flow reuses the global private-link dialog with no format note; acceptable, no change needed unless users report confusion.
3. **Related-links depth** — public page already cross-links SVG→PNG/WebP siblings, Upscale, Resize, and Images-to-PDF; no further links needed for this pair.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose SVG" + "or drag files here" + "SVG (.svg) · 1 file · 16 MB per file". **Do now:** no change.
2. **File selected (pre-convert)** — keep file row + "Clear selection". **Do now:** add a read-only dimension note under the file row: "Will rasterize at {W} × {H} px (from {width attributes | viewBox})." Parse with the same `length()`/viewBox logic as `rasterizeSvg`; if unresolvable, show the existing invalid message immediately instead of waiting for Convert. Do not add width/height inputs.
3. **Workspace (file loaded)** — keep generic workspace: preview stage + meta, "Upload again", "Convert SVG to TIFF", status, error summary, results, limitations list. **Do now:** no layout change except the dimension note in (2) and the warnings in (4)/(5).
4. **External-asset warning** — **Do now:** after selection, scan the SVG text for `https?://`, `data:`-free external `href`/`xlink:href`, `@import`, `url(`, `<foreignObject`, `DOCTYPE`, `ENTITY`, web-font references; if found, show a non-blocking notice: "Some linked content is omitted for privacy. Only shapes and embedded graphics rasterize; linked images, fonts, and styles are skipped." Keep conversion allowed. If `DOCTYPE`/`ENTITY` is present, keep the hard invalid error (no conversion).
5. **Processing** — keep "processing" status, disabled controls + `aria-disabled`, then "Your image is ready to download." **Do now:** no change.
6. **Result** — keep "Download image" link for `<stem>.tiff` plus conditional Share. **Do now:**
   - Append the source note to the dimensions detail: "{W} × {H} px · from viewBox" or "· from width/height" as applicable.
   - When the conversion dropped external content per (4), append a result-level reminder with the same omitted-content wording.
   - Render an inline PNG thumbnail preview of the raster (reuse the intermediate canvas bitmap already produced in `rasterizeSvg`, or re-decode the TIFF to a preview URL) with alt text "Preview of converted TIFF image", since raw TIFF blobs cannot display via `<img>`.
7. **Error states** — keep all current messages verbatim. **Do now:** no new error strings except the pre-convert dimension note and the non-blocking omitted-content notice above.

### Copy (original wording — do not copy competitor text)

- Pre-convert dimension note: "Will rasterize at {W} × {H} px (from viewBox)." / "Will rasterize at {W} × {H} px (from width and height)."
- Omitted-content notice (selection + result): "Some linked content is omitted for privacy. Only shapes and embedded graphics rasterize; linked images, fonts, and styles are skipped."
- Result dimensions suffix: "· from viewBox" / "· from width/height".
- Preview alt: "Preview of converted TIFF image".

### Responsive

- ≤640 px: dimension note wraps below the file row; preview stage stacks above the panel (already the grid behaviour); Download/Share buttons remain ≥44 px targets with full-width rows; no horizontal overflow at 360 px.

### Keyboard / accessibility

- Dimension note and omitted-content notice use `role="status"` (non-error) so screen readers announce them without stealing focus; keep `role="alert"` exclusively for blocking errors.
- Focus order unchanged: Choose SVG → Clear selection → Upload again → Convert SVG to TIFF → Download image → Share. New notices are not focusable.
- Result thumbnail (when added) is decorative-plus: `alt` as above, not a link, and does not change the Download link's accessible name ("Download image \<filename\>").

### Edge cases

- `local.svg` (48×24 viewBox + remote image): converts successfully; output `<stem>.tiff` at 48×24 px; omitted-content notice shown; thumbnail shows red block on the left and empty/transparent right half.
- SVG with only percentage width/height and no viewBox: pre-convert invalid message (matches current `rasterizeSvg` rejection).
- SVG containing `DOCTYPE`/`ENTITY`: hard invalid error, no result, no partial preview.
- SVG with `animate*`/`set`: converts to a static frame silently (existing behaviour; no new notice required).
- SVG larger than 4,096 px per side or 12.5 MP: dimensions error before rasterization.
- Re-convert after "Upload again": replaces file, clears results and notices, resets status.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/local.svg`, see "Will rasterize at 48 × 24 px (from viewBox)." plus the omitted-content notice before converting.
- [ ] "Convert SVG to TIFF" downloads a single `<stem>.tiff` (Zip-compressed, 8-bit sRGB, single page) at 48×24 px with an inline thumbnail preview and "· from viewBox" dimensions detail.
- [ ] Result re-shows the omitted-content reminder for the fixture; a fully self-contained SVG shows no such notice.
- [ ] DOCTYPE/ENTITY SVG shows the existing invalid error with no result row.
- [ ] Percentage-size SVG without viewBox shows the invalid message at selection time.
- [ ] Oversize SVG (>4,096 px side or >12.5 MP) shows the dimensions error.
- [ ] "Clear selection" and "Upload again" clear results, notices, and status; focus returns sanely.
- [ ] 360 px viewport: no horizontal overflow; all buttons ≥44 px targets.
- [ ] Keyboard-only run (choose → convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, configure, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/svg-to-tiff/` was created and is empty.
- **Competitor download observed: no.** CloudConvert landing (`/svg-to-tiff`, HTTP 200) and catalog (`/image-converter`, HTTP 200) content was fetched and paraphrased above; upload, options, processing, and Download steps were never reached. Guest quotas, login walls, pricing enforcement, exact TIFF options, and download filename behaviour are unverified — treat them as blocked, not as requirements.
- **Our download observed: no (hands-on).** "Convert SVG to TIFF" → `<stem>.tiff` output is verified in source (`process-image.ts` filename/extension logic, `image-worker.ts` `extension: task.to`, `image-codecs.ts` Zip compression for TIFF, `browser-workflow.ts` result rendering) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/local.svg` (182 bytes, 48×24 viewBox + remote `https://files.invalid/asset.png` reference) — covers the required one-pair edge case by code trace; live pixel confirmation is pending a browser-attached session.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, toggle every reachable control, Convert, capture Download with filename + size) from a browser-attached session, save captures to `.scratch/workflow-audits/svg-to-tiff/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
