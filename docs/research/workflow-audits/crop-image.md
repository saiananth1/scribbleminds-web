# Crop Image — workflow audit

- Title: Crop Image
- Slug: `crop-image`
- Category: image editing
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/crop-image/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/crop-image/
- Competitor name: CloudConvert
- Competitor URL actually used: https://cloudconvert.com/image-converter (no 1:1 crop page exists; closest image-converter family pages https://cloudconvert.com/png-converter and https://cloudconvert.com/jpg-to-png checked — both are format-conversion pages with no crop/resize-area controls). Secondary benchmark noted: https://www.iloveimg.com/crop-image (iLoveIMG has a dedicated crop tool; used only for pattern notes per tool-sources.md).
- Fixture file used: `tests/fixtures/image-tools/scene.png` (120×80 RGB PNG, 361 bytes, photo-like). Transparency check: assigned fixture `red-and-transparent.png` does not exist in repo; only `tests/fixtures/image-tools/red-and-transparent.bmp` / `.ico` / `.tga` exist — transparency behaviour verified from source, not browser.
- Access state: guest (no login, no payment). No credentials used.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

No dedicated CloudConvert crop tool was found. `https://cloudconvert.com/image-converter` is a catalog/any-to-any converter landing page, not a crop workspace. The following is what a guest actually encounters there (content fetched 2026-12-10; live upload/convert not performed — no browser attached in this session, see Blockers).

1. Landing screen (`/image-converter`): headline-style title "Image Converter", short line stating it converts image files online and supports common formats (PNG, JPG, GIF, WebP, HEIC), with a note that options control resolution, quality and file size. Central dropzone: "Select your file to convert / or drop your file here" plus a "Select File" button. Below, an "Available converters / Image converters" catalog grid linking to per-format converter pages (3FR, ARW, AVIF, BMP, CR2 … TIFF, WEBP, XCF, XPS, etc.).
2. Per-pair pages (checked `/png-converter`, `/jpg-to-png`): same upload-first pattern — source→target selector ("ANY to ANY" / "JPG to PNG"), file dropzone, "Select File" button, then short format-description cards and "Convert from / Convert to" link lists. No crop rectangle, no Left/Top/Width/Height fields, no visual crop preview, no aspect-ratio presets are present on these pages. Conversion options (quality/resize) on CloudConvert only appear after a file is added on a conversion page behind an options control ("wrench/settings"), and none of the fetched pages expose a crop-area control. Finding: **crop/resize-area control absent on CloudConvert image-converter family** — documented gap, not a missed page (searched catalog + converter pages; no `/crop-image` equivalent URL exists).
3. Processing/result/download on CloudConvert: NOT observed in this audit (no browser, no upload performed, no credits/paywall touched). Known pattern from catalog structure: after upload the site shows a file row with per-file options and a "Convert" action, then a result row with download. Filename/format/size prompts, sign-in or credit walls were not exercised — treated as unverified, not as requirements.
4. Reset/add-more/start-over on CloudConvert: not observed (same reason). The landing pattern implies add-more via repeated "Select File" and format pickers, but this is unverified.
5. Secondary pattern — iLoveIMG `/crop-image` (for context only, not copied): landing headline "Crop IMAGE" with sub-line "Crop JPG, PNG or GIF by defining a rectangle in pixels"; upload buttons ("Select image", "Upload from computer", Drive/Dropbox pickers, "or drop images here"); post-upload workspace with numeric fields "Width (px)", "Height (px)", "Position X (px)", "Position Y (px)" plus a draggable rectangle on the image; actions to apply crop per image and download. This confirms the expected UX pattern (drag + numeric box) that our tool parallels with percentages.

## Control inventory

### CloudConvert (image-converter family, as observed via fetched pages)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Source/target format pickers ("ANY to ANY") | dropdowns | ANY/ANY | Navigate to per-pair converter page. No crop function. |
| "Select File" / dropzone | file button + drop target | — | Opens file picker (not clicked — no browser). |
| Per-format catalog links | links | ~50 formats | Navigate to `/xxx-converter` pages. |
| Crop rectangle / Left/Top/Area fields | — | — | **Absent.** No equivalent control found. Documented gap. |
| Convert / Download | buttons (post-upload) | — | Not reached; unverified. |

### Scribbleminds `/app/crop-image/` (from dev-server HTML + source: `edit-tools.ts`, `ImagePreview.astro`, `image-edits.ts`, definition)

