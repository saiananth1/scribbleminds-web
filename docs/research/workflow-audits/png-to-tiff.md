# Workflow audit: png-to-tiff (Convert PNG to TIFF)

- Slug: `png-to-tiff`
- Category: image conversion pair (PNG → TIFF)
- Scribbleminds public route: `/image-tools/png-to-tiff/`
- Scribbleminds app route: `/app/png-to-tiff/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/png-to-tiff` (live, guest, no redirect)
- Fixture: `tests/fixtures/red-and-transparent.png` (48×24, 8-bit RGBA, transparency)
- Access state: guest on both sites, no login, no paywall hit
- Date of audit: 2026-12-10

## Competitor workflow, step by step

### 1. Landing screen
Hero titled "PNG to TIFF Converter" with short intro copy (supports many image
formats; options control resolution, quality and file size). Two format badges
(PNG → TIFF) with dropdowns to change either side. A "Select File" button plus
drag-and-drop zone ("Select your file to convert or drop your file here").
Below: short format explainer cards for PNG and TIFF with links to the generic
converters. Evidence: `competitor-01-landing.png`.

### 2. Upload / configure screen
After choosing the fixture, one file row appears: `red-and-transparent.png`,
`109 B · PNG Image`. Per-row controls: a "Convert" label, source badge (PNG),
arrow, output dropdown pre-set to TIFF (changeable to any image format),
"Options" button, and × remove. Bottom status bar: "1 file ready to convert",
"Convert with AI" link, "Add more files" split-button (batch), and a large red
"Convert" button. Evidence: `competitor-02-uploaded.png`.

Clicking "Options" opens a modal dialog with two collapsible groups (defaults
shown):
- Resolution: Width (number input, px, "Output width in pixels", empty) and
  Height (number input, px, "Output height in pixels", empty).
- Image: Strip (radio Yes / No, default No; "Remove any metadata such as EXIF
  data").
- "Apply" (red) and × close.
Evidence: `competitor-04-options-open.png`, `competitor-options2.json`.

### 3. Processing state
After clicking the bottom "Convert", the row flips to a progress state and
within seconds to FINISHED. (One mis-run note: clicking Convert while the
output selector reads "Select Format" bounces to `/png-converter` with the
notice "Please select output format" — their validation pattern for a missing
output format.)

### 4. Result screen
File row shows a green "FINISHED" chip plus `red-and-transparent.tiff · 4.8 KB`
and a black "Download" button. Bottom bar changes to "Done ✓" with "Convert
with AI" and "Add more files" still available (start-over = add more or × the
row). Evidence: `competitor-06-result.png`.

### 5. Download behaviour
Clicked Download as guest: immediate browser download, no signup, no payment,
no credit wall. Filename `red-and-transparent.tiff` (source basename + `.tiff`),
single file (no ZIP for one file), 4,886 bytes. Output verified: TIFF
little-endian, 48×24, RGBA (alpha preserved), uncompressed. Saved as
`competitor-download-red-and-transparent.tiff`. Competitor download: **yes**.

### 6. Errors and limits (competitor)
- Missing output format → redirect to `/png-converter` + "Please select output
  format" notice (observed).
- Guest conversion quotas / daily limits, oversize files, invalid uploads, and
  batch ZIP behaviour were NOT exercised (kept to the one quick pass per audit
  rules); treat as unverified, not as requirements.

## Control inventory (competitor)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Select File | button + hidden file input (`multiple`, any accept) | — | Opens picker; selected file appears as a row |
| Drop zone | drag target | — | Same as Select File (used picker in audit) |
| PNG badge (source) | dropdown button | PNG | Change input format |
| TIFF badge (output) | dropdown button | TIFF | Change output format |
| Per-row output dropdown | select | TIFF | Per-file output override |
| Options | button | — | Opens options modal (see §2) |
| Width / Height | number inputs (px) | empty = keep original | Output resolution in pixels |
| Strip | radio Yes/No | No | EXIF/metadata removal |
| Apply | button (modal) | — | Saves option choices |
| × (row) | button | — | Removes file, resets to upload state |
| Convert (bottom, red) | primary button | — | Starts conversion of all listed files |
| Convert with AI | link/button | — | AI-assisted flow (not clicked) |
| Add more files | split button | — | Batch: add files (not exercised) |
| Download (result) | button | — | Immediate file download, guest OK |
| Done | status + implied reset | — | End state; add more / remove to restart |

