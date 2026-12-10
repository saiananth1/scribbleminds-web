# Workflow audit — bulk-resize-images (Bulk Resize Images, image)

- Slug: `bulk-resize-images`
- Category: image editing (batch)
- Scribbleminds public route: `/image-tools/bulk-resize-images/`
- Scribbleminds app route: `/app/bulk-resize-images/`
- Competitor: CloudConvert — no 1:1 bulk-resize page exists. Used https://cloudconvert.com/image-converter (catalog landing) and secondary reference https://cloudconvert.com/png-converter. No exact equivalent page found.
- Fixture files: `tests/fixtures/image-tools/scene.png` (120×80 photo-like, verified PNG 120x80); `tests/fixtures/image-tools/rgb.jpg` (48×24 JPEG, verified). Note: `tests/fixtures/image-tools/red-and-transparent.png` does **not** exist — only `red-and-transparent.bmp` / `.ico` / `.tga` variants exist. No PNG transparency fixture was available, so transparency behaviour is unverified by upload.
- Access state: guest (no login). No credentials used.
- Date of audit: 2026-12-10
- Browser status: **blocked** — no browser attached to this subagent session (`browser.not_attached`), so no interactive upload, screenshots, or download capture was possible on either site. All claims below marked [observed via fetch/source] vs [blocked/unverified].

## Competitor workflow, step by step

### Landing / upload screen (observed via page fetch, paraphrased)

1. CloudConvert image-converter landing shows a headline plus a short line saying files convert online with support for common raster formats and options for resolution, quality, and file size.
2. Two format pickers ("ANY to ANY") sit above a large drop zone with a "Select File" button and "or drop your file here" hint.
3. Below the drop zone is a long catalog list of per-format converters (3FR, ARW, AVIF, BMP, CR2, … PNG, TIFF, WEBP, etc.), each linking to a dedicated converter page (e.g. `/png-converter`).
4. The PNG converter page repeats the same pattern: format pickers, drop zone, "Select File" button, then catalog sections ("Convert from PNG" target list, "Convert to PNG" source list).
5. There is no batch-resize tool page, no width/height/percentage resize form, and no multi-file queue UI on either page fetched. CloudConvert handles batching inside its generic converter (add-files queue), but that post-upload UI was **not reachable** without an interactive browser — see blockers.

### Configure screen — [blocked/unverified]

- Could not upload a file, so the per-file settings ("wrench"/options) panel, resize/dimension fields, and multi-file queue controls were not observed. No claims made about CloudConvert resize option labels, defaults, or ranges.

### Processing state — [blocked/unverified]

- Not observed (no upload possible in this session).

### Result screen — [blocked/unverified]

- Not observed (no conversion run, no download captured).

### Reset / add-more / start-over behaviour — [blocked/unverified]

- Not observed.

## Competitor download behaviour

- Competitor download **not observed** (no file uploaded, no Convert clicked, no download captured).
- No statement can be made from this audit about CloudConvert filenames, output format/size prompts, ZIP vs single-file behaviour, share/print/continue actions, or any sign-in/paywall for this flow. Treat all of these as unverified.

## Competitor errors and limits

- Observed: none directly (no upload attempted). CloudConvert pricing/login links exist in the header, but no paywall or credit wall was encountered because no conversion was started.
- Not verified: per-file size caps, daily conversion quotas, guest vs registered limits.

## Secondary benchmark note (iLoveIMG Resize, fetched for pattern only)

Because CloudConvert has no 1:1 page, the editing-scope benchmark (iLoveIMG, per `tool-sources.md`) was fetched read-only at `https://www.iloveimg.com/resize-image` for workflow pattern only (no upload, no login):

- Landing offers an upload button plus a multi-file drop area and Drive/Dropbox pickers.
- After upload the page shows a "Resize options" section with two mode tabs, paraphrased: "By pixels" and "By percentage".
- Pixel mode: width and height numeric fields, a "maintain aspect ratio"-style toggle, and a "do not enlarge if smaller"-style toggle.
- Percentage mode: preset reduction choices (25% / 50% / 75% smaller) and a resizable preview area.
- A primary action processes the batch and leads to a result screen with per-file downloads (standard iLoveIMG result pattern; result screen itself not opened in this audit).
- This is pattern context only, not a requirement: Scribbleminds copy and UI remain original.

## Control inventory

### CloudConvert `/image-converter` (observed via fetch)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Source format picker | dropdown | "ANY" | Opens format list; not clicked (fetch only) |
| Target format picker | dropdown | "ANY" | Opens format list; not clicked (fetch only) |
| Select File | button | — | Starts file picker; not clicked (no browser) |
| Drop zone | drop target | "drop your file here" hint | Accepts dropped files; not exercised |
| Per-format converter links | links | ~50 formats | Navigate to dedicated converter pages; `/png-converter` verified to load |

### CloudConvert post-upload controls (resize fields, Convert, Download, add-more)

- **Not inventoried** — blocked (no interactive session). No labels, defaults, or options recorded.

