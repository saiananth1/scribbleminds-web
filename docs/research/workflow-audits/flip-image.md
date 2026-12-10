# Flip Image — workflow audit

- Title: Flip Image
- Slug: `flip-image`
- Category: image editing
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/flip-image/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/flip-image/
- Competitor name: CloudConvert
- Competitor URL actually used: https://cloudconvert.com/image-converter (no 1:1 flip/mirror page exists; checked `/image-converter`, `/png-converter`, and `/jpg-to-png` — all are format-conversion pages with no flip/mirror controls). Secondary pattern noted: iLoveIMG Rotate IMAGE tool (flip offered inside rotate) + iLoveIMG-family flip pages, used only for pattern notes per tool-sources.md.
- Fixture file used: `tests/fixtures/image-tools/scene.png` (120×80 RGB PNG, 361 bytes, photo-like). Transparency check: `tests/fixtures/red-and-transparent.png` (48×24 RGBA PNG, 109 bytes) exists at top-level fixtures and is the transparency sample for this audit.
- Access state: guest (no login, no payment). No credentials used.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

No dedicated CloudConvert flip/mirror tool was found. `https://cloudconvert.com/image-converter` is a catalog/any-to-any converter landing page, not a flip workspace. The following is what a guest actually encounters there (content fetched 2026-12-10; live upload/convert not performed — no browser attached in this session, see Blockers).

1. Landing screen (`/image-converter`): title "Image Converter", short line stating it converts image files online and supports common formats (PNG, JPG, GIF, WEBP, HEIC), with a note that options control resolution, quality and file size. Central dropzone: "Select your file to convert / or drop your file here" plus a "Select File" button. Below, an "Available converters / Image converters" catalog grid linking to per-format converter pages (3FR, ARW, AVIF, BMP, CR2 … TIFF, WEBP, XCF, XPS, etc.).
2. Per-pair pages (checked `/png-converter`, `/jpg-to-png`): same upload-first pattern — source→target selector ("ANY to ANY" / "JPG to PNG"), file dropzone, "Select File" button, then short format-description cards and "Convert from / Convert to" link lists. No flip-direction picker, no Left-to-right / Top-to-bottom choice, no mirror preview is present on these pages. Conversion options (quality/resize) on CloudConvert only appear after a file is added behind an options control, and none of the fetched pages expose a flip/mirror control. Finding: **flip/mirror control absent on CloudConvert image-converter family** — documented gap, not a missed page (searched catalog + converter pages + web search; no `/flip-image` equivalent URL exists; flip is only reachable via API custom ImageMagick/GraphicsMagick command, not the guest web UI).
3. Processing/result/download on CloudConvert: NOT observed in this audit (no browser, no upload performed, no credits/paywall touched). Known pattern from catalog structure: after upload the site shows a file row with per-file options and a "Convert" action, then a result row with download. Filename/format/size prompts, sign-in or credit wall were not exercised — treated as unverified, not as requirements.
4. Reset/add-more/start-over on CloudConvert: not observed (same reason). The landing pattern implies add-more via repeated "Select File" and format pickers, but this is unverified.
5. Secondary pattern — iLoveIMG (for context only, not copied): official `iloveimg.com` Rotate IMAGE tool includes flip — per-image hover icons for rotate plus horizontal/vertical flip, batch up to ~15 images, then a "Rotate Images" run and ZIP download. iLoveIMG-family flip pages describe: dropzone accepting JPEG/PNG/WEBP/GIF/HEIC, "flip horizontal / flip vertical" choice, "Flip all" run in browser, per-file download or ZIP. This confirms the expected UX pattern (direction choice + instant mirrored preview + download) that our tool parallels with a single-image local flow.

## Control inventory

### CloudConvert (image-converter family, as observed via fetched pages)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Source/target format pickers ("ANY to ANY") | dropdowns | ANY/ANY | Navigate to per-pair converter page. No flip function. |
| "Select File" / dropzone | file button + drop target | — | Opens file picker (not clicked — no browser). |
| Per-format catalog links | links | ~50 formats | Navigate to `/xxx-converter` pages. |
| Flip direction / Left-to-right / Top-to-bottom | — | — | **Absent.** No equivalent control found. Documented gap. |
| Mirror preview (before/after) | — | — | **Absent** on fetched pages. |
| Convert / Download | buttons (post-upload) | — | Not reached; unverified. |

