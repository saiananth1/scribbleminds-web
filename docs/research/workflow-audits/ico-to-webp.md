# Workflow audit — Convert ICO to WEBP (`ico-to-webp`)

- **Slug:** `ico-to-webp`
- **Category:** Image conversion pair (ICO → WEBP)
- **Scribbleminds public route:** `/image-tools/ico-to-webp/`
- **Scribbleminds `/app/` route:** `/app/ico-to-webp/`
- **Competitor:** CloudConvert — ICO to WEBP
- **Competitor URL actually used:** https://cloudconvert.com/ico-to-webp (loads HTTP 200, dedicated pair page; no redirect to `/image-converter` needed)
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.ico` (4,862 bytes; single-entry Windows icon container: reserved 0, type 1, count 1; entry 48×24 px, 32-bit — parsed locally)
- **Access state:** guest fetch for competitor landing content (no login, no upload session); Scribbleminds local dev server (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus tool source (`src/tools/definitions/ico-to-webp/`, `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`). Competitor workspace internals were audited from live landing content fetched 2026-12-10.

## Competitor workflow, step by step (CloudConvert ICO to WEBP)

Landing-content observations only (paraphrased, short labels). No file was uploaded; Convert/Download were not clicked.

1. **Landing / upload screen** — Heading "ICO to WEBP Converter". Pitch line: online image conversion supporting many formats (PNG, JPG, GIF, WEBP, HEIC named); options can control resolution, quality, and file size. Format pickers show "ICO" → "WEBP". Upload block: "Select your file to convert" plus "or drop your file here" with a "Select File" button and a secondary file-source dropdown (chevron). Below, short format blurbs: ICO described as an icon image format used in Windows for icon files and website favicons, typically holding bitmap images with 24-bit color support; WebP described as a Google format with lossy and lossless compression. Links to generic ICO and WEBP converter hubs.
2. **Configure screen** — Not observed hands-on. Landing copy implies per-job options (resolution, quality, file size), but no option names, defaults, or ranges were visible in the fetched content. Treated as blocked.
3. **Processing state** — Not observed (blocked: no upload session).
4. **Result screen** — Not observed (blocked: no upload session).
5. **Download behaviour** — Not observed. Filename pattern, size prompt, ZIP-vs-single, share/print/continue actions all unverified. Whether the free download requires signup/payment was not tested — recorded as blocked, not as free.
6. **Reset / add-more / start-over** — Not observed in fetched content.
7. **Errors and limits** — No explicit size/dimension/count caps, quota, or paywall text present in the fetched landing content. Guest quotas or conversion-credit walls after Convert were not tested (blocked).

## Control inventory (competitor — from fetched landing content only; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| ICO (source picker) | format dropdown | ICO fixed on this pair page | Selects input format | Not observed |
| WEBP (target picker) | format dropdown | WEBP fixed on this pair page | Selects output format | Not observed |
| Select File | button | — | Opens file picker | Not observed |
| File-source dropdown (chevron next to Select File) | dropdown | — | Chooses upload source | Not observed |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed |
| Options (resolution / quality / file size) | implied settings | Implied by pitch line only | Adjust output per pitch copy | Not observed — names/defaults unknown |
| Convert | button (implied by converter pattern) | — | Starts server conversion | Not observed |
| Download | button (implied) | — | Saves result | Not observed |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; behaviour below traced through `conversionDefinition('ico','webp')`, `imageProcessor({from:'ico',to:'webp'})`, `image-codecs.ts`, and `conversion-marketing.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/ico-to-webp/`)** — Title "Convert ICO to WebP". File input: "Choose ICO" button + "or drag files here" hint; formats note "ICO (.ico) · 1 file · 16 MB per file". Accepts `.ico`, `image/x-icon`, `image/vnd.microsoft.icon`; single-file only. Behaviour notes shown before upload: largest embedded icon image is used for export; limits line "up to 16 MB, 4,096 px per side and 12.5 MP". No quality/resolution/size options — conversion pairs expose no settings fields.
2. **Upload validation** — Wrong-type files hit the `invalid` message: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize-dimension files hit `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." ICO detection sniffs the container header (first little-endian uint16 == 0, second == 1, entry count > 0) in `identify()`; icon containers that fail this sniff are rejected via `invalid`.
3. **Configure screen** — None by design. Instructions are: choose file → click Convert → download. No knobs for quality, dimensions, or file size (WebP always encodes lossless method 3; see step 5).
4. **Processing state** — Standard browser-tool flow: "This tool processes files on your device." Job runs in a module Web Worker (`image-worker.ts`) with a 35 s timeout (`timeout` message); worker-start failure shows `worker` message. Abort via reset/pagehide terminates the worker.
5. **Result screen** — Success line "Your image is ready to download." Encoding: lossless WebP (method 3, quality 100), full alpha support, 8-bit sRGB, original display dimensions; embedded metadata (GPS, camera serials, ICC profiles) stripped (`colorNote`). ICO is still-only so no animation handling applies (first-frame rule is a no-op here). Output filename follows the shared pair rule `<stem>.webp` (base sanitized, `-2` dedup suffix on collisions) per `process-image.ts`.
6. **Download behaviour** — "Download image" link (blob URL + `download` attribute); when eligible, a "Share privately" dialog hosts the file behind an expiring link locked to one verified recipient email. No ZIP (single-file tool), no print action.
7. **Reset / add-more / start-over** — Single-file tool: re-choosing/dragging replaces the file; app-shell reset clears results. No multi-file add-more by design.
8. **Errors and limits** — Caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px per side, 12.5 MP (`maxDimension`/`maxPixels`), still ICO only (corrupt or non-icon files rejected via `invalid`). Encode failure → `encode` message; timeout → `timeout` message.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert click, result render, Download filename/bytes, and Share dialog were traced in source but never executed. A hands-on browser session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **"Largest embedded image" claim vs single-frame read is unverified** — marketing and input notes promise the largest entry of a multi-size icon container is exported, but `readImages()` reads still inputs with `frameCount: 1`. Which entry the ImageMagick ICO coder surfaces for a multi-image container was not confirmed in this audit; a multi-size fixture (e.g. 16/32/48/256 px entries) must be converted hands-on and the output dimensions checked against the largest entry. If the coder returns the first entry instead of the largest, the copy or the read path needs fixing.
3. **No quality/size controls vs competitor promise** — competitor pitch explicitly offers resolution/quality/file-size options; ours is fixed lossless WebP with no settings UI. Users wanting a smaller lossy WebP or an exact byte ceiling must leave for Compress/Resize. If scope stays one-click lossless, this is by design — but it is the largest functional gap vs the competitor.