### iLoveIMG Resize (observed via fetch, pattern only)

| Control | Type | Notes |
| --- | --- | --- |
| Upload / drop area | button + drop zone | Multi-file; Drive/Dropbox variants present |
| Mode tabs | tabs | Pixel-based vs percentage-based |
| Width / Height | numeric fields | Pixel mode |
| Keep-proportions toggle | checkbox | Pixel mode |
| Do-not-enlarge toggle | checkbox | Pixel mode |
| Percentage presets | preset buttons | 25/50/75% smaller options |

### Our current workflow (observed via page fetch + source)

Public page (`/image-tools/bulk-resize-images/`, HTTP 200) and app page (`/app/bulk-resize-images/`, HTTP 200) share the same workspace component (`BrowserWorkflow`):

**Upload state:**
- "Choose images" button + "or drag files here" drop zone.
- Accepted inputs: JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA; 1–10 files; 16 MB per file; 32 MB combined input. Stated in hint text and confirmed in definitions (`basicInputs`, `fileCount: 10`).
- Buttons present in markup: `Choose images`, `Clear selection`, `Bulk resize images` (submit; disabled until valid selection).

**Configure state (fields from source + markup):**
- `Resize method` (select): Fit within dimensions (`fit`, default) / Exact dimensions (`exact`) / Percentage of original (`scale`).
- `Width (px)` (number, 1–4096, no preset; hint: enter width, height, or both).
- `Height (px)` (number, 1–4096, no preset).
- `Scale (%)` (number, 1–400, default 50; used in Percentage mode).
- No per-image settings, no visual preview (bulk tool sets `imagePreview: undefined` — single-image Resize has the photo preview; bulk does not), no ZIP option, no output-format choice (always PNG).

**Processing state (from copy, not executed):**
- Files resize sequentially with Lanczos filtering in a local Web Worker; per-file warnings identify failures without aborting the batch.

**Result state (from copy, not executed):**
- Each output is a per-file row with its own Download button, final byte size, and width×height dimensions; duplicate names auto-numbered; outputs are 8-bit sRGB PNG with EXIF orientation applied, transparency preserved, metadata stripped.
- Per-file Share (private link, uploads only that file, up to 10 MB) and Images-to-PDF cross-link.
- `Clear selection` resets the batch.

**Limits stated on page:**
- 1–10 files; 16 MiB per file; 32 MiB combined input; 48 MiB combined PNG downloads (a file that would exceed the cap is skipped with a warning, rest still downloadable).
- Pixel caps: 4,096 px per side / 12.5 MP; animation caps: 48 frames / 12M frame pixels; first frame/page used for animated GIF/WebP and multi-page TIFF; 8-bit RGB TIFFs; EXIF orientation applied; metadata stripped.

## Our workflow gaps

### P0 (missing / broken)

1. **No interactive verification performed in this audit.** Upload of `scene.png` + `rgb.jpg`, transparency check, processing capture, and Download click were all blocked (no browser). The behaviors described above come from page copy and source, not from an executed run — a follow-up audit with an attached browser must confirm: multi-file upload works, per-file rows render with correct dimensions, each Download saves a valid PNG, and the 48 MB/oversize/corrupt-file warnings trigger.
2. **Competitor download not observed.** No parity or divergence claim can be made about filenames, ZIP bundling, or paywalls.

### P1 (usability — to verify or consider)

1. **No batch-level "download all" action.** Each PNG downloads individually (stated in FAQ: no ZIP). For a 10-image batch this means 10 separate save dialogs. Competitor batch flows (CloudConvert queue "Download All", iLoveIMG result archives) typically offer one bundle — verify user impact and consider a client-side ZIP or sequential-download helper. (Spec below does not mandate it; listed as a gap only.)
2. **One shared setting for all files.** Mixed-orientation batches must use Fit mode; per-image overrides are impossible by design. The FAQ already guides users to single-image Resize for differing dimensions — keep that guidance prominent.
3. **No visual preview.** Single-image Resize shows a photo preview; bulk shows none (by design for up to 10 files). Confirm file-list rows show enough signal (name, input dimensions, output dimensions) that users can trust the run without thumbnails.
4. **Exact-dimensions distortion risk.** Both width+height in Exact mode stretches differing aspect ratios (already disclosed in limits copy). Consider a confirm/warning affordance when batch aspect ratios differ — verify current behaviour first.

### P2 (polish)

1. No PNG transparency fixture exists (`red-and-transparent.png` missing; only BMP/ICO/TGA variants). Add one so transparency preservation can be regression-tested.
2. iLoveIMG offers "do not enlarge if smaller" and proportion-lock affordances; our Fit mode implies proportional scaling but the workspace does not restate it next to the run button. Verify whether users misread Exact as proportional.

## Intern implementation spec (original wording — do not copy competitor text)

Build/verify the following states for `/app/bulk-resize-images/` (public page copy already exists; do not change marketing copy in this task):