### Scribbleminds `/app/flip-image/` (from dev-server HTML + source: `edit-tools.ts`, `image-edits.ts`, `definitions/flip-image/definition.ts`, `processor.ts`)

| Control | Type | Default / options | Behaviour (source-verified) |
| --- | --- | --- | --- |
| "Choose image" + drag-drop zone | file button + drop target | Accepts JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA; 1 file; 16 MiB per file | Fires local selection; renders preview via local worker. "Clear selection" / "Upload again" reset controls present. |
| "Flip direction" | select (dropdown) | `Left to right` (value `horizontal`) default; alternative `Top to bottom` (value `vertical`) | Chooses axis: horizontal → ImageMagick `flop()` (mirror across vertical centerline); vertical → `flip()` (mirror across horizontal centerline). No combined both-axes option. |
| "Original image" preview | image on checkerboard backdrop | Hidden until file decoded | Shows source orientation; EXIF orientation applied automatically before display (per copy). |
| "Flip image" (run) | submit button | — | Mirrors via ImageMagick WASM in Web Worker (`flop`/`flip`), exports lossless 8-bit sRGB PNG. Dimensions unchanged (1:1 pixel remap, no resampling). |
| Result block ("Your result" / "Flip image") | preview + pixel-dimension text + Download link | — | Shows mirrored image and exact width×height px per definition copy. |
| "Share this result" / private-link dialog | dialog (recipient email + expiry 24h–3mo) | — | Uploads result only on explicit share; guest gate with sign-in prompt. |
| Workspace rail (Compress/Convert/Organize/Edit/Sign/More) + Documents/Account | nav | — | Standard `/app/` shell; not flip-specific. |

Validation (source): direction is a closed select so no free-text invalid state; unknown value falls through to horizontal (`else flop()`). Image-level limits enforced pre-run (see Errors and limits); animated GIF/WebP uses first displayed frame, multi-page TIFF uses first page.

## Download behaviour

- Competitor download: **not observed** (no upload performed; no file converted). Filename/format/size prompts, ZIP-vs-single, share/print/continue, sign-in or credit wall: all unverified. Do not treat any CloudConvert download assumption as a requirement.
- Ours (source + copy): single-file PNG download, lossless 8-bit sRGB, same width×height as source, alpha transparency preserved, EXIF/metadata stripped, EXIF orientation applied before mirroring. Result shows exact output pixel dimensions beside the download. No ZIP (single image only). No quality/format choice on export. Share-private flow exists (≤10 MB, one verified recipient email, expiring link) but requires sign-in.

## Errors and limits

- CloudConvert errors/limits for flip: none applicable — no flip tool exists. General converter limits/credit behaviour not exercised; unverified.
- Ours (source-verified limits text): inputs JPG/PNG/WebP/AVIF/GIF/TIFF/HEIC/BMP/TGA; 1 file; 16 MiB per file; ≤4,096 px per side; ≤12.5 MP; animated inputs ≤48 frames / 12M frame px; edits use first displayed GIF/WebP frame or first TIFF page; 8-bit RGB TIFFs; export 8-bit sRGB PNG with metadata removed. Oversize/over-dimension/unsupported → inline limit error; no partial download. Fully transparent input stays transparent (checkerboard preview, no white fill).

## Our current workflow (Scribbleminds today)

1. Public page (`/image-tools/flip-image/`): marketing hero (subtitle, trust bullets, 6 feature cards), how-to steps (choose image → review Original preview → pick direction → Flip image), FAQs (horizontal vs vertical, flip vs 180° rotate, dimensions/sharpness, formats/caps/animations, privacy, next-step convert/compress), related links; CTA into `/app/flip-image/`.
2. App workspace: empty state (Choose image / drag here, format/limit line, "Enable JavaScript" notice, Output options with Flip direction select) → file select → local Original preview renders → user picks Left to right or Top to bottom → "Flip image" → processing → result block with mirrored PNG preview, width×height, Download + Share.
3. Reset: "Clear selection" / "Upload again" returns to empty state.

