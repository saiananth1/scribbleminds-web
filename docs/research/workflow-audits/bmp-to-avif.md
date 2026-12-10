# Workflow audit — Convert BMP to AVIF (`bmp-to-avif`)

- **Slug:** `bmp-to-avif`
- **Category:** Image conversion pair (BMP → AVIF)
- **Scribbleminds public route:** `/image-tools/bmp-to-avif/`
- **Scribbleminds `/app/` route:** `/app/bmp-to-avif/`
- **Competitor:** CloudConvert — BMP to AVIF
- **Competitor URL actually used:** https://cloudconvert.com/bmp-to-avif (loads HTTP 200, dedicated pair page; no redirect to `/image-converter` needed — fallback `/image-converter` also returns HTTP 200)
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.bmp` (3,510 bytes; `BM` magic; 48×24 px; 24-bit; compression 0 = uncompressed — verified locally via header parse: `BM`, bfSize 3510, 48×24, planes 1, 24 bpp, comp 0)
- **Access state:** guest fetch for competitor landing content (no login, no upload session); Scribbleminds local dev server (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus tool source (`src/tools/definitions/bmp-to-avif/`, `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`). Competitor workspace internals were audited from live landing content fetched 2026-12-10.

## Competitor workflow, step by step (CloudConvert BMP to AVIF)

Landing-content observations only (paraphrased, short labels). No file was uploaded; Convert/Download were not clicked.

1. **Landing / upload screen** — Heading "BMP to AVIF Converter". Pitch line: online image conversion supporting many formats (PNG, JPG, GIF, WEBP, HEIC named); options can control resolution, quality, and file size. Format pickers show "BMP" → "AVIF". Upload block: "Select your file to convert" plus "or drop your file here" with a "Select File" button. Below, short format blurbs: BMP described as a device-independent Windows bitmap (file header holds bitmap info; supports color and gray models plus a color table); AVIF described as a modern AV1-codec-based format with high compression efficiency at high visual quality, aimed at fast web/mobile delivery with less bandwidth. Links to generic BMP and AVIF converter hubs.
2. **Configure screen** — Not observed hands-on. Landing copy implies per-job options (resolution, quality, file size), but no option names, defaults, or ranges were visible in the fetched content. Treated as blocked.
3. **Processing state** — Not observed (blocked: no upload session).
4. **Result screen** — Not observed (blocked: no upload session).
5. **Download behaviour** — Not observed. Filename pattern, size prompt, ZIP-vs-single, share/print/continue actions all unverified. Whether the free download requires signup/payment was not tested — recorded as blocked, not as free.
6. **Reset / add-more / start-over** — Not observed in fetched content.
7. **Errors and limits** — No explicit size/dimension/count caps, quota, or paywall text present in the fetched landing content. Guest quotas or conversion-credit walls after Convert were not tested (blocked).

## Control inventory (competitor — from fetched landing content only; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| BMP (source picker) | format dropdown | BMP fixed on this pair page | Selects input format | Not observed |
| AVIF (target picker) | format dropdown | AVIF fixed on this pair page | Selects output format | Not observed |
| Select File | button | — | Opens file picker | Not observed |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed |
| Options (resolution / quality / file size) | implied settings | Implied by pitch line only | Adjust output per pitch copy | Not observed — names/defaults unknown |
| Convert | button (implied by converter pattern) | — | Starts server conversion | Not observed |
| Download | button (implied) | — | Saves result | Not observed |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; behaviour below traced through `conversionDefinition('bmp','avif')`, `imageProcessor({from:'bmp',to:'avif'})`, `image-codecs.ts` (`prepareOutput`: `if (to === 'avif') image.quality = 85`), and `conversion-marketing.ts` (AVIF `encodingDetail`, BMP FAQ answers, sibling list). Not hands-on clicked — no browser attached.

1. **Landing / upload screen (`/app/bmp-to-avif/`)** — Title "Convert BMP to AVIF". File input: "Choose BMP" button + "or drag files here" hint; formats note "BMP (.bmp) · 1 file · 16 MB per file". Accepts `.bmp`, `image/bmp`, `image/x-bmp`; single-file only. Behaviour notes shown before upload: reads uncompressed or run-length encoded 24-bit and 32-bit BMPs, 32-bit alpha preserved; "AVIF uses lossy compression and keeps transparency"; limits line "up to 4,096 px per side and 12.5 MP"; 8-bit sRGB export; embedded metadata (location, camera details) removed. Public page adds: "Convert BMP bitmaps to AVIF locally inside your browser at original display dimensions, preserving full alpha transparency and no account sign-up", plus sections on transparency/pixel fidelity, Q85 encoding, private on-device processing, sibling links (BMP to JPG · BMP to PNG · Crop Image · Images to PDF). No quality/resolution/size options — conversion pairs expose no settings fields.
2. **Upload validation** — Wrong-type files hit the `invalid` message: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize-dimension files hit `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." BMP decode accepts uncompressed or RLE 24-bit and 32-bit BMPs; 32-bit alpha preserved, 24-bit has no alpha so exports opaque.
3. **Configure screen** — None by design. Instructions are: choose file → click Convert → download. No knobs for quality, dimensions, or file size (AVIF always encodes lossy AV1 at fixed quality 85; see step 5).
4. **Processing state** — Standard browser-tool flow: "This tool processes files on your device." Job runs in a module Web Worker (`image-worker.ts`) with a 35 s timeout (`timeout` message); worker-start failure shows `worker` message. Abort via reset/pagehide terminates the worker.
5. **Result screen** — Success line "Your image is ready to download." Encoding: lossy AV1-based AVIF at quality 85, full alpha transparency, static single-frame, 8-bit sRGB, original display dimensions; embedded metadata (GPS, camera serials, ICC profiles) stripped. BMP is still-only so no animation handling applies. Output filename follows the shared pair rule `<stem>.avif` (base sanitized, `-2` dedup suffix on collisions) per `process-image.ts`.
6. **Download behaviour** — "Download image" link (blob URL + `download` attribute); when eligible, a "Share privately" dialog hosts the file behind an expiring link locked to one verified recipient email. No ZIP (single-file tool), no print action.
7. **Reset / add-more / start-over** — Single-file tool: re-choosing/dragging replaces the file; app-shell reset clears results. No multi-file add-more by design.
8. **Errors and limits** — Caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px per side, 12.5 MP (`maxDimension`/`maxPixels`), still BMP only (24/32-bit uncompressed or RLE; 16-bit, color-mapped, or exotic BMP variants rejected via `invalid`). Encode failure → `encode` message; timeout → `timeout` message.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert click, result render, Download filename/bytes, and Share dialog were traced in source but never executed. A hands-on browser session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **No quality control vs competitor promise** — competitor pitch explicitly offers resolution/quality/file-size options; ours is fixed lossy AVIF quality 85 with no settings UI. Users wanting a smaller/larger AVIF or a lossless archival encode must leave for sibling tools (BMP→PNG/TIFF) or Compress. If scope stays one-click Q85, this is by design — but it is the largest functional gap vs the competitor.