| Control | Type | Default / options | Behaviour (source-verified) |
| --- | --- | --- | --- |
| "Choose image" + drag-drop zone | file button + drop target | Accepts JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA; 1 file; 16 MiB per file | Fires `image-selection`; renders preview via local worker. "Clear selection" / "Upload again" reset controls present. |
| Left edge (%) | number input | 0, min 0, max 99 | Top-left X offset in %. Invalid/empty hides outline. |
| Top edge (%) | number input | 0, min 0, max 99 | Top-left Y offset in %. |
| Area width (%) | number input | 50, min 1, max 100 | Kept width in %. |
| Area height (%) | number input | 50, min 1, max 100 | Kept height in %. |
| Interactive preview + blue outline | image + absolutely-positioned outline on checkerboard backdrop | Hidden until all four fields valid and left+width ≤ 100 and top+height ≤ 100 | Click/tap centers the crop box at pointer (rounded %, clamped to 100−size); live `input`-event redraw. Screenshot-verified styling unavailable (no browser); styles in source: crosshair cursor, 2px primary border. |
| "Crop image" (run) | submit button | — | Crops via ImageMagick WASM (`image.crop(rectangle)+resetPage`), exports lossless 8-bit sRGB PNG. |
| Result block ("Your result") | preview + pixel-dimension text + Download link | — | Shows cropped image and exact width×height px per definition copy. |
| "Share this result" / private-link dialog | dialog (recipient email + expiry 24h–3mo) | — | Uploads result only on explicit share; guest gate with sign-in prompt. |
| Workspace rail (Compress/Convert/Organize/Edit/Sign/More) + Documents/Account | nav | — | Standard `/app/` shell; not crop-specific. |

Validation (source): non-integer/out-of-range → `settings` error; left+width>100 or top+height>100 → `rectangle` error, outline hidden until fixed (FAQ explains this). Pixel mapping: `x=floor(left/100*W)`, span `ceil((left+width)/100*W)−x` (same for Y).

## Download behaviour

- Competitor download: **not observed** (no upload performed; no file converted). Filename/format/size prompts, ZIP-vs-single, share/print/continue, sign-in or credit wall: all unverified. Do not treat any CloudConvert download assumption as a requirement.
- Ours (source + copy): single-file PNG download, lossless 8-bit sRGB, transparency preserved, EXIF/metadata stripped, EXIF orientation applied before preview. Result shows exact output pixel dimensions beside the download. No ZIP (single image only). Share-private flow exists (≤10 MB, one verified recipient email, expiring link) but requires sign-in.

## Errors and limits

- CloudConvert errors/limits for crop: none applicable — no crop tool exists. General converter limits/credit behaviour not exercised; unverified.
- Ours (source-verified limits text): inputs JPG/PNG/WebP/AVIF/GIF/TIFF/HEIC/BMP/TGA; 1 file; 16 MiB per file; ≤4,096 px per side; ≤12.5 MP; animated inputs ≤48 frames / 12M frame px; edits use first displayed GIF/WebP frame or first TIFF page; 8-bit RGB TIFFs; export 8-bit sRGB PNG with metadata removed. Out-of-bounds rectangle → inline `rectangle` error + outline hidden (user fixes offsets/sizes). Non-numeric/out-of-range → `settings` error.

## Our current workflow (Scribbleminds today)

1. Public page (`/image-tools/crop-image/`): marketing hero (subtitle, trust bullets, 6 feature cards), how-to steps, FAQs, related links; "Open app workspace"-style CTA into `/app/crop-image/`.
2. App workspace: empty state (Choose image / drag here, format/limit line, "Enable JavaScript" notice) → file select → local preview renders (status "loading" → image on checkerboard + blue outline at default 0,0,50,50) → user adjusts four % fields and/or clicks preview to reposition → "Crop image" → processing → result block with cropped PNG preview, width×height, Download + Share.
3. Reset: "Clear selection" / "Upload again" returns to empty state.

What works well: fully local (no upload), live outline synced both ways (fields↔click), checkerboard for transparency, explicit bounds error rather than silent clamp (except click-centering clamps), first-frame handling documented.

## Gap analysis

P0 (missing/broken):
- None blocking for the defined scope — core crop→PNG-download flow is implemented per source. (Live end-to-end click-through NOT verified this session — see Blockers; treat as unverified rather than passing.)

P1 (usability — measured against iLoveIMG pattern + our own copy promises):
1. No pixel readout before running: fields are % only; user cannot see resulting width×height px until after crop. iLoveIMG shows Width/Height/X/Y in px. Our FAQ promises %-to-pixel mapping but the workspace never previews it.
2. No aspect-ratio lock / preset shapes (1:1, 4:3, 16:9): every adjustment is four free numbers; common ID/photo/social crops require manual math.
3. No draggable/resizable rectangle — reposition is click-to-center only; resizing requires typing numbers. (Source: `frame click` handler only; no drag handlers.)
4. Outline hidden on invalid input with no inline field-level message next to the fields (error surfaces at run time); the hint line is static.
5. No per-unit toggle (px vs %): large-image users (e.g. 4000 px wide) must convert px→% mentally.
6. Keyboard/a11y of the preview: image click-target is a mouse/touch pointer flow; no keyboard-operable move/resize of the box (arrow-key nudge absent), outline is `aria-hidden`, no slider semantics.

P2 (polish):
- Preview max-height 420 px with `object-fit: contain` — outline % math uses `getBoundingClientRect` of the rendered image so it stays correct, but letterboxing vs. displayed box could confuse pixel estimates; a dimensions caption would help.
- Single-image only (by design) while iLoveIMG supports batch; acceptable, but the empty-state copy could say so explicitly.
- No zoom/pan for precise small crops on large images.
- `red-and-transparent.png` fixture missing (only BMP/ICO/TGA variants) — transparency regression coverage for crop has no PNG fixture.