What works well: fully local (no upload), true 1:1 pixel mirror with zero resampling (sharp text/borders preserved), EXIF orientation handled before mirroring, transparency preserved, clear two-option direction model matching the selfie-fix and reflection use cases in the copy.

## Gap analysis

P0 (missing/broken):
- None blocking for the defined scope — core flip→PNG-download flow is implemented per source for both directions. (Live end-to-end click-through NOT verified this session — see Blockers; treat as unverified rather than passing.)
- No 1:1 CloudConvert equivalent exists, so no P0 parity gap can be filed against the competitor; gaps below are measured against the iLoveIMG secondary pattern + our own copy promises.

P1 (usability):
1. No live mirrored preview before running: user picks direction blind, must run to see the mirror. iLoveIMG-family pattern shows the transformed image before confirming. Our how-to says "Review the Original preview" then run — the result check happens only after processing.
2. No combined both-axes option (horizontal + vertical = 180°-equivalent mirror): select allows only one axis per run; a both-axes or second-run hint is absent. Users wanting a diagonal mirror must run twice with a re-upload.
3. No before/after side-by-side or toggle: Original and result are separate blocks; no slider, split view, or click-to-compare. Verifying small mirrors (e.g. 120×80 scene.png) requires scrolling.
4. Transparency confidence is code-only: red-and-transparent.png (48×24 RGBA) behaviour is source-verified (PNG export preserves alpha) but no in-workspace caption states "transparency kept" at result time; user must trust the limits line.
5. Keyboard/a11y of direction choice: native select is keyboard-operable, but the preview/result images lack text alternatives announcing current direction and dimensions; no `role=status` announcement on result ready was confirmed in source.

P2 (polish):
- Single-image only (by design) while iLoveIMG Rotate+Flip supports batch; acceptable, but the empty-state copy could say "1 file" more prominently (it does in small print — keep).
- Direction labels use title case ("Left to right" / "Top to bottom") while marketing copy capitalises ("Left to right" vs "Top to bottom" consistent — no change needed, just keep consistent).
- No zoom on small fixtures: a 120×80 upload previews tiny; a 2× loupe or click-to-enlarge would help verify mirroring of fine detail.
- Result filename pattern unverified in this session (code-derived `*.png` expectation); confirm `flip-image`-style stem on re-verification with a browser.
- Animated-input handling is silent-first-frame: no result note like "Flipped from the first frame" — user may expect an animated output.

## Intern implementation spec (original wording — do not copy competitor text)

Build/adjust only the `/app/flip-image/` workspace (plus its field labels/hints); marketing page already matches. Keep all processing local; keep PNG-only lossless output; keep existing Flip direction select with its two values and default.

1. Live mirror preview: after decode, render a lightweight CSS-mirrored preview of the Original image for the currently selected direction (`scaleX(-1)` for Left to right, `scaleY(-1)` for Top to bottom) labelled "Preview — not yet saved". Update instantly on select change without running the worker. Keep the true WASM run as the only download path; mark preview as approximate for animated/first-frame inputs.
2. Before/after compare: place Original and Preview/Result in a two-up grid on ≥640 px (stacked on narrow), each captioned with dimensions ("Original — 120 × 80 px" / "Mirrored — 120 × 80 px"). Add a "Hold to compare" press-and-hold on the result that temporarily shows the original; release restores the mirror. Touch and mouse both supported.
3. Direction control upgrade (keep select for accessibility): add two radio-style thumbnail buttons above the select mirroring "Left to right" (◀▶ icon) and "Top to bottom" (▲▼ icon), synced both ways with the select. Add a third "Both" option that applies flop then flip in one run (document as "same as 180° turn plus mirror — use Rotate 180° if text should stay readable"). If Both is rejected as scope, instead add hint text "Need both axes? Run once, re-upload the result, run again."
4. Inline transparency + first-frame notes: under the result add dynamic caption lines — "Transparency kept." when source has alpha; "Flipped from the first frame." for animated GIF/WebP; "Flipped from the first page." for multi-page TIFF. Derive from the same decode flags the limits line uses.
5. Keyboard support: direction thumbnails must be real radio inputs (arrow-key navigable, visible focus ring); run button keeps native submit; result region uses `role=status` announcing "Mirrored image ready — {W} by {H} pixels." Focus moves to the result heading after run. All decorative mirror icons `aria-hidden`.
6. Responsive: options + preview stack on <640 px; two-up compare wraps; thumbnail buttons ≥44 px touch targets; preview max-height retained with `object-fit: contain` on checkerboard.
7. Edge cases to handle: 1-px-wide/tall images (mirror is identity — still export valid PNG); EXIF-rotated photos (orientation applied first — keep); animated GIF/WebP (first frame only + note); multi-page TIFF (first page + note); fully transparent PNG (checkerboard must still show result); BMP/TGA/ICO transparency variants; 4096-px-side and 12.5 MP caps (existing limit errors unchanged); 16 MiB+ rejection unchanged.
8. Copy (original, short): preview label "Preview — not yet saved. Click Flip image to make the PNG." Direction hint "Left to right fixes mirrored selfies and backward signs. Top to bottom turns the top edge to the bottom." Result note per (4). Errors reuse existing limit strings.