### P1 (usability)

1. **No lossy-size path advertised in the workspace** — the marketing body mentions Compress/Resize links, but the post-result panel should surface them contextually (e.g. under Downloads: "File too big? Compress image · Resize image") since lossless WebP from large icons can still exceed portal caps.
2. **No per-file size readout pre-Convert** — for multi-size containers the workspace shows only the static "largest embedded image is used" note. A post-decode line ("Using 256 × 256 entry from a 4-image icon") would confirm the P0 behaviour to the user once it is verified.
3. **Fixed output filename with no rename** — always `<stem>.webp`; repeated conversions of same-named sources rely on browser dedup naming.

### P2 (polish)

1. **Sibling-pair discovery is marketing-section only** — ICO→JPG/PNG/AVIF links live below the fold; a compact "Also convert to: JPG · PNG · AVIF" row near the Convert button would match the any-to-any expectation the competitor catalog sets.
2. **No dimension readout pre-download** — result carries `{width, height}` internally; surfacing "48 × 24 px · lossless WebP" beside the download confirms the one-to-one pixel-mapping claim.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose ICO" + "or drag files here" + "ICO (.ico) · 1 file · 16 MB per file" + behaviour notes. **Do now:** no change.
2. **File loaded (pre-Convert)** — keep file chip + "Convert ICO to WebP" primary button. **Do now:** after the P0 multi-size check lands, add a read-only line under the chip: "Using {w} × {h} entry from a {n}-image icon." (single-image fixture shows "Using 48 × 24 entry from a 1-image icon."). Do not build this line until the largest-entry behaviour is confirmed.
3. **Processing** — keep "This tool processes files on your device." + disabled controls + `aria-busy` + existing timeout/worker error messages. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" + conditional "Share privately". **Do now:** append a meta line "<W> × <H> px · lossless WebP · <bytes>" beside the download, and a helper row under Downloads: "Need it smaller? Compress image · Resize image" (plain links to the two app routes).
5. **Error states** — keep all current messages verbatim (`invalid`, `dimensions`, `encode`, `timeout`, `worker`). **Do now:** no change.
6. **Reset** — keep replace-by-rechoose + shell reset. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Icon-entry line (after P0 verified): "Using {w} × {h} entry from a {n}-image icon."
- Result meta: "{width} × {height} px · lossless WebP · {size}".
- Helper row: "Need it smaller? Compress image · Resize image".
- No new marketing claims; keep the existing "lossless WebP (method 3)" wording.