## Our current workflow

### Public page (`/image-tools/png-to-tiff/`)
Editorial landing: blue hero dropzone ("CHOOSE PNG or drag files here",
"PNG (.png) · 1 file · 16 MB per file"), trust bullets (browser-local, exact
dimensions, 8-bit alpha), "How PNG to TIFF Conversion Works", transparency /
encoding / privacy cards, 4-step how-to, FAQ (transparency, APNG rejection,
compression, limits, metadata, device support), guides, related tools
(PNG→JPG/WebP/AVIF), sitemap footer. The hero dropzone is a **working inline
converter** — uploading there runs the same workspace flow without navigating
to `/app/` (verified: upload on the public route converts in place).
Evidence: `ours-01-public-landing.png`, `ours-06-public-uploaded.png`.

### App page (`/app/png-to-tiff/`) — step by step
1. Landing: left rail (Compress/Convert/Organize/Edit/Sign/More, Documents,
   Account), slim header with Sign in, empty state with image icon, "Choose
   PNG" button, "or drag files here", "PNG (.png) · 1 file · 16 MB per file".
   File input accepts `.png,image/png`, `multiple` attribute present.
   Evidence: `ours-02-app-landing.png`.
2. Uploaded: canvas preview with zoom controls (− / 100% / + / Fit),
   `red-and-transparent.png (109 B)`, "Upload again" button, right panel with
   "Convert PNG to TIFF" primary button, "1 file selected", and behaviour
   notes (still PNG only — APNG rejected with guidance; TIFF keeps
   transparency in one losslessly compressed page; ≤ 4,096 px per side,
   ≤ 12.5 MP; 8-bit sRGB export; metadata stripped). Evidence:
   `ours-03-app-uploaded.png`.
3. Result: "Your image is ready to download." + "Your result" card:
   `red-and-transparent.tiff · 346 B · 48 × 24 px` with "Download image"
   button. Evidence: `ours-04-app-result.png`.
4. Download: immediate `red-and-transparent.tiff`, 346 bytes, no login.
   Verified: TIFF little-endian, 48×24, RGBA, Adobe Deflate compression,
   single page, alpha channel intact (alpha values {0, 255}). Ours is ~14×
   smaller than the competitor's uncompressed output with identical pixels.

### Errors and limits (ours, observed)
- Invalid type (`.txt` upload): inline red notice `"edge-invalid.txt" is not a
  supported file type. Choose PNG (.png).`, stays on dropzone, no console
  errors. Evidence: `ours-05-edge-invalid.png`.
- Multi-file (same PNG twice): rejected with `Choose at most 1 file.` —
  single-file only. Evidence: `ours-07-multi.png`.
- Edge case (transparency): PASS — alpha preserved end to end in the TIFF.
- APNG rejection path and 16 MB / 4,096 px / 12.5 MP ceiling messages were not
  force-triggered (copy states they are rejected/limited); treat message
  wording as implemented but the trigger as lightly verified.

## Gap analysis

### P0 (missing/broken)
None. Upload → convert → download works on both routes, output is correct
(dims, alpha, compression), invalid-type and multi-file guards behave.

### P1 (usability / parity)
1. No output resolution controls — competitor offers Width/Height (px). Ours
   always exports at original display dimensions. Users downsizing for upload
   ceilings must resize elsewhere first.