Out of scope: batch flip, output format/quality choice, rotation angles (link to Rotate image instead), server upload, persistent history.

## Acceptance checklist

- [ ] scene.png (120×80) with Left to right produces a 120×80 PNG download whose pixels are the exact horizontal mirror (spot-check left/right columns swapped, top/bottom unchanged).
- [ ] Same file with Top to bottom produces a 120×80 PNG with top/bottom rows swapped, left/right unchanged.
- [ ] Changing Flip direction updates the pre-run preview instantly without worker processing.
- [ ] Dimensions caption shows 120 × 80 px for both Original and Result; result announces via status element.
- [ ] red-and-transparent.png (48×24 RGBA) flips to PNG with alpha intact (checkerboard visible, no white fill) plus "Transparency kept." caption.
- [ ] Animated GIF flips first frame only with the "first frame" note; two-pages.tiff flips first page with note.
- [ ] 1-px-wide image, EXIF-oriented photo, and BMP/TGA transparency variants each export valid PNGs with no console errors.
- [ ] Keyboard-only flow (Tab to direction radios, arrows to switch, Enter to run) reaches Download; visible focus throughout; axe/lighthouse a11y check on workspace passes for the new controls.
- [ ] 360 px viewport: options stack, compare stacks, touch targets ≥44 px, no horizontal scroll.
- [ ] 16 MiB+ file and >4096 px-side file rejected with the limits message; Download returns one `.png`; Share dialog unchanged.
- [ ] No upload occurs during flip (network log shows no image POST until explicit Share).

## Evidence and blockers

- Screenshots: **0 taken**. Blocker: no browser is attached to this session (`tabs.list` returned `connected:false` — "No browser is attached… Continue without the browser"), so the required live open/upload/click/Download capture on both sites could not run. Screenshot folder `.scratch/workflow-audits/flip-image/` was created but is empty.
- Competitor download observed: **no** (no upload/convert performed — no equivalent flip page exists to upload to; no paywall or login wall encountered or tested).
- Competitor evidence: `image-converter`, `png-converter`, `jpg-to-png` pages fetched 2026-12-10 (all upload-first converter pages, no flip controls); web search confirmed no public CloudConvert flip/mirror page (flip only via API custom-command path); iLoveIMG Rotate IMAGE page fetched for secondary pattern notes. All competitor text above is paraphrased; only short control labels are quoted.
- Ours evidence: dev server reachable — both routes returned HTTP 200 (`/image-tools/flip-image/`, `/app/flip-image/`); workflow details come from served HTML + engine source (`image-edits.ts` flop/flip branch, `edit-tools.ts` flip-image entry, `definitions/flip-image/definition.ts` + `processor.ts`), not from live interaction — interaction claims (preview rendering, result download filename) are code-derived and marked for re-verification with a browser.
- Fixtures confirmed present: `tests/fixtures/image-tools/scene.png` (120×80 RGB) and `tests/fixtures/red-and-transparent.png` (48×24 RGBA).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