### P1 (usability)

1. **No lossy-quality caveat near Convert for photo BMPs** — the workspace says "lossy compression" but never that quality is fixed at 85 with no slider. A one-line note ("Fixed quality 85 — for a smaller file use Compress image after download") sets expectations before artefacts surprise users.
2. **No 32-bit vs 24-bit transparency cue pre-Convert** — the 24-bit fixture (no alpha; right half renders white/opaque on outputs) exports opaquely while 32-bit keeps alpha; the workspace shows the same static note for both. A post-decode line ("Alpha channel detected / no alpha channel — output will be opaque") would prevent surprise downloads.
3. **Fixed output filename with no rename** — always `<stem>.avif`; repeated conversions of same-named sources rely on browser dedup naming.

### P2 (polish)

1. **Sibling-pair discovery is marketing-section only** — BMP→JPG/PNG links live below the fold; a compact "Also convert to: JPG · PNG · WebP" row near the Convert button would match the any-to-any expectation the competitor catalog sets.
2. **No dimension readout pre-download** — result carries `{width, height}` internally; surfacing "48 × 24 px · AVIF quality 85 · <bytes>" beside the download confirms the one-to-one pixel-mapping claim.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose BMP" + "or drag files here" + "BMP (.bmp) · 1 file · 16 MB per file" + behaviour notes. **Do now:** no change.
2. **File loaded (pre-Convert)** — keep file chip + "Convert BMP to AVIF" primary button. **Do now:** add a read-only alpha line under the chip derived from decode: "Alpha channel found — transparency will be kept." vs "No alpha channel in this BMP — the AVIF will be opaque." (copy from the existing 24/32-bit distinction; no new decode path).
3. **Processing** — keep "This tool processes files on your device." + disabled controls + `aria-busy` + existing timeout/worker error messages. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" + conditional "Share privately". **Do now:** append a meta line "<W> × <H> px · AVIF quality 85 · <bytes>" beside the download, and a helper row under Downloads: "Need it smaller or lossless? Compress image · BMP to PNG" (plain links to the two app routes).
5. **Error states** — keep all current messages verbatim (`invalid`, `dimensions`, `encode`, `timeout`, `worker`). **Do now:** no change.
6. **Reset** — keep replace-by-rechoose + shell reset. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Alpha-present line: "Alpha channel found — transparency will be kept."
- Alpha-absent line: "No alpha channel in this BMP — the AVIF will be opaque."
- Result meta: "{width} × {height} px · AVIF quality 85 · {size}".
- Helper row: "Need it smaller or lossless? Compress image · BMP to PNG".
- No new marketing claims; keep the existing "lossy AV1-based AVIF compression (quality 85)" wording.