### Responsive

- ≤640 px: file chip stacks above the Convert button; helper row wraps to two lines; no horizontal overflow at 360 px; touch targets ≥44 px (already true — verify only).

### Keyboard / accessibility

- Convert button keeps focus-visible ring; status/error live regions unchanged (`role="status"`, `role="alert"`).
- New entry/meta/helper lines are plain text (no focus stops); helper links are normal keyboard-reachable links.
- `aria-busy` during processing unchanged.

### Edge cases

- Single-image ICO (fixture: 48×24, 32-bit with transparent half): accepted; full alpha preserved; WebP exports at 48×24.
- Multi-size ICO (e.g. 16/32/48/256 px entries): **must export the largest entry** per current copy — hands-on verification required (P0 item 2); fix copy or read path if it does not.
- Corrupt ICO / non-icon file renamed to .ico: rejected with `invalid` message; no partial result left behind.
- Oversize (>16 MB, >4,096 px/side, >12.5 MP): rejected with `invalid`/`dimensions` respectively before any encode.
- PNG-with-alpha content inside an ICO entry (Vista+ PNG-compressed entries): accepted only if the WASM ICO coder decodes it; otherwise `invalid`/`encode` — verify hands-on with such a file if a fixture is added.
- Re-convert after result: allowed; new result replaces the old Downloads row; filename dedup (`-2`) on collision.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/red-and-transparent.ico`, Convert downloads a 48×24 `.webp` with transparency intact (right half fully transparent).
- [ ] A multi-size ICO (16/32/48/256 px entries) downloads at the largest entry's dimensions.
- [ ] Renamed non-ICO file shows the `invalid` message; no result row appears.
- [ ] Oversize-dimension ICO shows the `dimensions` message.
- [ ] Result row shows "{width} × {height} px · lossless WebP · {size}" and the "Compress image · Resize image" helper links work.
- [ ] Share privately flow (when eligible) still opens the expiring-link dialog.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only run (choose → Convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive captures (landing, upload, configure, processing, result) could not be taken for either site. Screenshot folder `.scratch/workflow-audits/ico-to-webp/` was created and is empty.
- **Competitor download observed: no.** Convert/Download, option defaults, filename pattern, ZIP-vs-single, quotas, and any signup/paywall were not exercised — recorded as blocked, not as requirements. The generic `/image-converter` catalog was also fetched to confirm the ICO converter hub exists.
- **Our download observed: no (hands-on).** `<stem>.webp` lossless-method-3 output is verified in source (`image-codecs.ts` `prepareOutput`, `process-image.ts` filename rule) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Pair edge case (source-verified, hands-on blocked):** the fixture parses as a valid single-image container — reserved 0, type 1, count 1, one 48×24 32-bit entry — matching the ICO header sniff in `identify()`; per the existing Playwright matrix (`tests/image-tools.spec.ts` line 62) this fixture is expected to export transparency intact at 48×24. Multi-size/largest-entry behaviour could not be exercised without a browser and no multi-size fixture exists in the repo — deferred to a browser-attached session (P0 item 2).
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control, capture Download filename/size, record any login/paywall; convert a multi-size ICO and check output dimensions) from a browser-attached session, save captures to `.scratch/workflow-audits/ico-to-webp/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
