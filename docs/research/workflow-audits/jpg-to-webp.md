# Workflow audit: jpg-to-webp (Convert JPG to WEBP, image)

- Slug: `jpg-to-webp`
- Category: image conversion pair (JPG → WebP)
- Scribbleminds public route: `/image-tools/jpg-to-webp/`
- Scribbleminds `/app/` route: `/app/jpg-to-webp/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/jpg-to-webp` (loaded directly, HTTP 200, title "JPG to WEBP | CloudConvert"; no redirect needed)
- Fixture used: `tests/fixtures/image-tools/rgb.jpg` (48×24 RGB, 721 B); edge-case fixture `tests/fixtures/image-tools/oriented.jpg` (48×24, EXIF orientation tag set, 1,363 B)
- Access state: guest (no login) on both sites
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All competitor copy below is paraphrased; only short control labels are quoted verbatim.

1. **Landing / upload screen.** Dark hero headed "JPG to WEBP Converter" with a short paragraph (online image conversion; supports PNG, JPG, GIF, WEBP, HEIC; options control resolution, quality, and file size). Two format tiles show JPG → (swap icon) → WEBP; each tile has a dropdown chevron (not opened during this audit). Below, a white card reads "Select your file to convert" / "or drop your file here" with a red split "Select File" button (main action + chevron for alternate sources; alternate sources not opened). Further down are explainer cards for the JPG format ("Joint Photographic Experts Group", lossy 10:1–20:1 compression note) and the WEBP format ("weppy", lossy + lossless, Google/On2 origin note), each linking to its own converter page (`/jpg-converter`, `/webp-converter`).
2. **File selected (configure screen).** Uploading `rgb.jpg` as guest works with no login. The drop card is replaced by a job row: file icon + "rgb.jpg" + "721 B · JPG Image", then inline controls "JPG [badge] → [WEBP dropdown]", an "Options" button, and a "×" remove control. A sticky bottom bar shows "1 file ready to convert" on the left and "Convert with AI", "Add more files" (split dropdown), and a large red "Convert" button on the right.
3. **Options dialog.** The "Options" button opens a modal with three collapsible sections (all expanded by default except Advanced):
   - Resolution: empty "Width" and "Height" text inputs suffixed "px" ("Output width/height in pixels").
   - Image: "Strip" Yes/No radio (default No; "Remove any metadata such as EXIF data") plus a collapsed "Advanced" row (not opened).
   - Quality: slider plus an "auto" text field ("WEBP compression level").
   - Footer: red "Apply" button and "×" close.
4. **Processing.** Clicking the red "Convert" button submits a server-side job. In this run the job never processed (see download behaviour).
5. **Result screen.** No result state was reached. The job row gained a red "FAILED" badge with the text "Your account has run out of conversion credits", and a pink banner appeared: "Conversion credits exceeded — Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." with a "Buy credits" button. The bottom bar still showed "1 file ready to convert" with an active red "Convert" button (re-clicking would hit the same wall).
6. **Download behaviour.** No download was offered or observed (credit wall, guest account). Filename/format/size prompts, ZIP-vs-single behaviour, and Share/Print/Continue actions are therefore unverified.
7. **Reset / add-more / start-over.** Observed controls: per-file "×" removes the job row; "Add more files" split button suggests batch upload (not exercised); no conversion ran so reset-after-result is unverified.
8. **Error / limit behaviour.** Observed: hard credit gate — "Conversion credits exceeded … daily limit of 10 conversion credits … buy credits", per-job "FAILED / Your account has run out of conversion credits". Other limits (max file size, invalid files) were not exercised on the competitor.

## Control inventory (competitor, as observed)

| Control | Type | Default / options | What happens |
| --- | --- | --- | --- |
| Format tiles JPG / WEBP | Display + dropdown chevron | Fixed to JPG → WEBP on this URL | Tile chevrons not opened (presumed format switcher) |
| "Select File" | Button (split with chevron) | — | Opens file picker; chevron presumably lists URL/cloud sources (not opened) |
| Drop zone ("or drop your file here") | Drag target | — | File drops register a job row (verified via scripted file set) |
| Job row (filename, "721 B · JPG Image") | Status display | — | Reflects selected file name, size, detected type |
| Output "WEBP" | Dropdown | WEBP preselected | Not changed during audit |
| "Options" | Button | — | Opens options modal (see step 3) |
| "×" (row) | Button | — | Removes the file (present; not clicked) |
| Width / Height | Text inputs (px) | Empty = keep source dimensions | Not submitted (conversion blocked) |
| Strip Yes / No | Radio | Default No | Not submitted |
| Advanced | Collapsed row | — | Not opened |
| Quality slider + "auto" field | Slider + text | auto | Not submitted |
| "Apply" | Button | — | Presumably saves options (not clicked; modal closed via Escape) |
| "Convert with AI" | Button/link | — | Not clicked |
| "Add more files" | Split button | — | Not clicked |
| Red "Convert" | Submit button | — | Submits server job; here returned FAILED (credits) |
| "Buy credits" | Button | — | Not clicked (purchase flow out of scope) |