1. **Empty state:** heading, format/count/size hint line (inputs, "1–10 files", "16 MB per file", "32 MB across all files"), `Choose images` button (file picker, multi-select, filters to supported extensions), drag-and-drop zone with visible focus ring. `Bulk resize images` submit is disabled until ≥1 valid file.
2. **Selection state:** file list showing, per file: name, input byte size, input dimensions (once decoded), status pill (ready / skipped with reason). `Clear selection` removes all files and returns to empty state. Invalid files (wrong type, >16 MB, undecodable) show inline per-file errors without clearing valid files; >10 files keeps first 10 and warns.
3. **Settings state (single shared panel):**
   - `Resize method` radio or select with three options: Fit within dimensions / Exact dimensions / Percentage of original (default Fit).
   - Pixel inputs: `Width (px)` and `Height (px)`, integers 1–4096; at least one required in Fit/Exact modes; inline error otherwise.
   - `Scale (%)` integer 1–400 (default 50), enabled only in Percentage mode.
   - Short helper line under the panel: "The same setting applies to every image. Use Resize image for per-image sizes or previews."
4. **Processing state:** disable inputs and run button; show per-file progress (spinner / "3 of 10"); process sequentially; never block the UI thread (worker). Allow cancel that stops remaining files but keeps finished ones.
5. **Result state:** per-file result rows, each with: output filename (deduplicated), final width×height, final byte size, `Download` button (saves that PNG), and `Share` (existing private-share dialog, ≤10 MB). Keep the settings panel visible so users can adjust and re-run without re-uploading. Show skipped files with plain-language reasons (too large, too many pixels, could not decode, would exceed 48 MB total).
6. **Limits enforcement:** reject 11th+ file with message; reject per-file >16 MB; reject batch input >32 MB with guidance to split; skip outputs that would exceed 48 MB total downloads with a named warning; cap dimensions at 4096 px/side and 12.5 MP; first frame/page for animated or multi-page inputs.
7. **Responsive:** single column under ~700 px (settings stack above file list); touch targets ≥44 px; drop zone full-width on mobile with visible "browse" affordance (file pickers vary by OS — test iOS/Android).
8. **Keyboard / accessibility:** all controls reachable by Tab in order (picker → list → settings → run → downloads); `Escape` closes share dialog; live region announces "file added", "processing 3 of 10", "all done, N ready"; errors use `aria-describedby` on the relevant input; per-file status conveyed by text, not color alone.
9. **Edge cases:** duplicate filenames (auto-number outputs); mixed portrait/landscape in Exact mode (warn about stretching before run); 0 valid files after skips (show empty-result message, keep settings); corrupt file mid-batch (warn, continue rest); huge PNG output near 48 MB cap (skip with named warning, keep rest); EXIF-rotated phone photo (apply orientation, report final dimensions).

## Acceptance checklist

- [ ] Upload 1–10 files (`scene.png` + `rgb.jpg` + up to 8 more) succeeds within stated caps; invalid files show per-file errors.
- [ ] Fit mode with width only, height only, and both produces proportional outputs within the box for mixed orientations.
- [ ] Exact mode with both dimensions produces identical pixel dimensions per file (stretch documented).
- [ ] Percentage mode at 50% halves each input's dimensions (e.g. `scene.png` 120×80 → 60×40).
- [ ] Each result row shows correct output filename, dimensions, and byte size, and each `Download` saves a valid PNG (open and check pixels).
- [ ] Corrupt/oversized/animated inputs trigger named per-file warnings while valid files still complete.
- [ ] 48 MB combined-download cap enforced with a named warning; finished files remain downloadable.
- [ ] `Clear selection` resets to empty state; settings persist or reset per spec decision (record which).
- [ ] Keyboard-only run (Tab to picker via OS dialog excluded, settings → run → downloads) works; live-region announcements fire.
- [ ] Mobile viewport (≤700 px) stacks settings above list with ≥44 px targets.
- [ ] No console errors during a full 3-file run.

## Evidence and blockers

- Screenshots: **0** captured. Target folder `.scratch/workflow-audits/bulk-resize-images/` created (empty).
- Fixture check: `scene.png` 120×80 PNG and `rgb.jpg` 48×24 JPEG verified present; `red-and-transparent.png` confirmed absent (only `.bmp`/`.ico`/`.tga` variants exist).
- Competitor download observed: **no** (blocked — no interactive browser, no upload, no Convert, no download on CloudConvert or iLoveIMG).
- Our-tool download observed: **no** (blocked — same reason; result/download behaviour above is from page copy + source, not an executed run).
- Blockers: (1) `browser.not_attached` — this subagent session has no OpenCode desktop app browser, so no page interaction, upload, processing capture, screenshot, or download was possible. A re-audit with an attached browser is required to verify P0 items. (2) CloudConvert has no 1:1 bulk-resize page — the audit used the image-converter catalog landing plus the editing benchmark (iLoveIMG) for pattern context only. (3) No PNG transparency fixture — transparency preservation unverified.
- Paraphrase note: competitor descriptions above are paraphrased; only short control labels are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
