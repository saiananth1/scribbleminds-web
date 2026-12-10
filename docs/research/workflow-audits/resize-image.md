# Workflow audit — resize-image (Resize Image)

- **Slug:** `resize-image`
- **Tool name:** Resize Image
- **Category:** Image editing tools (CloudConvert group)
- **Scribbleminds public route:** http://127.0.0.1:4321/image-tools/resize-image/
- **Scribbleminds `/app/` route:** http://127.0.0.1:4321/app/resize-image/
- **Competitor:** CloudConvert
- **Competitor URL actually used:** https://cloudconvert.com/image-converter (generic image converter hub)
- **Also checked:** https://cloudconvert.com/png-converter, https://cloudconvert.com/jpg-to-png
- **1:1 equivalent exists:** No. CloudConvert publishes no dedicated `/resize-image` page. The closest workflow is the generic image converter (pick source → pick target format → open conversion options → Convert → Download), where resize is an *option* inside a format conversion, not a standalone tool.
- **Fixture used:** `tests/fixtures/image-tools/scene.png` (120×80, 8-bit RGB, photo-like) as primary sample; `tests/fixtures/red-and-transparent.png` (48×24, 8-bit RGBA) noted for transparency behaviour. Fixture dimensions verified with `file` (`120 x 80`, `48 x 24`).
- **Access state:** Guest / signed-out (no login, no payment, no credentials used or recorded).
- **Date of audit:** 2026-12-10
- **Browser available:** No. In-app browser reported `connected: false` ("No browser is attached"). All competitor steps below are from static page fetches + public CloudConvert docs/API references, explicitly marked observed vs. unverified. No file was uploaded to CloudConvert. No download was observed.

## Competitor workflow, step by step

Competitor model: conversion-first, not resize-first. To "resize" on CloudConvert you convert an image (e.g. JPG → PNG) and set size options in the conversion settings panel.

### 1. Landing / converter hub (`/image-converter`)

Observed via static fetch (full HTML saved as evidence):

- Headline area paraphrased: converts image files online; supports common photo formats (page names PNG, JPG, GIF, WEBP, HEIC among others); settings can adjust resolution, quality and file size.
- Two format selectors ("ANY to ANY" pattern) letting the visitor pick source and target formats.
- Large upload affordance paraphrased as: pick a file to convert, or drop a file in the zone; primary button labeled "Select File".
- Long "Available converters" / "Image converters" directory listing every supported input format, each linking to a dedicated converter (`/3fr-converter`, `/avif-converter`, `/bmp-converter`, `/png-converter`, etc.). This is the catalog-browse path.
- Standard site chrome: Tools menu, API, Pricing, Sign in, Sign up links; footer Company / Resources / Legal / Contact.

What could not be verified without a browser: drag-drop highlight state, file-picker filter, max-file-size message on the landing zone, signed-in vs. guest differences.

### 2. Format-specific converter page (e.g. `/png-converter`, `/jpg-to-png`)

Observed via static fetch:

- Same upload zone ("select file or drop here" + "Select File" button).
- Source/target summary (e.g. "PNG to ANY", "JPG to PNG") with short format descriptions (paraphrased: JPG uses lossy compression widely used for web publishing; PNG uses lossless compression, suited to web graphics, RGB-only).
- "Conversion types" sections: "Convert from PNG" (target picker: PNG→AVIF/BMP/EPS/GIF/ICNS/ICO/JPG/ODD/PDF/PS/PSD/SVG/TIFF/WEBP) and "Convert to PNG" (source picker: dozens of inputs including 3FR, AVIF, BMP, CR2/CR3, DNG, GIF, HEIC, JPG, SVG, TIFF, WEBP, office/PDF inputs, etc.).
- No width/height/fit fields are rendered in static HTML before a file is added. Resize controls appear only after upload, inside a settings/options dialog (standard CloudConvert pattern). This matches the public API/docs model below and could not be clicked without a browser.

### 3. Configure screen (after file added) — partially verified via docs, NOT interactively verified

Not interactively reached (blocked: no attached browser, no upload). Documented here from CloudConvert public docs and API references so the intern does not need to re-research, but marked unverified as interactive behaviour:

- Expected pattern (consistent across CloudConvert converters): each added file becomes a row showing filename, source→target format dropdowns, a settings (wrench/options) button, and a remove (×) control; an "Add more files" control; a prominent "Convert" button.
- Resize-related conversion options reported in public docs/threads (paraphrased):
  - `width` (pixels) and `height` (pixels) fields.
  - `fit` method with values along the lines of max / crop / scale (one docs source phrases them as: fit-within without enlarging, fill-and-crop excess, force exact size).
  - Older community/API examples also mention a combined `resize` value such as `500x400` plus a `resizemode` of crop/scale, and a `quality` control for lossy outputs.
  - Thumbnail-task docs list the same trio: width, height, fit (max/crop/scale), plus output format (png/jpg/webp), filename, engine choices.
- Fixture mapping (not executed): had upload been possible, the plan was `scene.png` (120×80) with width/height/fit/percent-style options, plus `red-and-transparent.png` for alpha checks. Not performed — no browser.

Honest status: option labels, defaults, validation (empty vs. zero vs. oversize), live dimension preview, and whether percent-scale exists as such were **not observed**. Do not treat the API parameter names above as on-screen labels.

### 4. Processing state — not observed

Expected pattern (unverified): per-file progress indicator during upload/conversion, overall Convert button disabled while running, possible queue/wait state on free tier. No screenshot, no timing taken.

### 5. Result screen — not observed

Expected pattern (unverified, standard CloudConvert): per-file completed row with Download button, possibly Preview, file-size display, and batch actions (Download all as ZIP, Share, Delete, Convert more / Start over). Not clicked or seen.

### 6. Download behaviour — NOT observed (blocked)

- Filename behaviour: unverified. API docs allow a custom `filename` including extension; whether the website preserves the source basename, appends dimensions, or uses a generic name was not observed.
- Format/size prompts: unverified. Whether PNG keeps transparency, whether quality/resize choices affect output bytes, and whether a size warning appears were not observed.
- Single vs. ZIP: unverified (single-file flow would normally be a direct download; multi-file normally offers individual downloads plus an archive).
- Sign-in / credit wall: not encountered because no conversion was run. CloudConvert is known to have guest conversions with daily/credit limits and Pricing/Sign-up upsells, but no wall was hit or bypassed in this audit. Never invent a wall position.
- Result of fixture plan: **competitor download observed: NO.**

### 7. Reset / add-more / start-over — not observed

Expected (unverified): remove-file × per row, add-more-files, new-conversion / start-over after results. Labels are guesses from the common pattern; not confirmed.

### 8. Error and limit behaviour — not observed interactively

No invalid-file, oversize, unsupported-format, timeout, or payment-limit error was triggered (no upload). Public pages mention quality/resolution/file-size controls exist, but exact limits, free-tier quotas, and error copy were not captured. Paraphrased only; no marketing copy reproduced.

### 9. iLoveIMG / ImageResizer note (secondary benchmark, brief)

Per `docs/research/tool-sources.md`, the editing suite (including resize) is benchmarked primarily against iLoveIMG/ImageResizer, with CloudConvert as secondary reference. The known external pattern (not re-audited here): iLoveIMG-style resize offers "by pixels" vs. "by percentage" modes, width×height fields with aspect-ratio lock, multi-file batch, and a resize action leading to per-image download. Scribbleminds already mirrors this with its Fit/Exact/Percentage modes plus a separate Bulk tool. No iLoveIMG upload was performed in this audit.

## Control inventory

### Competitor (CloudConvert image-converter family) — static-observation level

| Control | Type | Default / options (as observed or docs-reported) | Behaviour when used | Verification |
|---|---|---|---|---|
| Source format selector ("ANY") | dropdown/chooser | Any supported image input | Filters target options / routes to format converter | Observed (static) |
| Target format selector ("ANY") | dropdown/chooser | Any supported image output | Sets conversion direction | Observed (static) |
| Select File | button opening file picker | — | Opens OS picker; drag-drop also accepted | Observed (static label + drop hint) |
| Format directory links (3FR…XPS) | links | ~50 entries | Navigate to dedicated converter | Observed |
| Per-file target dropdown (post-upload) | dropdown | e.g. PNG | Changes output format for that file | Unverified (pattern only) |
| Settings/options open control (post-upload) | button/dialog | — | Exposes width/height/fit/quality etc. | Unverified |
| Width | numeric option (per docs) | pixels | Sets output width | Docs-reported, on-screen label unverified |
| Height | numeric option (per docs) | pixels | Sets output height | Docs-reported, on-screen label unverified |
| Fit / resize mode | option (per docs: max/crop/scale-like) | fit-within vs. crop-fill vs. force-exact family | Controls aspect handling | Docs-reported, on-screen label unverified |
| Quality | option (per docs) | lossy outputs | Controls compression vs. size | Docs-reported, unverified on screen |
| Convert | primary button | — | Starts server-side conversion | Unverified |
| Download (per file) | button/link | — | Downloads result | Unverified |
| Download-all / archive, Share, Delete, Start over | buttons/links | — | Batch/result management | Unverified |
| Sign in / Sign up / Pricing | links | — | Account/paywall path | Observed as links; wall position unverified |