Validation observed: none beyond the credit check (a valid 721 B JPG was accepted for upload).

## Our current workflow (Scribbleminds, as verified live)

Public page (`/image-tools/jpg-to-webp/`, dev server, guest):

1. **Empty state.** Hero "Convert JPG to WebP" with a workspace dropzone. App-route empty state shows "Choose JPG" button, "or drag files here", and the constraint line "JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file".
2. **File selected.** Choosing `rgb.jpg` shows a preview with zoom controls ("−", "100%", "+", "Fit") and enables the blue submit button "Convert JPG to WebP". No quality/resize/format settings are offered (fixed pipeline).
3. **Processing.** Conversion runs locally (brief; no progress readout captured for this tiny file).
4. **Result state.** Status line "Your image is ready to download." plus a "Your result" card showing "rgb.webp · 98 B · 48 × 24 px". Buttons: blue "Download image" (anchor; suggested filename `rgb.webp`) and secondary "Share privately". An "Upload again" button and a header reset icon return to the empty state. A limitations block reads: "This tool processes files on your device." / "EXIF orientation is applied before export." / "WebP keeps transparency and uses lossless compression." / "Images can have up to 4,096 pixels on either side and 12.5 megapixels." / "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed."
5. **Download behaviour (verified).** `rgb.jpg` → downloaded `rgb.webp`, 98 bytes, magic bytes `WEBP`, sharp metadata `{format: webp, w: 48, h: 24}` (48×24, dimensions preserved). No prompts, no ZIP, no login. Single file only.
6. **Edge cases (verified live on ours).**
   - EXIF orientation: `oriented.jpg` (48×24 stored, orientation tag = rotate-90°-CW) → `oriented.webp` with dimensions 24×48, i.e. the orientation tag is baked into the pixel grid before export (matches `image.autoOrient()` in `src/tools/image/image-codecs.ts`).
   - Invalid file: text bytes uploaded as `bad.jpg` → inline `role="alert"` error "This file could not be read as a supported image. Choose a valid file in one of the listed formats.", Convert re-attempt shows the same alert, and no "Download image" link renders.
7. **App route (`/app/jpg-to-webp/`).** Same workspace inside the app shell: left rail (Compress, Convert, Organize, Edit, Sign, More, Documents, Account), slim header with title + "Sign in", empty-state dropzone identical to the public page.

## Gap analysis

**P0 (missing/broken):** none. Core conversion, EXIF handling, invalid-file rejection, download, and reset all work and are covered by the repo's Playwright matrix (`jpg to webp downloads the expected format, dimensions and color` passes).

**P1 (usability, vs competitor):**
1. No quality control. Competitor offers a WEBP compression-level setting (default auto); ours always encodes lossless WebP (method 3, per `image-codecs.ts`). Users wanting a smaller lossy file must discover the separate Compress tool. (This matches our documented lossless-WebP positioning, so any change should be additive/opt-in, not a default change.)
2. No in-flow resize. Competitor offers Width/Height override; ours requires a separate trip to Resize image (already cross-linked in marketing copy).
3. Single file only. Competitor supports "Add more files" batch jobs; ours accepts 1 file (`maxFiles: 1`).

**P2 (polish):**
1. Competitor shows per-file size + detected type in the job row ("721 B · JPG Image"); ours shows the file in a selection list — equivalent, no action needed.
2. Competitor's format tiles let users flip direction (JPG⇄WEBP); ours relies on separate pages + related-links ("JPG to PNG", "JPG to AVIF" etc.). Acceptable as-is.
3. Our result card already surfaces output bytes + dimensions ("98 B · 48 × 24 px") — a parity-plus over what could be verified on the competitor.

## Intern implementation spec

Do not change the default pipeline. If batch/quality work is ever scheduled, implement in this order:

1. **Keep screens/states as-is.** Empty (dropzone + "Choose JPG" + constraint line) → selected (preview + enabled "Convert JPG to WebP") → result ("Your image is ready to download." + "Your result" card with `{base}.webp · {bytes} · {w} × {h} px` + "Download image" + "Share privately") → "Upload again"/header-reset returns to empty. Error state: `role="alert"` with the exact current message; no download link renders while the alert is up.
2. **Fixed encoding contract (do not regress):** input `.jpg/.jpeg/.jfif/.jpe` (MIME `image/jpeg`), 1 file, ≤ 16 MB, ≤ 4,096 px per side, ≤ 12.5 MP; `autoOrient()` before encode; strip EXIF/metadata; normalize to 8-bit sRGB; output lossless WebP (method 3) named `{sanitized-base}.webp` (duplicate-safe suffix). Invalid input → "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize/over-dimension input → "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
3. **Original wording to keep:** title "Convert JPG to WebP", action "Convert JPG to WebP", download "Download image", success "Your image is ready to download.", limitations bullets listed in "Our current workflow" step 4.
4. **Responsive / keyboard / a11y:** file input must stay keyboard-operable with visible focus; "Choose JPG", "Convert JPG to WebP", "Download image", "Share privately", "Upload again" must all be reachable by Tab in that order; the error uses `role="alert"`; preview zoom controls ("−/+/Fit") must not trap focus; on ≤ 768 px the result card stacks below the preview (current behaviour) — preserve.
5. **Edge cases to cover in tests:** `rgb.jpg` → `rgb.webp` 48×24 valid WEBP; `oriented.jpg` → 24×48; non-image bytes named `.jpg` → alert + no download; > 16 MB and > 4,096 px inputs → dimension/byte errors; output filename sanitization for names with extensions/unicode.

## Acceptance checklist

- [ ] Opening `/image-tools/jpg-to-webp/` shows "Convert JPG to WebP", a "Choose JPG" control, and the "JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file" constraint line.
- [ ] Selecting `tests/fixtures/image-tools/rgb.jpg` enables "Convert JPG to WebP"; clicking it yields "Your image is ready to download." and a result card "rgb.webp · 48 × 24 px".
- [ ] The downloaded file is named `rgb.webp`, starts with valid WEBP bytes, and decodes to 48×24.
- [ ] Selecting `tests/fixtures/image-tools/oriented.jpg` yields a 24×48 output (EXIF orientation baked in).
- [ ] Uploading non-image bytes as `.jpg` shows the "could not be read as a supported image" alert and no "Download image" link.
- [ ] "Upload again" (and header reset) returns to the empty state; "Share privately" is offered next to "Download image".
- [ ] `/app/jpg-to-webp/` renders the same workspace inside the app shell with the tool rail.
- [ ] All interactive controls are keyboard-reachable in logical order; error is announced via `role="alert"`.

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/jpg-to-webp/`):
  - `01-ours-landing.png` — public page empty workspace
  - `02-ours-selected.png` — file selected, convert enabled
  - `03-ours-result.png` — "Your result / rgb.webp · 98 B · 48 × 24 px" + Download/Share buttons
  - `04-ours-invalid.png` — invalid-file alert state
  - `05-ours-app.png` — `/app/` empty state with rail
  - `10-competitor-landing.png` — CloudConvert landing (hero, format tiles, Select File card)
  - `11-competitor-uploaded.png` — job row "rgb.jpg / 721 B · JPG Image", JPG → WEBP, Options, bottom Convert bar
  - `12-competitor-options.png` — Options modal (Resolution Width/Height, Strip Yes/No default No, Advanced collapsed, Quality auto slider, Apply)
  - `13-competitor-processing.png`, `14-competitor-result.png` — FAILED credit-wall state
- Our downloads (verified bytes): `rgb.jpg` → `rgb.webp` (98 B, `WEBP` magic, 48×24); `oriented.jpg` → `oriented.webp` (24×48).
- Competitor download observed: **no**. Blocker: guest conversion job FAILED with "Conversion credits exceeded — daily limit of 10 conversion credits … buy credits" / "Your account has run out of conversion credits". Filename/format/size prompts, result actions, and post-result reset on the competitor are therefore unverified (marked as such above, not treated as requirements).
- Method note: no interactive desktop browser was attached to this session, so all flows were driven with headless Chromium via the repo's own Playwright + sharp stack (including the repo's passing `jpg to webp` matrix test). Competitor option defaults (Strip: No, Quality: auto) and all quoted labels come from live DOM/screenshots, not memory. No credentials were used anywhere.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