## Intern implementation spec (original wording — do not copy competitor text)

Build/adjust only the `/app/crop-image/` workspace (plus its field labels/hints); marketing page already matches. Keep all processing local; keep PNG-only lossless output; keep existing four % fields and their ranges/validation.

1. Live pixel readout: under the preview hint, add a line "Keeps about {w} × {h} px of {W} × {H} px" recomputed on every field input and after preview decode (use natural size, same floor/ceil math as `rectangle()`). When invalid, show "Adjust the numbers so left + width and top + height stay within 100." Keep the outline-hidden behaviour.
2. Aspect presets row: add buttons "Free", "1:1", "4:3", "3:2", "16:9". Selecting a preset sets Area width/height to the largest centered box of that ratio that fits the current offsets (or resets offsets to center it); switching back to "Free" keeps current numbers. Preserve existing defaults when no preset chosen.
3. Draggable box: make the outline draggable to move and draggable-corner (bottom-right handle) to resize, updating the four fields live (integers, clamped). Retain click-to-center and typed entry. Pointer events must work for touch; keep crosshair cursor.
4. Inline field errors: when left+width>100, mark Left edge + Area width fields invalid with message "Stays inside the image: left + width must be 100 or less." (Same pattern for top/height.) Use `aria-describedby`; keep submit blocked until valid.
5. Keyboard support: focusable preview box (`tabindex=0`, `role=slider`-free `application`-free — use four labelled sliders semantics via existing inputs) plus arrow keys move the box by 1 (% with Shift = 10), updating fields; announce new position via the existing `role=status` element. Visible focus ring on the box.
6. Responsive: fields grid 2×2 on ≥640 px, stacked on narrow; preview full-width with max-height 420 px retained; preset row wraps. Touch target for drag handle ≥24 px.
7. Edge cases to handle: image smaller than 1% rounding (min 1 px kept — reuse existing ceil/floor math; never emit 0-px crop); EXIF-rotated photos (already applied pre-preview — keep); animated GIF/WebP (first frame only — surface note in result: "Cropped from the first frame."); TIFF multi-page (first page — same note); fully-transparent result (checkerboard must still show it); BMP/TGA/ICO transparency variants.
8. Copy (original, short): hint "Tap the preview or drag the blue box; fine-tune with the percentage fields." Result note "Cropped from the first frame." / "Cropped from the first page." where applicable. Errors as in (4).

Out of scope: batch crop, px-unit inputs (readout covers the need), zoom/pan, format choice on export, server upload.

## Acceptance checklist

- [ ] scene.png (120×80) default 0,0,50,50 produces a 60×40 PNG download with correct pixels (spot-check corners vs. source).
- [ ] Click-to-center updates Left/Top fields, clamped so box stays inside 100.
- [ ] Out-of-bounds combo (e.g. left 60 + width 50) hides outline, marks both fields, blocks run with the inline message.
- [ ] Live readout shows correct w×h px before running and matches result dimensions after.
- [ ] Each aspect preset yields the claimed ratio within ±1 px at 120×80 and at a ≥2000 px photo.
- [ ] Drag move + corner resize update fields; touch drag works at 360 px viewport.
- [ ] Arrow-key move works with visible focus and status announcement; axe/lighthouse a11y check on workspace passes for the new controls.
- [ ] Transparent BMP/TGA sample crops to PNG with alpha intact (checkerboard visible, no white fill).
- [ ] Animated GIF crops first frame with the "first frame" note; two-pages.tiff crops first page with note.
- [ ] Result shows exact width×height; Download returns one `.png`; Share dialog unchanged.
- [ ] 16 MiB+ file and >4096 px-side file rejected with the limits message; no console errors.

## Evidence and blockers

- Screenshots: **0 taken**. Blocker: no browser is attached to this session (`tabs.list` returned `connected:false` — "No browser is attached… Continue without the browser"), so the required live open/upload/click/Download capture on both sites could not run. Screenshot folder `.scratch/workflow-audits/crop-image/` was created but is empty.
- Competitor download observed: **no** (no upload/convert performed; no paywall or login wall encountered or tested).
- `tests/fixtures/red-and-transparent.png` (named in the brief) does not exist; transparency variants present are `tests/fixtures/image-tools/red-and-transparent.bmp/.ico/.tga`. Recommend adding a PNG transparent fixture.
- Dev server reachable: both routes returned HTTP 200 (`/image-tools/crop-image/`, `/app/crop-image/`); workflow details above come from served HTML + component/engine source (`ImagePreview.astro`, `image-edits.ts`, `edit-tools.ts`, `definitions/crop-image/definition.ts`), not from live interaction — interaction claims (click-centering feel, result rendering, download filename) are code-derived and marked for re-verification with a browser.
- Competitor evidence: `image-converter`, `png-converter`, `jpg-to-png` pages fetched 2026-12-10 (all upload-first converter pages, no crop controls); iLoveIMG `/crop-image` fetched for secondary pattern notes. All competitor text above is paraphrased; only short control labels are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