Short control labels above are fine to reuse; surrounding marketing sentences are paraphrased, not copied.

### Ours (Scribbleminds resize-image) — observed via live local HTML + source

Both routes serve the same workspace component (`BrowserWorkflow`); the public route adds marketing/FAQ sections, the `/app/` route is workspace-only.

| Control | Type | Default / options | Behaviour when used (observed/static) |
|---|---|---|---|
| Supported-files note | text | "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file" | Informs picker filter; single-file only on this page |
| Choose image | button (opens hidden `<input type=file>`) | disabled until engine ready | Opens file picker; `accept` lists jpg/jpeg/jfif/jpe/png/webp/avif/gif/tif/tiff/heic/heif/bmp/tga + MIME types |
| Drag-drop zone ("or drag files here") | drop target | — | Same as Choose image |
| Clear selection | secondary button | — | Clears staged file |
| Upload again | secondary button | — | Re-opens picker after staging |
| Reset tool (header reset icon) | button `data-app-reset` | — | Resets workspace |
| Resize method | `<select id=field-mode>` | `fit` selected; options: Fit within dimensions / Exact dimensions / Percentage of original | Switches which dimension fields apply |
| Width (px) | `<input type=number min=1 max=4096 step=any>` no preset | blank | Target width; blank allowed (missing side scales proportionally per FAQ) |
| Width hint | hint text | "Enter a width, a height or both for a dimension-based resize." | Guidance only |
| Height (px) | `<input type=number min=1 max=4096>` blank | blank | Target height; same blank-side rule |
| Scale (%) | `<input type=number min=1 max=400 value=50>` | 50 | Used only in Percentage mode; 1–400% |
| Scale hint | hint text | "Used when you select Percentage of original." | Guidance only |
| Original image preview | image preview (`photo` mode) | hidden until file staged; `alt="Preview of the original image"` | Shows staged source |
| Resize image (submit, `data-run`) | primary button | disabled until valid file | Runs local Lanczos resize in Web Worker |
| Status region (`data-status role=status`) | live text | empty idle | Announces processing / success ("Your image is ready to download.") |
| Form error summary (`data-error-summary`, `tabindex=-1`, `role=alert`) | error region + link list | hidden idle | Focused/shown on validation or processor failure |
| Your result section | results list | hidden until done | Lists output(s) with actions |
| Download image | download button/link per result | — | Downloads lossless PNG (per copy: 8-bit sRGB, alpha preserved) |
| Share this result / Share privately | dialog + form | recipient email (required, max 254), expiry select (24h/48h/72h/7d/14d/30d/3m), Create-link submit (disabled until eligible), copy-link, Close | Uploads only that result file to create recipient-restricted link; sign-in gate ("Sign in in a new tab… Check sign-in") if signed out |
| Limitations list | static list | Exact+both-sides may change aspect; ≤4096px/side and ≤12.5MP; animations ≤48 frames and ≤12M frame pixels; edits use first GIF/WebP frame or first TIFF page (still PNG/AVIF/HEIC + 8-bit RGB TIFF recommended); exports 8-bit sRGB, metadata removed | Sets expectations; mirrored in FAQ |
| Public-page marketing/FAQ/related/guides | content | How-to 4 steps, 6 FAQs, features, related slugs (bulk-resize-images, compress-image, crop-image, upscale-image, rotate-image, png-to-jpg) | Editorial only; workflow-relevant facts reused below |

Processor/error strings embedded in page config (observed, paraphrased as behaviours): unsupported-file ("could not be read… choose a listed format"), over-dimension/frame-limit ("exceeds dimension or frame limits… try smaller/shorter"), animated-sequence unsupported for still-only inputs, encode failure, device-timeout ("took too long… try smaller/fewer frames"), worker-start failure ("reload or try a current browser"), bad-settings ("check settings"), batch-output cap (48 MB, batch tool), background-tool 4 MP note.

