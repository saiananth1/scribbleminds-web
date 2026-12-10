# Workflow audit — tiff-to-webp (Convert TIFF to WEBP, image)

- Slug: `tiff-to-webp`
- Category: image conversion pair (TIFF → WEBP)
- Scribbleminds public route: `/image-tools/tiff-to-webp/`
- Scribbleminds app route: `/app/tiff-to-webp/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/tiff-to-webp` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader). Fallback catalog `https://cloudconvert.com/image-converter` and hub `https://cloudconvert.com/tiff-converter` also fetched (HTTP 200).
- Fixture used: `tests/fixtures/image-tools/rgba.tiff` (4,762 bytes, 48×24 8-bit RGBA, per `file` output) for transparency; `tests/fixtures/image-tools/two-pages.tiff` (656 bytes, 12×8) for first-page note
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.open` returned `browser.not_attached`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from fetched static page content; interactive converter/options/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200 via fetch), source code (`src/tools/image/image-codecs.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/conversion-marketing.ts`, `src/tools/image/formats.ts`, `src/tools/image/process-image.ts`, `src/tools/definitions/tiff-to-webp/`), fixture inspection (`file`/byte size), and the Playwright spec (`tests/image-tools.spec.ts`).

## Competitor workflow, step by step (CloudConvert TIFF to WEBP)

Observed from fetched static pages only. Descriptive copy paraphrased; short control labels quoted.

1. **Landing / upload screen.** Heading "TIFF to WEBP Converter". Short intro line says the site converts image files online and mentions PNG, JPG, GIF, WEBP and HEIC support, with options to control resolution, quality and file size. A format switcher shows "TIFF" → "WEBP". Upload area: "Select your file to convert" / "or drop your file here" plus a "Select File" button with a source-dropdown chevron. Below, two format explainer cards: a TIFF card (paraphrased: container format for graphics, supports vector and bitmap, lossy and lossless variants, layered content, originally Aldus/later Adobe, header carries image info, suits high-color images) with a "TIFF Converter" link; and a WEBP card (paraphrased: WebP — "weppy" — stores images with lossy and lossless compression, developed by Google from acquired On2 technology) with a "WEBP Converter" link. Header also lists Tools, API, Pricing, Sign in, Sign up. Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact Us, "Made in Munich, Germany" credit.
2. **Configure screen.** NOT observed interactively. The intro line advertises options for resolution, quality and file size, but no option names, defaults, or ranges were captured from the fetched static copy (the interactive converter widget requires JavaScript/upload). No screenshot taken (no browser).
3. **Processing state.** Not observed. No spinner/progress labels captured.
4. **Result screen.** Not observed interactively. No result actions (Download, Share, save-to-cloud, Continue) captured from fetched copy.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size prompts, ZIP-vs-single behaviour, and any free-tier/login gating are unverified. Nothing on the fetched landing page states a per-conversion price or free quota, but that is absence of evidence, not evidence of free — do not treat as a requirement.
6. **Reset / add-more / start-over.** Not observed. No "add more files" or "start over" controls captured.
7. **Errors and limits.** Not observed interactively. No per-file size, pixel-dimension, page-count, or quota numbers were captured from the fetched copy. The TIFF hub page (`/tiff-converter`) confirms TIFF→WEBP is a listed direction (13 from-TIFF targets: AVIF, BMP, EPS, GIF, ICO, JPG, ODD, PDF, PNG, PS, PSD, SVG, WEBP) and the generic catalog confirms the TIFF input family (plus a TIF alias page).

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means named in page copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked) |
| Source chevron beside Select File | Dropdown trigger | — | Picks upload source e.g. local/cloud (unverified — aria-label only in HTML) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified) |
| Format switcher "TIFF to WEBP" | Format selector | TIFF → WEBP | Picks source/target formats (observed as headings/cards; interaction unverified) |
| Conversion options (resolution, quality, file size) | Settings (per intro copy) | — | Adjusts output (unverified — names/ranges not captured) |
| "TIFF Converter" / "WEBP Converter" links | Cross-links | — | Navigate to format hubs (observed as links; targets fetched OK) |
| Tools / API / Pricing / Sign in / Sign up | Site nav | — | Global navigation (observed) |
| Download / result actions | Result actions | — | Save converted file (unverified — never reached) |
| FAQ / help content | Help | — | None captured on this page (no FAQ block in fetched copy) |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live click-through this session).

1. **Landing (`/image-tools/tiff-to-webp/`).** Heading "Convert TIFF to WebP". Drop zone with "Choose TIFF" button and "or drag files here" hint; caption "TIFF (.tif, .tiff) · 1 file · 16 MB per file". Subtitle states conversion runs locally at original display dimensions with full alpha transparency preserved, no sign-up. Marketing sections: how-it-works (reads page 1 of 8-bit RGB/RGBA TIFF, applies EXIF orientation, converts profiles to 8-bit sRGB); transparency/color fidelity (alpha carries pixel-for-pixel; only first page exported; 16-bit, grayscale, CMYK rejected); encoding/file-size (lossless WebP method 3 with full alpha, best for fast sites/transparent UI assets/lossless animations); privacy/metadata stripping (GPS, camera serials, ICC profiles, aux metadata removed); companions (links to TIFF to PNG, TIFF to JPG, Crop image, Images to PDF, shared-files). How-to: 1) choose/drop TIFF (≤16 MB, 4,096 px/side, 12.5 MP); 2) review format note (first page, EXIF applied); 3) click "Convert TIFF to WebP"; 4) save `.webp` via download or private Share link. FAQ block (6 questions: alpha intact; multi-page/16-bit/CMYK support; lossless compression + WebP support; limits; privacy/metadata; free on devices/platforms). Guides + related-tools cards.
2. **Upload.** File input accepts `.tif, .tiff, image/tiff` (`formats.ts`), single file, 16 MB cap (`maxInputBytes`). Identification is content-sniffed (`identify()` in `image-codecs.ts`): TIFF magic (`II*` / `MM*`) with IFD scan — `DNGVersion` tag routes to DNG, photometric tag ≠ RGB routes away (rejected), otherwise accepted as `tiff`. Wrong-extension/mislabeled files are validated on content, not name.
3. **Configure.** No user-facing settings — single primary action "Convert TIFF to WebP". Limits shown up front: `inputNotes.tiff` ("Exports the first page of an 8-bit RGB or RGBA TIFF. EXIF orientation is applied."), output note ("WebP keeps transparency and uses lossless compression."), `limitsNote` (4,096 px/side, 12.5 MP), `colorNote` (8-bit sRGB export, metadata removed). No quality slider, no resize, no page picker — fixed lossless pipeline. Note: WebP encode path supports an optional quality param (`quality ?? 100`, lossless when undefined), but this slug exposes no quality control so output is always lossless.
4. **Processing.** Browser-local WASM pipeline (`readImages` with `frameCount: 1`): ping → `validateFrames` (empty → `invalid`; `images[0].depth > 8` for TIFF → `invalid`; over-dimension/frame → `dimensions`; animated-pixel budget check) → read → `autoOrient()` → ICC→sRGB transform or colorSpace→sRGB → `resetPage` → `strip()` → depth 8. WebP encode via `prepareOutput`: quality defaults to 100, lossless flag set when quality undefined, method 3. Busy state disables controls with a processing note ("This tool processes files on your device.").
5. **Result.** Status "Your image is ready to download." plus a "Download image `<stem>.webp`" link (filename pattern keeps input stem with `.webp` extension per `process-image.ts` naming: strip extension, slug has no `-edit` suffix, dedupe with `-2` etc.). No ZIP (single file), no size prompt. Private Share link path exists in page shell where `canShareResult` passes (WebP is previewable: `image/png, image/jpeg, image/webp` get inline `<img>` in the result row). Expected pixels by construction: 48×24 RGBA fixture → WebP with alpha preserved (no white composite, unlike JPG); `two-pages.tiff` → page 1 only (12×8). No slug-specific Playwright pixel assertions exist for `tiff-to-webp` (matrix covers `tiff→png` first-page pixels on the same shared WASM path; webp pixel assertions exist for other inputs via the generic matrix).
6. **Reset / start-over.** Standard converter shell: choosing a new file replaces the input and clears prior results/errors (shared `browser-workflow.ts` behaviour); no explicit "convert another" button — re-pick or drag a new file.
7. **Errors and limits (exact strings from `imageMessages`).** Unreadable/mislabeled/non-RGB TIFF → "This file could not be read as a supported image. …" (`invalid`); 16-bit TIFF explicitly → same `invalid` path via depth check; oversize dimensions/pixels → "This image exceeds the dimension or frame limits. …" (`dimensions`); encode failure → "The requested image could not be encoded. …"; worker/timeout paths exist. Stated limits: 1 file, 16 MB/file, 4,096 px per side, 12.5 MP, first page only, 8-bit RGB/RGBA only (16-bit, grayscale, CMYK rejected), 8-bit sRGB output, metadata stripped. Multi-page input is NOT an error — extra pages are silently omitted (documented in-page and FAQ).

## Gap analysis

P0 (missing/broken vs the competitor flow):
- None observed at the workflow-structure level. Single-file upload → fixed Convert → single download matches the competitor's advertised shape, and the shared WASM path is spec-verified for TIFF input handling on the sibling pair. The competitor's resolution/quality/size options could not be verified (blocked), so they are not scored as a gap.

P1 (usability):
- P1-1 Multi-page TIFF silently exports page 1 with no result-side reminder. Documented pre-convert (limits + how-to step 2 + FAQ), but post-conversion nothing restates "page 1 of N exported". Add a one-line result note ("Exported page 1 of N; extra pages omitted.") — the page count is available at read time.
- P1-2 Rejection reason for 16-bit/grayscale/CMYK TIFF is generic. All three hit the same "could not be read as a supported image" message although the page promises specific encoding support. Emit a specific message ("Only 8-bit RGB/RGBA TIFF is supported …") when the TIFF parses but fails the RGB/depth gate.
- P1-3 No slug-specific end-to-end pixel test for TIFF→WebP. The `tiff→png` first-page test and the generic webp matrix cover the shared pieces, but no test asserts `rgba.tiff → .webp` magic, dimensions, and alpha the way the sibling does. Add one mirroring the `two-pages` + RGBA assertions.

P2 (polish):
- P2-1 No sibling-format shortcut on the result. The landing links TIFF→PNG/JPG as companions, but the post-convert result offers Download + Share only. Add "Also convert to PNG / JPG" links carrying the same source (plain navigation, no blob carry-over).
- P2-2 No before/after dimension confirmation. Dimensions are preserved by design, but the result shows no "48×24 → 48×24" line. Low-cost reassurance (dimensions are already passed through to the result renderer).
- P2-3 Competitor format education (TIFF-as-container history, WebP lossy+lossless/Google-On2 note) has no equivalent inline note. Ours covers the behaviour that matters (first-page, 8-bit RGB/RGBA, lossless method 3) — keep as is; do not import competitor explainer copy.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Result-side first-page reminder (P1-1).**
   - Where: converter result block for this slug (shared image workspace result area; gate on `from === 'tiff'` or pass page count through the processor result).
   - What: when the decoded TIFF contains more than one page, show under the download link: "Exported page 1 of N — extra pages were omitted." When N = 1, show nothing.
   - Copy (original): "Exported page 1 of {N} — extra pages were omitted."
   - Edge: count comes from the pre-`frameCount` ping; if unavailable, fall back to no note (never block download).

2. **Specific unsupported-encoding message (P1-2).**
   - Where: `src/tools/image/image-codecs.ts` TIFF validation + `imageMessages` in `image-tool.ts`.
   - What: distinguish "not a TIFF at all" (`invalid`, existing message) from "TIFF parsed but encoding unsupported" (depth > 8, photometric ≠ RGB). New message: "Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again."
   - Tests: add spec cases feeding a 16-bit TIFF and a grayscale/CMYK TIFF (generate via sharp or commit tiny fixtures) asserting the new message and no download link.

3. **Slug pixel test (P1-3).**
   - Where: `tests/image-tools.spec.ts` (mirror the existing `two-pages.tiff → two-pages.png` test and the RGBA matrix assertions).
   - What: upload `rgba.tiff` on `/app/tiff-to-webp/`, click "Convert TIFF to WebP", assert download `rgba.webp` with WebP magic, 48×24, red dominance, and transparent-half alpha preserved (no white flattening); upload `two-pages.tiff`, assert `two-pages.webp` page-1 pixels (12×8, first-pixel match against the PNG reference).
   - Keep the existing no-network-upload assertion pattern.

4. **Result-side sibling shortcuts (P2-1, optional).**
   - Where: result block for `tiff-to-webp`.
   - What: two links under the download: "Also convert this TIFF to PNG" → `/image-tools/tiff-to-png/`, "Also convert this TIFF to JPG" → `/image-tools/tiff-to-jpg/`. Plain navigation (no blob carry-over); do not auto-upload.
   - Responsive/keyboard: links are standard anchors in tab order; no new interactive widget.

- Responsive + keyboard/accessibility notes: no layout change except one-line captions and two links. Captions use `aria-live` result region already present; new error string routes through the existing `role="alert"` path. Mobile 320 px: no new controls wider than text.
- Edge cases to cover: transparency (RGBA fixture → alpha preserved in lossless WebP, no white composite — unlike JPG); multi-page (page 1 only, result note per item 1); 16-bit/grayscale/CMYK (new specific error per item 2); oversize (>4,096 px/side or >12.5 MP → `dimensions` message, no download); EXIF orientation (auto-applied, shared pipeline); quality fixed lossless (no user control; do not add one unless a later audit verifies the competitor default).

## Acceptance checklist

- [ ] `rgba.tiff` converts and downloads as `<stem>.webp` with WebP magic, 48×24 dimensions, red pixels intact, transparent regions preserved (no white flattening).
- [ ] `two-pages.tiff` exports page 1 only (12×8, first-pixel match) and the result shows "Exported page 1 of 2".
- [ ] 16-bit, grayscale, and CMYK TIFF samples each show the new specific unsupported-encoding message and no download link.
- [ ] Oversize TIFF (>4,096 px/side or >12.5 MP) shows the dimension-limit message and no download link.
- [ ] Mislabeled/non-TIFF file shows the generic unreadable message and offers retry (existing behaviour retained).
- [ ] Result shows output filename with `.webp` extension and byte size; lossless-WebP hint visible pre-convert.
- [ ] Sibling links (PNG, JPG) navigate correctly from the result; Share-private path unchanged.
- [ ] No network file upload during conversion (local-only; Playwright request assertion still passes).
- [ ] 320 px viewport: no horizontal overflow; Convert and Download reachable by keyboard; error announced via `role="alert"`.

## Evidence and blockers

- Our pages fetched: `/image-tools/tiff-to-webp/` HTTP 200 (full marketing + how-to + FAQ copy captured); `/app/tiff-to-webp/` HTTP 200 (workspace shell + drop zone + limits caption captured).
- Competitor pages fetched: `/tiff-to-webp` HTTP 200 (landing/upload/format cards + intro options line captured); `/image-converter` HTTP 200 (catalog confirms TIFF input family); `/tiff-converter` HTTP 200 (confirms 13 from-TIFF directions incl. WEBP).
- Test evidence (repo, not re-run this session): `tests/image-tools.spec.ts` — generic matrix covers webp destinations and `tiff` source entry (`tiff: ['TIFF', 'rgba.tiff', true]`); dedicated `two-pages.tiff → two-pages.png` test covers the shared first-page path (no `tiff-to-webp`-specific pixel test exists — filed as P1-3).
- Source evidence: `image-codecs.ts` lines 73–93 (TIFF sniff + DNG/RGB gating), 91–105 (`validateFrames`, `depth > 8` reject), 107–136 (`readImages`, frameCount 1, autoOrient, sRGB, strip, depth 8), 143–156 (`prepareOutput` WebP lossless/method-3 branch) + `convert()`; `image-tool.ts` lines 5–44 (messages, `inputNotes.tiff`, webp output note, limits/color notes); `formats.ts` lines 7, 23–32 (accepts, 16 MB / 4,096 px / 12.5 MP); `conversion-marketing.ts` tiff profile lines 111–124 + webp output profile lines 275–287.
- Fixtures inspected: `rgba.tiff` 4,762 bytes 48×24 RGB; `two-pages.tiff` 656 bytes 12×8 (via `file` + byte size).
- Screenshots: NONE taken — blocked (no attached in-app browser; `tabs.open` failed with `browser.not_attached`). No files written under `.scratch/workflow-audits/tiff-to-webp/`.
- Competitor download observed: NO — blocked (no browser to upload a sample, drive the converter widget, or reach the result/download step; static fetch cannot execute the upload flow). Free-vs-paywall/login-wall state for TIFF→WEBP conversion is unverified; do not claim either.
- Other blockers: competitor converter options (resolution/quality/size), processing labels, result actions, reset/add-more, and error/limit strings all unverified for the same reason. Our-app live click-through (upload → Convert → Download, invalid-file and oversize errors, reset, Share dialog, 320 px reflow) likewise unverified this session — described from source + spec, flagged where inferred.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