### Responsive

- ≤640 px: file chip stacks above the Convert button; helper row wraps to two lines; no horizontal overflow at 360 px; touch targets ≥44 px (already true — verify only).

### Keyboard / accessibility

- Convert button keeps focus-visible ring; status/error live regions unchanged (`role="status"`, `role="alert"`).
- New alpha/meta/helper lines are plain text (no focus stops); helper links are normal keyboard-reachable links.
- `aria-busy` during processing unchanged.

### Edge cases

- 24-bit BMP (fixture: 48×24, uncompressed): accepted; alpha-absent line shown; AVIF exports opaque at 48×24 (fixture's right half, transparent in RGBA sources, renders white/opaque here — expected, not a bug).
- 32-bit BMP with alpha: accepted; alpha-present line shown; transparency preserved.
- RLE 24/32-bit BMP: accepted per input note (no new code).
- 16-bit / color-mapped / corrupt BMP: rejected with `invalid` message; no partial result left behind.
- Oversize (>16 MB, >4,096 px/side, >12.5 MP): rejected with `invalid`/`dimensions` respectively before any encode.
- Non-BMP (e.g. PNG renamed to .bmp): rejected with `invalid` (magic sniff fails).
- Re-convert after result: allowed; new result replaces the old Downloads row; filename dedup (`-2`) on collision.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/red-and-transparent.bmp`, Convert downloads a 48×24 opaque `.avif` with the alpha-absent line shown.
- [ ] A 32-bit BMP with transparency shows the alpha-present line and the AVIF keeps transparency.
- [ ] Renamed non-BMP file shows the `invalid` message; no result row appears.
- [ ] Oversize-dimension BMP shows the `dimensions` message.
- [ ] Result row shows "{width} × {height} px · AVIF quality 85 · {size}" and the helper links work.
- [ ] Share privately flow (when eligible) still opens the expiring-link dialog.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only run (choose → Convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive captures (landing, upload, configure, processing, result) could not be taken for either site. Screenshot folder `.scratch/workflow-audits/bmp-to-avif/` was created and is empty.
- **Competitor download observed: no.** Convert/Download, option defaults, filename pattern, ZIP-vs-single, quotas, and any signup/paywall were not exercised — recorded as blocked, not as requirements. The generic `/image-converter` catalog was also checked (HTTP 200) to confirm the BMP converter hub exists.
- **Our download observed: no (hands-on).** `<stem>.avif` lossy-Q85 output is verified in source (`image-codecs.ts` `prepareOutput`, `process-image.ts` filename rule) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Pair edge case (source-verified, hands-on blocked):** fixture parses as valid input — `BM` magic, 3,510 bytes, 48×24, 24-bit, uncompressed — matching the "uncompressed or RLE 24-bit" accept rule; per the 24/32-bit alpha rule it must export opaquely (right half white, not transparent). Hands-on confirmation (upload fixture, check alpha-absent line, open downloaded AVIF at 48×24) is deferred to a browser-attached session.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control, capture Download filename/size, record any login/paywall) from a browser-attached session, save captures to `.scratch/workflow-audits/bmp-to-avif/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