## Our current workflow (Scribbleminds today)

1. **Landing (`/image-tools/resize-image/`):** editorial hero + live workspace at top: "Supported files and limits", "Source image", Choose-image button, drag hint, accepted-types/1-file/16-MB note. Below: benefit bullets (three modes; local Lanczos; lossless PNG + transparency), feature cards, 4-step how-to, FAQs (mode differences; single-side blank rule; 16 MiB / 4096px / 12.5MP / animation-first-frame limits; PNG transparency export; bulk path; local-only privacy), guides, related tools.
2. **Configure (`/app/resize-image/` and same workspace on public page):** stage one file → original-image preview appears → pick Resize method (default Fit within dimensions) → fill Width and/or Height (dimension modes) or Scale % (default 50, percentage mode) → Resize-image button enables.
3. **Processing:** local Web Worker (ImageMagick WASM + Canvas per architecture notes); status live-region announces progress; no server upload.
4. **Result:** "Your result" list appears; status success copy; each output offers Download image (PNG) and Share-privately flow (email + expiry → link → copy). No format choice, no quality slider, no crop-fill mode on this page.
5. **Reset:** Clear selection / Upload again for replacement; header Reset-tool for full reset. No multi-file add-more on this page by design (bulk variant covers up to 10 files).
6. **Errors/limits:** inline field errors (`data-option-error` per field) + summary alert with link list; processor messages listed above; hard caps (16 MiB/file, 4096px/side, 12.5MP total, 48 frames/12M px animation budget, first-frame/page rule, 8-bit sRGB PNG output, EXIF/metadata stripped, orientation normalized).

Fixture fit: `scene.png` (120×80) exercises Fit (e.g. width 60 → 60×40), Exact (60×60 forces square → stretch documented), Scale 50% → 60×40. `red-and-transparent.png` (48×24 RGBA) exercises alpha preservation to PNG. Neither was executed end-to-end in this audit (no browser); dimensions/code path claims come from source + copy, not from a live run.

## Gap analysis

Severity: P0 = missing/broken for the core resize job; P1 = usability friction vs. competitor pattern; P2 = polish.

### P0 (must fix for parity/correctness)

- **None found as a correctness blocker in static review.** The three required fixture operations (width/height/fit/percent) are present as controls with documented semantics, and PNG export preserves transparency per copy. Live execution was blocked, so this is a code/copy-level pass, not a runtime pass — the intern must still run the acceptance checklist in a real browser.

### P1 (usability gaps vs. CloudConvert pattern)

1. **No output-format choice.** CloudConvert resize happens inside a conversion so the user picks JPG/PNG/WEBP/etc. + quality. We always emit lossless PNG. Users needing a small JPG for portals must discover the separate Compress/PNG→JPG path. Mitigated by related-links + FAQ, but the result screen could offer a one-click "Convert this PNG → JPG / Compress to byte target" handoff.
2. **No fill-and-crop ("cover") fit mode.** CloudConvert's fit family includes a crop-to-fill option; we have only Fit (contain), Exact (stretch), Scale. Users wanting an exact cover crop (e.g. 1:1 avatar) must go to Crop image manually. Consider documenting or adding a cover preset — spec proposes docs-first, not a new engine, unless prioritized.
3. **No pre-run output estimate.** CloudConvert shows width/height/quality before Convert; we show hints but no live "→ 60 × 40 px (50%)" estimate as the user types, nor an estimated PNG byte size. Users must click Resize image to learn the outcome.
4. **No batch on this page.** CloudConvert file rows allow adding more files to one job. Our single page is 1-file by design with Bulk as a separate tool — correct, but cross-linking at the workspace level (empty state + result screen) matters so multi-file users don't dead-end.

### P2 (polish)

1. **Result filename pattern undocumented in UI.** Confirm/declare `name-RESIZED-WxH.png`-style naming (check actual worker code during implementation; do not guess in copy) and show final dimensions + byte size beside Download.
2. **Before/after dimension display.** Show "Original 120 × 80 → Resized 60 × 40" in the result row; helps portal users.
3. **Single-side blank affordance.** FAQ documents it, but the fields don't visually indicate "optional if the other is set". A per-mode hint update when both are blank would reduce errors.
4. **Transparency proof.** For RGBA inputs, a checkerboard preview backing or explicit "transparency preserved" line in the result would reassure logo/screenshot users.
5. **Mobile layout of three numeric fields + select.** Stack cleanly; keep preview above controls on narrow screens (see spec).

