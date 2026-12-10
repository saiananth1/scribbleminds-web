# Workflow audit — tiff-to-png (Convert TIFF to PNG, image)

- Slug: `tiff-to-png`
- Category: image conversion pair (TIFF → PNG)
- Scribbleminds public route: `/image-tools/tiff-to-png/`
- Scribbleminds app route: `/app/tiff-to-png/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/tiff-to-png` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader). Fallback catalog `https://cloudconvert.com/image-converter` also fetched (HTTP 200).
- Fixture used: `tests/fixtures/image-tools/rgba.tiff` (4,762 bytes, 48×24 8-bit RGBA, per `file` output) for transparency; `tests/fixtures/image-tools/two-pages.tiff` (656 bytes, 12×8) for first-page note
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.open` returned `browser.not_attached`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from fetched static page content; interactive converter/options/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200 via fetch), source code (`src/tools/image/image-codecs.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/conversion-marketing.ts`, `src/tools/image/formats.ts`, `src/tools/definitions/tiff-to-png/`), fixture inspection (`file`/byte size), and the Playwright spec (`tests/image-tools.spec.ts`).

## Competitor workflow, step by step (CloudConvert TIFF to PNG)

Observed from fetched static pages only. Descriptive copy paraphrased; short control labels quoted.

1. **Landing / upload screen.** Heading "TIFF to PNG Converter". Short intro line says the site converts image files online and mentions PNG, JPG, GIF, WEBP and HEIC support, with options to control resolution, quality and file size. A format switcher shows "TIFF" → "PNG". Upload area: "Select your file to convert" / "or drop your file here" plus a "Select File" button. Below, two format explainer cards: a TIFF card (paraphrased: container format for graphics, supports vector and bitmap, lossy and lossless variants, layered content, originally Aldus/later Adobe, header carries image info, suits high-color images) with a "TIFF Converter" link; and a PNG card (paraphrased: lossless raster format, two-stage compression, common for web images rather than print, RGB-only so CMYK cannot be saved as PNG) with a "PNG Converter" link. Header also lists Tools, API, Pricing, Sign in, Sign up. Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact Us, "Made in Munich, Germany" credit.
2. **Configure screen.** NOT observed interactively. The intro line advertises options for resolution, quality and file size, but no option names, defaults, or ranges were captured from the fetched static copy (the interactive converter widget requires JavaScript/upload). No screenshot taken (no browser).
3. **Processing state.** Not observed. No spinner/progress labels captured.
4. **Result screen.** Not observed interactively. No result actions (Download, Share, save-to-cloud, Continue) captured from fetched copy.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size prompts, ZIP-vs-single behaviour, and any free-tier/login gating are unverified. Nothing on the fetched landing page states a per-conversion price or free quota, but that is absence of evidence, not evidence of free — do not treat as a requirement.
6. **Reset / add-more / start-over.** Not observed. No "add more files" or "start over" controls captured.
7. **Errors and limits.** Not observed interactively. No per-file size, pixel-dimension, page-count, or quota numbers were captured from the fetched copy. The generic image-converter catalog page confirms TIFF is a supported input family (`TIFF converter`, plus a `TIF converter` alias) and enumerates sibling TIFF outputs (AVIF, BMP, EPS, GIF, ICO, JPG, ODD, PDF, PNG, PS, PSD, SVG, WEBP), but lists no limits.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means named in page copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified) |
| Format switcher "TIFF to PNG" | Format selector | TIFF → PNG | Picks source/target formats (observed as headings; interaction unverified) |
| Conversion options (resolution, quality, file size) | Settings (per intro copy) | — | Adjusts output (unverified — names/ranges not captured) |
| "TIFF Converter" / "PNG Converter" links | Cross-links | — | Navigate to format hubs (observed as links; targets fetched OK) |
| Tools / API / Pricing / Sign in / Sign up | Site nav | — | Global navigation (observed) |
| Download / result actions | Result actions | — | Save converted file (unverified — never reached) |
| FAQ / help content | Help | — | None captured on this page (no FAQ block in fetched copy) |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live click-through this session).

1. **Landing (`/image-tools/tiff-to-png/`).** Heading "Convert TIFF to PNG". Drop zone with "Choose TIFF" button and "or drag files here" hint; caption "TIFF (.tif, .tiff) · 1 file · 16 MB per file". Subtitle states conversion runs locally at original display dimensions with full 8-bit alpha preserved, no sign-up. Marketing sections: how-it-works (reads page 1 of 8-bit RGB/RGBA TIFF, applies EXIF orientation, converts profiles to 8-bit sRGB); transparency/color fidelity (alpha carries pixel-for-pixel; only first page exported; 16-bit, grayscale, CMYK rejected); encoding/file-size (lossless PNG; best for logos, screenshots, UI text, diagrams, transparent graphics); privacy/metadata stripping (GPS, camera serials, ICC profiles, aux metadata removed); companions (links to TIFF to JPG/WebP, Crop image, Images to PDF, shared-files). How-to: 1) choose/drop TIFF (≤16 MB, 4,096 px/side, 12.5 MP); 2) review format note (first page, EXIF applied); 3) click "Convert TIFF to PNG"; 4) save `.png` via download or private Share link. FAQ block (6 questions: alpha intact; multi-page/16-bit/CMYK support; PNG-larger-than-TIFF; limits; privacy/metadata; free on devices/platforms). Guides + related-tools cards. `<noscript>`-style fallback text present in app HTML ("Enable JavaScript").
2. **Upload.** File input accepts `.tif, .tiff, image/tiff` (`formats.ts`), single file, 16 MB cap (`maxInputBytes`). Identification is content-sniffed (`identify()` in `image-codecs.ts`): TIFF magic (`II*` / `MM*`) with IFD scan — `DNGVersion` tag routes to DNG, photometric tag ≠ RGB routes away (rejected), otherwise accepted as `tiff`. Wrong-extension/mislabeled files are validated on content, not name (spec asserts mislabeled-input errors on sibling pairs).
3. **Configure.** No user-facing settings — single primary action "Convert TIFF to PNG". Limits shown up front: `inputNotes.tiff` ("Exports the first page of an 8-bit RGB or RGBA TIFF. EXIF orientation is applied."), output note ("PNG keeps transparency and uses lossless compression."), `limitsNote` (4,096 px/side, 12.5 MP), `colorNote` (8-bit sRGB export, metadata removed). No quality slider, no resize, no page picker — matches a fixed-pipeline converter.
4. **Processing.** Browser-local WASM pipeline (`readImages` with `frameCount: 1` for non-animated inputs): ping → `validateFrames` (empty → `invalid`; `images[0].depth > 8` for TIFF → `invalid`; over-dimension/frame → `dimensions`; animated-pixel budget check) → read → `autoOrient()` → ICC→sRGB transform or colorSpace→sRGB → `resetPage` → `strip()` → depth 8. PNG encode is lossless with no quality parameter (`prepareOutput` has no PNG branch). Busy state disables controls with a processing note ("This tool processes files on your device.").
5. **Result.** Status "Your image is ready to download." plus a "Download image `<stem>.png`" link (spec: `two-pages.tiff` → `two-pages.png`; `rgba.tiff` → `rgba.png` pattern per `downloadImage` helper). Filename keeps the input stem with a `.png` extension. No ZIP (single file), no size prompt, no share-to-cloud; private Share link path exists in page shell (same as other converters). Playwright-verified pixels: 48×24 RGBA fixture converts to PNG with red-channel dominance preserved and right-half alpha = 0 (transparency intact); `two-pages.tiff` exports page 1 only (12×8, first pixel RGBA 10,190,40,255).
6. **Reset / start-over.** Standard converter shell: choosing a new file replaces the input and clears prior results/errors (shared `image-tool` workspace behaviour); no explicit "convert another" button — re-pick or drag a new file. Exact reset control labels not re-verified for this slug this session (shared component, not slug-specific).
7. **Errors and limits (exact strings from `imageMessages`).** Unreadable/mislabeled/non-RGB TIFF → "This file could not be read as a supported image. …" (`invalid`); 16-bit TIFF explicitly → same `invalid` path via depth check; oversize dimensions/pixels → "This image exceeds the dimension or frame limits. …" (`dimensions`); encode failure → "The requested image could not be encoded. …"; worker/timeout paths exist. Stated limits: 1 file, 16 MB/file, 4,096 px per side, 12.5 MP, first page only, 8-bit RGB/RGBA only (16-bit, grayscale, CMYK rejected), 8-bit sRGB output, metadata stripped. Multi-page input is NOT an error — extra pages are silently omitted (documented in-page and FAQ).

## Gap analysis

P0 (missing/broken vs the competitor flow):
- None observed at the workflow-structure level. Single-file upload → fixed Convert → single download matches the competitor's advertised shape, and the spec verifies format, dimensions, transparency, and first-page behaviour end to end. The competitor's resolution/quality/size options could not be verified (blocked), so they are not scored as a gap.

P1 (usability):
- P1-1 Multi-page TIFF silently exports page 1 with no result-side reminder. The behaviour is documented pre-convert (limits + how-to step 2 + FAQ), but after conversion nothing restates "page 1 of N exported". Add a one-line result note ("Exported page 1 of N; extra pages omitted.") — the page count is available at read time.
- P1-2 No output-size expectation for PNG. Lossless PNG frequently exceeds the source TIFF byte size; the FAQ explains why, but the pre-convert screen gives no hint. Add a short caption near Convert ("Lossless PNG can be larger than the source TIFF.") or surface actual byte size next to the download link.
- P1-3 Rejection reason for 16-bit/grayscale/CMYK TIFF is generic. All three hit the same "could not be read as a supported image" message although the page promises specific encoding support. Emit a specific message ("Only 8-bit RGB/RGBA TIFF is supported; this file uses …") when the TIFF parses but fails the RGB/depth gate.

P2 (polish):
- P2-1 No sibling-format shortcut on the result. The landing links TIFF→JPG/WebP/AVIF/GIF as companions, but the post-convert result offers Download + Share only. Add "Also convert to JPG / WebP" links carrying the same source (or restate the existing companion links beside the download).
- P2-2 No before/after dimension confirmation. Dimensions are preserved by design, but the result shows no "48×24 → 48×24" line. Low-cost reassurance; pixel data already verified by spec.
- P2-3 Competitor format education (TIFF-as-container, PNG RGB-only/no-CMYK) has no equivalent inline note. Ours covers the behaviour that matters (first-page, 8-bit RGB/RGBA, sRGB) — keep as is; do not import competitor explainer copy.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Result-side first-page reminder (P1-1).**
   - Where: converter result block for this slug (shared image workspace result area; gate on `from === 'tiff'` or pass page count through the processor result).
   - What: when the decoded TIFF contains more than one page, show under the download link: "Exported page 1 of N — extra pages were omitted." When N = 1, show nothing.
   - Copy (original): "Exported page 1 of {N} — extra pages were omitted."
   - Edge: count comes from the pre-`frameCount` ping; if unavailable, fall back to no note (never block download).

2. **Lossless-size expectation (P1-2).**
   - Where: landing instructions area + result caption for `tiff-to-png` (and any lossless-target TIFF slug if shared).
   - What: add one static line under the Convert button: "Lossless PNG keeps every pixel exactly, so the download can be larger than the source TIFF." Next to the download link, show "`<name>.png` · `<bytes>`" (byte size already shown by shared shell — verify and keep).
   - No behaviour change; text only.

3. **Specific unsupported-encoding message (P1-3).**
   - Where: `src/tools/image/image-codecs.ts` TIFF validation + `imageMessages` in `image-tool.ts`.
   - What: distinguish "not a TIFF at all" (`invalid`, existing message) from "TIFF parsed but encoding unsupported" (depth > 8, photometric ≠ RGB). New message: "Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again."
   - Tests: add spec cases feeding a 16-bit TIFF and a grayscale/CMYK TIFF (generate via sharp or commit tiny fixtures) asserting the new message and no download link — mirroring the existing APNG-rejection test pattern.

4. **Result-side sibling shortcuts (P2-1, optional).**
   - Where: result block for `tiff-to-png`.
   - What: two links under the download: "Also convert this TIFF to JPG" → `/image-tools/tiff-to-jpg/`, "Also convert this TIFF to WebP" → `/image-tools/tiff-to-webp/`. Plain navigation (no blob carry-over); do not auto-upload.
   - Responsive/keyboard: links are standard anchors in tab order; no new interactive widget.

- Responsive + keyboard/accessibility notes: no layout change except one-line captions and two links. Captions use `aria-live` result region already present; new error string routes through the existing `role="alert"` path. Mobile 320 px: no new controls wider than text.
- Edge cases to cover: transparency (RGBA fixture → alpha 0 preserved, no white composite — PNG keeps alpha, unlike JPG); multi-page (page 1 only, result note per item 1); 16-bit/grayscale/CMYK (new specific error per item 3); oversize (>4,096 px/side or >12.5 MP → `dimensions` message, no download); EXIF orientation (auto-applied, verified by shared pipeline); output larger than input (expected, messaged per item 2).

## Acceptance checklist

- [ ] `rgba.tiff` converts and downloads as `<stem>.png` with PNG magic, 48×24 dimensions, red pixels intact, transparent regions at alpha 0 (no white flattening).
- [ ] `two-pages.tiff` exports page 1 only (12×8, first pixel 10,190,40,255) and the result shows "Exported page 1 of 2".
- [ ] 16-bit, grayscale, and CMYK TIFF samples each show the new specific unsupported-encoding message and no download link.
- [ ] Oversize TIFF (>4,096 px/side or >12.5 MP) shows the dimension-limit message and no download link.
- [ ] Mislabeled/non-TIFF file shows the generic unreadable message and offers retry (existing behaviour retained).
- [ ] Result shows output filename with `.png` extension and byte size; lossless-size hint visible pre-convert.
- [ ] Sibling links (JPG, WebP) navigate correctly from the result; Share-private path unchanged.
- [ ] No network file upload during conversion (local-only; Playwright request assertion pattern from `image-tools.spec.ts` still passes).
- [ ] 320 px viewport: no horizontal overflow; Convert and Download reachable by keyboard; error announced via `role="alert"`.

## Evidence and blockers

- Our pages fetched: `/image-tools/tiff-to-png/` HTTP 200 (full marketing + how-to + FAQ copy captured); `/app/tiff-to-png/` HTTP 200 (workspace shell + drop zone + limits caption captured).
- Competitor pages fetched: `/tiff-to-png` HTTP 200 (landing/upload/format cards captured); `/image-converter` HTTP 200 (catalog confirms TIFF input family + TIFF→PNG direction); `/tiff-converter` HTTP 200 (confirms 13 from-TIFF directions incl. PNG).
- Test evidence (repo, not re-run this session): `tests/image-tools.spec.ts` — generic matrix covers `tiff→png` (format `png`, 48×24, red dominance, alpha 0 on transparent half); dedicated test covers `two-pages.tiff` → `two-pages.png` 12×8 first-pixel match; EXIF/orientation test covers JPG→PNG pipeline sharing the same WASM path.
- Source evidence: `image-codecs.ts` lines 73–93 (TIFF sniff + DNG/RGB gating), 91–105 (`validateFrames`, `depth > 8` reject), 107–136 (`readImages`, frameCount 1, autoOrient, sRGB, strip, depth 8), 143–156 (`prepareOutput`, no PNG branch = lossless default); `image-tool.ts` lines 5–35 (messages, `inputNotes.tiff`, output/limit/color notes); `formats.ts` lines 7, 23–32 (accepts, 16 MB / 4,096 px / 12.5 MP); `conversion-marketing.ts` tiff profile lines 111–124 + png output profile lines 258–274.
- Fixtures inspected: `rgba.tiff` 4,762 bytes 48×24 RGB; `two-pages.tiff` 656 bytes 12×8 (via `file` + byte size).
- Screenshots: NONE taken — blocked (no attached in-app browser; `tabs.open` failed with `browser.not_attached`). No files written under `.scratch/workflow-audits/tiff-to-png/`.
- Competitor download observed: NO — blocked (no browser to upload a sample, drive the converter widget, or reach the result/download step; static fetch cannot execute the upload flow). Free-vs-paywall/login-wall state for TIFF→PNG conversion is unverified; do not claim either.
- Other blockers: competitor converter options (resolution/quality/size), processing labels, result actions, reset/add-more, and error/limit strings all unverified for the same reason. Our-app live click-through (upload → Convert → Download, invalid-file and oversize errors, reset, Share dialog, 320 px reflow) likewise unverified this session — described from source + spec, flagged where inferred.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