2. Single-file only ("Choose at most 1 file") vs competitor batch ("Add more
   files", per-file formats, multi-download). Consistent with the pair-tool
   pattern, but a batch gap for multi-image jobs.
3. No metadata toggle — ours always strips metadata (and says so). Competitor
   defaults Strip=No with a Yes option. Fine as a documented default, but there
   is no opt-out for users who want EXIF preserved.

### P2 (polish)
1. Result card shows filename/size/dimensions but no TIFF preview thumbnail or
   format badge; competitor refaces the row as PNG → TIFF with FINISHED chip.
2. After download there is no explicit "Done / convert another" affordance
   beyond "Upload again" (adequate, just less guided than Done + Add more).
3. Public-page inline conversion is good UX but undiscoverable as a feature —
   no harm, just note it duplicates the app flow and both must stay in sync.

## Intern implementation spec

Build/stay-as-is guidance (no competitor assets or copy; all wording original):

1. Keep the current three-state workspace: empty (`Choose PNG` + drag + limits
   line) → selected (preview + zoom + `Upload again` + `Convert PNG to TIFF` +
   behaviour notes) → result (`Your image is ready to download.` + result card
   `name.tiff · size · W × H px` + `Download image`). No changes needed.
2. Optional resolution step (only if batch/resize epic is approved): add two
   numeric fields "Width (px)" and "Height (px)", blank = original dimensions,
   positive integers only, clamp to 4,096 px / 12.5 MP with the existing limit
   message. Never upscale silently — if either value exceeds source, show
   "Values exceed the original N × M px; exports match the original." Keep
   conversion one-click when fields are blank.
3. Do NOT add a metadata/strip toggle unless product asks: current behaviour
   (always strip + disclose in notes) is the privacy-safe default.
4. Keep single-file cap and its message (`Choose at most 1 file.`); if batch
   is ever added, results must list each file with its own Download plus
   "Download all (.zip)" for >1 file.
5. Keep output naming `<source-basename>.tiff`, MIME `image/tiff`, Deflate
   compression, 8-bit RGBA, single page, alpha preserved. Preserve
   competitor-beating file size; do not switch to uncompressed.
6. Responsive/keyboard: dropzone focusable (Enter/Space opens picker),
   Convert/Download reachable by Tab with visible focus, error notice uses
   `role="alert"`, zoom buttons keep aria-labels, result card announces via
   live region.
7. Edge cases to handle: transparent PNG (must stay RGBA, spot-check alpha
   extremes 0/255); fully opaque PNG (RGB output acceptable if encoder drops
   empty alpha — verify, don't force alpha); APNG (reject with existing
   guidance to GIF/WebP tools); >16 MB / >4,096 px / >12.5 MP (existing limit
   message); non-PNG (existing type message); double-Convert clicks (disable
   while processing).

## Acceptance checklist

- [ ] Upload 48×24 RGBA fixture on `/app/png-to-tiff/` → converts → result
      card shows `red-and-transparent.tiff · 48 × 24 px`.
- [ ] Downloaded TIFF opens as 48×24 RGBA, alpha values {0, 255}, Deflate,
      single page; size on the order of hundreds of bytes for the fixture.
- [ ] Same flow works inline on `/image-tools/png-to-tiff/` without redirect.
- [ ] `.txt` upload shows `… is not a supported file type. Choose PNG (.png).`
- [ ] Selecting 2 files shows `Choose at most 1 file.`
- [ ] No login, no signup, no payment at any step; processing stays local.
- [ ] If resolution fields are added: blank = original dims; oversize values
      clamp with the limit message; aspect handling documented in help text.
- [ ] Keyboard-only run (Tab → Choose → Convert → Download) succeeds; error
      notice announced via `role="alert"`.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/png-to-tiff/`): `competitor-01-landing.png`,
  `competitor-02-uploaded.png`, `competitor-04-options-open.png`,
  `competitor-06-result.png`, `ours-01-public-landing.png`,
  `ours-02-app-landing.png`, `ours-03-app-uploaded.png`,
  `ours-04-app-result.png`, `ours-05-edge-invalid.png`,
  `ours-06-public-uploaded.png`, `ours-07-multi.png`.
- Machine-readable control dumps: `competitor-controls.json`,
  `competitor-options2.json`, `ours-public-controls.json`,
  `ours-app-controls.json`. Raw downloads: `competitor-download-*.tiff`
  (4,886 B), `ours-download-red-and-transparent.tiff` (346 B).
- Competitor download observed: **yes** (free guest download, no signup).
- Blockers / notes: no attached desktop browser in this session, so all
  browser work ran via headless Chromium (Playwright) instead of the in-app
  browser — same pages, real uploads, real downloads. Competitor copy
  paraphrased. Competitor guest quotas, oversize/invalid handling, batch/ZIP,
  and "Convert with AI" were not exercised — recorded as unverified, not as
  requirements. No source code was edited.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering output format, dimensions, and pixels checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