## Intern implementation spec

Implement without re-reading the competitor site. All copy below is original wording for Scribbleminds; do not lift CloudConvert sentences.

### Screens / states to build or change

1. **Empty state (no file).**
   - Keep: heading "Resize image", subline "Set a width and height or scale an image by a percentage and download a PNG." (already in code).
   - Keep: "Supported files and limits" + "Source image" + Choose-image primary button + "or drag files here" + accepted-types line "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file".
   - Keep Resize-image submit disabled with `aria-disabled`/tooltip reason ("Choose an image first").
   - Add small batch hint under the dropzone (original wording): "Need the same size for several photos? Open Bulk resize images for up to 10 files at once." Link to `/image-tools/bulk-resize-images/`.
2. **Staged state (file chosen, not yet run).**
   - Show Original-image preview with filename + "Original: {W} × {H} px · {KB}" caption once decoded.
   - Keep method select default Fit within dimensions. Behaviour:
     - Fit: Width and/or Height required (at least one); aspect preserved; output fits inside both when both given.
     - Exact: Width and/or Height; both filled → force exact size (may stretch — show inline warning); one filled → proportional.
     - Percentage: Scale % 1–400 (default 50); Width/Height ignored (disable with explanation, don't just hide, so keyboard users perceive the change).
   - **New:** live estimate line (original wording): "Estimated output: {W} × {H} px{, stretched to exact size}" updating on every valid keystroke; when both dimension fields are blank show "Enter a width, a height, or both — or switch to Percentage." Do not claim byte-size estimates (PNG size is content-dependent).
   - Keep hints: width hint "Enter a width, a height or both for a dimension-based resize."; scale hint "Used when you select Percentage of original."
3. **Running state.**
   - Disable Choose/Run inputs; status live-region announces "Resizing…"; preview gets `aria-busy=true`; allow cancel only via Reset (document that cancelling discards the run — no partial file).
4. **Result state.**
   - "Your result" heading; success status "Your image is ready to download."
   - Result row shows: thumbnail, filename, "Resized: {W} × {H} px · PNG · {KB}", mode recap ("Fit within 60 × 60 → 60 × 40"), Download-image primary button, Share-privately secondary button.
   - Handoff row (original wording): "Need a JPG or a strict file size? Send this PNG to Compress image or PNG to JPG." with the two links.
   - Keep: Upload-again (replace file, keep settings), Clear/Reset (full reset), Share dialog (email + expiry + copy-link) unchanged.
5. **Error states (keep existing strings; ensure focus + links).**
   - Unsupported file → error summary focused (`tabindex=-1`), inline file error, `role=alert`.
   - Over limits (16 MiB / 4096px / 12.5MP / 48 frames / 12M px) → "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." plus field-level guidance.
   - Both dimension fields blank in Fit/Exact → inline "Enter a width or a height, or switch to Percentage of original."
   - Out-of-range (width 0 / >4096, scale 0 / >400, non-numeric) → native min/max + custom message; clamp nothing silently.
   - Worker/timeout/encode failures → existing processor messages; offer "Try a smaller image" + "Reload the page" actions.

### Responsive + keyboard / accessibility notes

- All controls are native (`<select>`, `<input type=number>`, `<button>`); keep associated `<label for>` + `aria-describedby` hint/error IDs already present.
- Method select change must move focus logically (keep focus on select; announce estimate update via `aria-live=polite` region, not by moving focus).
- When Percentage is chosen, set `disabled` + `aria-disabled` on Width/Height with visible "Ignored in Percentage mode" note; re-enable on Fit/Exact. Never remove them from tab order via `display:none` alone without announcement — use disabled state.
- Error summary takes focus on submit failure; each error links to its field (`<a href="#field-width">`).
- Preview `alt` stays "Preview of the original image" / result `alt` "Preview of the resized image"; decorative checkerboard (if added) is `aria-hidden`.
- Colour contrast: hint/error text must meet 4.5:1; stretch warning uses icon + text, not colour alone.
- Touch: number inputs get `inputmode="numeric"`; min touch target 44×44 for Choose/Run/Download; dropzone also tap-opens picker.
- Narrow screens (<640px): stack method → width → height → scale → estimate → Run; preview full-width above controls; result thumbnail 64px left, actions full-width below.

### Edge cases

- Only-width or only-height in Fit/Exact → proportional scale; estimate shows computed missing side rounded to whole pixels.
- Both blank → block submit with message above; do not default to 0.
- Exact with both sides + different aspect → proceed but show persistent "This will stretch the image to {W} × {H}." warning pre- and post-run.
- Scale 1% on 120×80 → 1×1 px (min 1px; confirm encoder accepts 1px); Scale 400% on near-ceiling inputs → clamp with "Output would exceed 4,096 px / 12.5 MP" error before running.
- RGBA (`red-and-transparent.png`) → alpha must survive; verify against checkerboard, not just file extension.
- Animated GIF/WebP (up to 48 frames) and multi-page TIFF → first frame/page only; surface note in result ("First frame exported") so users aren't surprised.
- EXIF orientation (e.g. `oriented.jpg`-style inputs) → normalize before measuring dimensions; estimate uses post-normalization W×H.
- 16 MiB boundary, 4096px/side boundary, 12.5MP boundary → each gets its specific message, not a generic failure.
- Re-run after changing settings without re-uploading → allowed; result list replaces (single-file tool), old object URLs revoked.
- Share-privately on result → uploads only the output PNG; signed-out users see the sign-in gate copy unchanged.

## Acceptance checklist

- [ ] `scene.png` (120×80) in Fit with Width 60 only → estimate and result read 60 × 40; downloaded PNG decodes to 60 × 40 with RGB (non-alpha) pixels.
- [ ] Same file in Exact with 60 × 60 → result is exactly 60 × 60 (stretch accepted + warning shown).
- [ ] Same file in Percentage 50% → result is 60 × 40; Scale 0 / 401 / blank is rejected with inline error.
- [ ] Width-only, height-only, and both-blank behaviours match spec (proportional / proportional / blocked).
- [ ] `red-and-transparent.png` (48×24 RGBA) resized to 50% → 24 × 12 PNG with alpha channel intact (transparent pixels still transparent).
- [ ] Oversize/over-MP/over-frame inputs are rejected with the specific limit message; error summary receives focus.
- [ ] Run button disabled until a valid file is staged; estimate updates without a run.
- [ ] Download works with keyboard only (Tab → Enter) and produces a `.png` file; result shows W×H + byte size.
- [ ] Share-privately flow unchanged (email + expiry + copy); no upload happens until link creation.
- [ ] Reset / Upload-again / Clear selection behave as specified; old results revoked.
- [ ] Mobile 360px layout stacks without horizontal scroll; hints/errors meet contrast; screen-reader pass announces method change + estimate + errors.
- [ ] No console errors during stage → run → download → reset cycle.

## Evidence and blockers

- **Screenshots taken: 0 PNGs.** Blocked: no desktop browser attached to this session (`tabs.list` returned `connected:false`), so viewport screenshots, upload simulation (`files.upload`), and visual before/after captures were impossible. Do not treat missing screenshots as skipped effort.
- **Static captures saved instead (3 files) under `.scratch/workflow-audits/resize-image/`:**
  - `ours-public-html.html` — full public-page HTML (workspace + marketing + FAQ).
  - `ours-app-html.html` — full `/app/` workspace HTML (controls, hints, error strings, share dialog).
  - `competitor-landing-html.html` — CloudConvert `/image-converter` hub HTML.
- **Competitor download observed: NO.** No file uploaded, no Convert clicked, no Download captured, no paywall/login wall encountered (none bypassed). Width/height/fit/percent option behaviour on CloudConvert is docs-reported, not interactively verified — treat as background, not requirements.
- **Our download observed: NO (live run).** Workspace HTML, field definitions (`src/tools/image/edit-tools.ts`), and page copy (`src/tools/definitions/resize-image/definition.ts`) confirm the control set and limits; end-to-end resize→download still needs a real-browser pass per the checklist.
- **Other blockers:** none (no credentials used or needed; no payment attempted; fixture files verified present; dev server `200 OK` on both routes).
- **Paraphrase note:** competitor marketing sentences are paraphrased above; only short control labels ("Select File", "Convert", "Download", format names, width/height/fit/quality terms) are reproduced as functional labels.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
