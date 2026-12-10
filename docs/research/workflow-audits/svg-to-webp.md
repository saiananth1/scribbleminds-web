# Workflow audit — Convert SVG to WEBP (`svg-to-webp`)

- **Slug:** `svg-to-webp`
- **Category:** Image conversion pair (SVG → WEBP)
- **Scribbleminds public route:** `/image-tools/svg-to-webp/`
- **Scribbleminds `/app/` route:** `/app/svg-to-webp/`
- **Competitor:** CloudConvert — SVG to WEBP
- **Competitor URL actually used:** https://cloudconvert.com/svg-to-webp (loads HTTP 200, dedicated pair page; no redirect to `/image-converter` needed)
- **Fixture:** `tests/fixtures/image-tools/local.svg` (182 bytes; `<svg viewBox="0 0 48 24">`, no explicit width/height; left-half red `<rect>`, plus remote `<image href="https://files.invalid/asset.png">` — verified locally by reading the file)
- **Access state:** guest fetch for competitor landing content (no login, no upload session); Scribbleminds local dev server (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus tool source (`src/tools/definitions/svg-to-webp/`, `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`). Competitor workspace internals were audited from live landing content fetched 2026-12-10.

## Competitor workflow, step by step (CloudConvert SVG to WEBP)

Landing-content observations only (paraphrased, short labels). No file was uploaded; Convert/Download were not clicked.

1. **Landing / upload screen** — Heading "SVG to WEBP Converter". Pitch line: online conversion that also rasterizes vector files; SVG, PDF, and EPS named as supported; options can control resolution, quality, and file size. Format pickers show "SVG" → "WEBP". Upload block: "Select your file to convert" plus "or drop your file here" with a "Select File" button. Below, short format blurbs: SVG described as an XML-based scalable-vector format supporting animation with vector, raster, and text content using lossless data compression, editable in drawing software and text editors; WebP described as a Google format ("weppy") storing images with lossy and lossless compression based on acquired On2 technology. Links to generic SVG and WEBP converter hubs.
2. **Configure screen** — Not observed hands-on. Landing copy implies per-job options (resolution, quality, file size), but no option names, defaults, or ranges were visible in the fetched content. Treated as blocked.
3. **Processing state** — Not observed (blocked: no upload session).
4. **Result screen** — Not observed (blocked: no upload session).
5. **Download behaviour** — Not observed. Filename pattern, size prompt, ZIP-vs-single, share/print/continue actions all unverified. Whether the free download requires signup/payment was not tested — recorded as blocked, not as free.
6. **Reset / add-more / start-over** — Not observed in fetched content.
7. **Errors and limits** — No explicit size/dimension/count caps, quota, or paywall text present in the fetched landing content. Guest quotas or conversion-credit walls after Convert were not tested (blocked).

## Control inventory (competitor — from fetched landing content only; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| SVG (source picker) | format dropdown | SVG fixed on this pair page | Selects input format | Not observed |
| WEBP (target picker) | format dropdown | WEBP fixed on this pair page | Selects output format | Not observed |
| Select File | button | — | Opens file picker | Not observed |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed |
| Options (resolution / quality / file size) | implied settings | Implied by pitch copy only | Adjust output per pitch copy | Not observed — names/defaults unknown |
| Convert | button (implied by converter pattern) | — | Starts server conversion | Not observed |
| Download | button (implied) | — | Saves result | Not observed |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; behaviour below traced through `conversionDefinition('svg','webp')`, `imageProcessor({from:'svg',to:'webp'})`, `rasterizeSvg` in `process-image.ts`, and `conversion-marketing.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/svg-to-webp/`)** — Title "Convert SVG to WebP". File input: "Choose SVG" button + "or drag files here" hint; formats note "SVG (.svg) · 1 file · 16 MB per file". Accepts `.svg`, `image/svg+xml`; single-file only. Behaviour notes shown before upload: self-contained SVG rasterizes at declared pixel size or viewBox size; external resources omitted; no animation in output; WebP keeps transparency with lossless compression; limits line "up to 16 MB, 4,096 px per side and 12.5 MP". No quality/resolution/size options — conversion pairs expose no settings fields.
2. **Upload validation** — Non-SVG or malformed XML hits the `invalid` message: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Specifically rejected: non-`<svg>` root, wrong namespace, `parsererror`, `<!DOCTYPE`/`<!ENTITY` blocks, missing or non-numeric dimensions, percentage-only width/height with no usable viewBox. Oversize raster dimensions hit `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
3. **Configure screen** — None by design. Instructions are: choose file → click Convert → download. No knobs for quality, dimensions, or file size (WebP always encodes lossless method 3; see step 5).
4. **Processing state** — Standard browser-tool flow: "This tool processes files on your device." SVG is rasterized on the main thread first (`rasterizeSvg`: serialize sanitized SVG → blob URL → `<img>` decode → draw to canvas → PNG File), then the PNG is sent to the module Web Worker (`image-worker.ts`) for WebP encoding with a 35 s timeout (`timeout` message); worker-start failure shows `worker` message. Abort via reset/pagehide terminates the worker and aborts rasterization via signal.
5. **Result screen** — Success line "Your image is ready to download." Dimensions: explicit pixel `width`/`height` attributes win; percentage or missing sizes fall back to viewBox width/height (fixture `local.svg` → 48×24); anything else is rejected. Sanitization: width/height pinned via inline style + attributes, animation tags (`animate`, `animateMotion`, `animateTransform`, `set`) stripped, scripts and external requests inert in the `<img>` raster context. Encoding: lossless WebP (method 3), full alpha support, 8-bit sRGB, original display dimensions; embedded metadata stripped (`colorNote`). Output filename follows the shared pair rule `<stem>.webp` (base sanitized, `-2` dedup suffix on collisions) per `process-image.ts`.
6. **Download behaviour** — "Download image" link (blob URL + `download` attribute); when eligible, a "Share privately" dialog hosts the file behind an expiring link locked to one verified recipient email. No ZIP (single-file tool), no print action.
7. **Reset / add-more / start-over** — Single-file tool: re-choosing/dragging replaces the file; app-shell reset clears results. No multi-file add-more by design.
8. **Errors and limits** — Caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px per side, 12.5 MP (`maxDimension`/`maxPixels`). SVG-only extras: external fonts, remote images, scripts, and SMIL animation never reach the output by construction; DOCTYPE/entity payloads rejected outright. Encode failure → `encode` message; timeout → `timeout` message.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert click, result render, Download filename/bytes, and Share dialog were traced in source but never executed. A hands-on browser session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **No quality/size controls vs competitor promise** — competitor pitch explicitly offers resolution/quality/file-size options; ours is fixed lossless WebP at declared/viewBox size with no settings UI. Users wanting a smaller lossy WebP or an exact byte ceiling must leave for Compress/Resize. If scope stays one-click lossless, this is by design — but it is the largest functional gap vs the competitor.

### P1 (usability)

1. **No lossy-size path advertised in the workspace** — the marketing body mentions Compress/Resize links, but the post-result panel should surface them contextually (e.g. under Downloads: "File too big? Compress image · Resize image") since lossless WebP of a large SVG canvas can still be heavy.
2. **No pre-Convert readout of resolved raster size** — the output pixel size (declared attrs vs viewBox fallback) is the single most surprising thing about SVG conversion. Showing a decoded line ("Will rasterize at 48 × 24 px") before Convert would prevent surprise downloads, especially for percentage-sized SVGs.
3. **Fixed output filename with no rename** — always `<stem>.webp`; repeated conversions of same-named sources rely on browser dedup naming.

### P2 (polish)

1. **Sibling-pair discovery is marketing-section only** — SVG→PNG/JPG/AVIF/TIFF/GIF links live below the fold; a compact "Also convert to: PNG · JPG · AVIF" row near the Convert button would match the any-to-any expectation the competitor catalog sets.
2. **No dimension readout pre-download** — result carries `{width, height}` internally; surfacing "48 × 24 px · lossless WebP" beside the download confirms the declared-size raster claim.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose SVG" + "or drag files here" + "SVG (.svg) · 1 file · 16 MB per file" + behaviour notes. **Do now:** no change.
2. **File loaded (pre-Convert)** — keep file chip + "Convert SVG to WebP" primary button. **Do now:** add a read-only raster-size line under the chip derived from the same parse as `rasterizeSvg` (explicit attrs, else viewBox, capped at 4,096 px / 12.5 MP): "Will rasterize at {width} × {height} px." If unparseable, show the existing `invalid` message wording path instead of a size.
3. **Processing** — keep "This tool processes files on your device." + disabled controls + `aria-busy` + existing timeout/worker error messages. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" + conditional "Share privately". **Do now:** append a meta line "<W> × <H> px · lossless WebP · <bytes>" beside the download, and a helper row under Downloads: "Need it smaller? Compress image · Resize image" (plain links to the two app routes).
5. **Error states** — keep all current messages verbatim (`invalid`, `dimensions`, `encode`, `timeout`, `worker`). **Do now:** no change.
6. **Reset** — keep replace-by-rechoose + shell reset. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Raster-size line: "Will rasterize at {width} × {height} px."
- Result meta: "{width} × {height} px · lossless WebP · {size}".
- Helper row: "Need it smaller? Compress image · Resize image".
- No new marketing claims; keep the existing "lossless WebP (method 3)" wording.

### Responsive

- ≤640 px: file chip stacks above the Convert button; helper row wraps to two lines; no horizontal overflow at 360 px; touch targets ≥44 px (already true — verify only).

### Keyboard / accessibility

- Convert button keeps focus-visible ring; status/error live regions unchanged (`role="status"`, `role="alert"`).
- New raster-size/meta/helper lines are plain text (no focus stops); helper links are normal keyboard-reachable links.
- `aria-busy` during processing unchanged.

### Edge cases

- Fixture `local.svg` (viewBox 0 0 48 24, no width/height): accepted; raster-size line shows "Will rasterize at 48 × 24 px"; remote `<image href="https://files.invalid/...">` is omitted by the `<img>` raster context (no network fetch); output is a 48×24 lossless WebP (red left half, transparent right half).
- SVG with explicit pixel attrs (e.g. `width="200" height="100"`): those win over viewBox.
- SVG with percentage width/height + viewBox: viewBox dimensions used.
- SVG with `width`/`height` in `px` suffix: parsed as pixels.
- Animated SVG (`animate`/`set`/SMIL): accepted; animation tags stripped; output is a static first frame.
- SVG with `<!DOCTYPE`/`<!ENTITY`: rejected with `invalid` message; no partial result left behind.
- Oversize raster (>4,096 px/side, >12.5 MP): rejected with `dimensions` before any encode.
- Non-SVG (e.g. PNG renamed to .svg): rejected with `invalid` (parse/root check fails).
- Re-convert after result: allowed; new result replaces the old Downloads row; filename dedup (`-2`) on collision.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/local.svg`, Convert downloads a 48×24 `.webp` with the "Will rasterize at 48 × 24 px" line shown pre-Convert.
- [ ] Downloaded WebP shows red left half with transparent right half (remote image omitted, alpha kept).
- [ ] SVG with explicit `width`/`height` rasterizes at those pixel dimensions.
- [ ] Animated SVG exports a static frame with no animation.
- [ ] `<!DOCTYPE`/`<!ENTITY` SVG shows the `invalid` message; no result row appears.
- [ ] Oversize-dimension SVG shows the `dimensions` message.
- [ ] Result row shows "{width} × {height} px · lossless WebP · {size}" and the "Compress image · Resize image" helper links work.
- [ ] Share privately flow (when eligible) still opens the expiring-link dialog.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only run (choose → Convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive captures (landing, upload, configure, processing, result) could not be taken for either site. Screenshot folder `.scratch/workflow-audits/svg-to-webp/` was created and is empty.
- **Competitor download observed: no.** Convert/Download, option defaults, filename pattern, ZIP-vs-single, quotas, and any signup/paywall were not exercised — recorded as blocked, not as requirements. The generic `/image-converter` catalog was also fetched to confirm the SVG converter hub exists.
- **Our download observed: no (hands-on).** `<stem>.webp` lossless-method-3 output is verified in source (`process-image.ts` `rasterizeSvg` + filename rule) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Pair edge case (source-verified, hands-on blocked):** fixture parses as valid input — no width/height attrs so viewBox fallback gives 48×24, within 4,096 px / 12.5 MP caps; no DOCTYPE/ENTITY so it passes the rejection sniff; the remote `<image>` reference resolves to nothing in the `<img>` raster context and is omitted per the offline-security rule, leaving the red rect plus transparency. Hands-on confirmation (upload fixture, check raster-size line, open downloaded WebP at 48×24) is deferred to a browser-attached session.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control, capture Download filename/size, record any login/paywall) from a browser-attached session, save captures to `.scratch/workflow-audits/svg-to-webp/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
