# Workflow audit — Rotate Image (`rotate-image`)

- **Slug:** `rotate-image`
- **Category:** Image editing tools (CloudConvert benchmark group; pattern source iLoveIMG/ImageResizer per `docs/research/tool-sources.md`)
- **Scribbleminds public route:** `http://127.0.0.1:4321/image-tools/rotate-image/` (canonical `/image-tools/rotate-image/`)
- **Scribbleminds app route:** `http://127.0.0.1:4321/app/rotate-image/` (canonical `/app/rotate-image/`)
- **Competitor:** CloudConvert — Image Converter (no 1:1 rotate page exists)
- **Competitor URL actually used:** https://cloudconvert.com/image-converter (generic any-to-any image converter catalog; fetched 2026-12-10, HTTP 200). No dedicated `rotate` converter page was found on cloudconvert.com. Rotation on CloudConvert is at most a conversion option, not a standalone tool page.
- **Secondary benchmark (brief):** iLoveIMG Rotate IMAGE — https://www.iloveimg.com/rotate-image (fetched 2026-12-10, HTTP 200; landing + published workflow text only)
- **Fixture files used:** `tests/fixtures/image-tools/scene.png` (120×80 photo-like, 361 B, primary sample); `tests/fixtures/red-and-transparent.png` (48×24 RGBA, transparency check); `tests/fixtures/image-tools/oriented.jpg` (48×24 stored pixels, EXIF orientation `upper-right`, i.e. display 24×48 before rotation)
- **Access state:** guest (no login) for competitor landing content; Scribbleminds local dev server (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session (`browser.not_attached`), so the in-app browser walkthrough was not possible. Our side was verified hands-on via headless Chromium (Playwright 1.65.2) against the running dev server: real file uploads, real `Rotate image` runs, real blob downloads. Competitor upload/convert/download was not executed (no 1:1 rotate flow exists; see Blockers).

## Competitor workflow, step by step

### A. CloudConvert — Image Converter (https://cloudconvert.com/image-converter)

Paraphrased; short labels only. No marketing copy reproduced.

1. **Landing / upload screen** — Title "Image Converter" with short pitch (convert image files online; lists PNG, JPG, GIF, WEBP, HEIC as examples; mentions controls for resolution, quality and file size). Source/target format pickers default to "ANY to ANY". Large drop area headed "Select your file to convert" plus "or drop your file here" and a "Select File" button. Below, an "Available converters" catalog grid listing every supported image input (3FR, ARW, AVIF, BMP, CR2/CR3, DNG, EPS, GIF, HEIC/HEIF, ICO, JPG/JPEG, PNG, PSD/PSB, TGA, TIF/TIFF, WEBP, and dozens of RAW/container formats). Each tile links to a dedicated `<format>-converter` page (e.g. `/jpg-converter`, `/png-to-jpg`).
2. **Configure screen** — No rotation-specific configure screen exists. The generic converter pattern (verified from `/jpg-converter` and `/png-to-jpg` fetches) is: pick file → pick target format → optional convert settings → Convert. The fetched converter pages list only format descriptions and from/to link lists; no rotate angle, direction, EXIF toggle, or preview control was observed in the fetched static content.
3. **Processing state** — Not observed (no upload attempted; no 1:1 rotate job exists to drive it).
4. **Result screen** — Not observed for rotation. Generic CloudConvert result pattern (from public knowledge of the product, not verified in this audit) is a file row with download; not treated as evidence here.
5. **Download behaviour** — **Not observed.** No competitor download was triggered: there is no rotate-image equivalent to upload to, and running a generic format conversion would not test rotation. Filename pattern, size, ZIP vs single, Share/Print/Continue actions, sign-in or credit wall for rotation are all unverified — treat as blocked, not as requirements.
6. **Reset / add-more / start-over** — Not applicable (no rotate workspace found).
7. **Errors and limits** — None observed for rotation. The landing page states no explicit rotate limits. Pricing/login walls were not probed.

Conclusion: **CloudConvert has no 1:1 `rotate-image` page.** `https://cloudconvert.com/image-converter` is documented as the closest generic URL per the task brief.

### B. Secondary benchmark — iLoveIMG Rotate IMAGE (brief, per tool-sources guidance)

Paraphrased from the fetched landing page content (`competitor-iloveimg-rotate-html.html`); workspace controls not hands-on verified.

1. **Landing / upload** — Title "Rotate IMAGE" covering JPG, PNG and GIF, with a note that portrait and landscape images are handled together. Primary button "Select images" plus "Upload from computer / Drive / Dropbox" and an "or drop images here" zone.
2. **Configure** — After import, files appear as thumbnails. Hovering a thumbnail reveals a per-image rotate control. A filter row offers "All / Portrait / Landscape" to select which files the action applies to. A "Rotation" choice offers "Right" and "Left" (quarter turns). A "Reset all" link clears per-image rotations.
3. **Processing** — Status text "Rotating images..." with a spinner; per-file upload progress ("Uploading file 0 of 0", time-left and speed readout) precedes it.
4. **Result / download** — Result is a rotated image set available for download (exact filename pattern, ZIP-vs-single behaviour, and size prompts not verified in this audit — blocked).
5. **Reset / add-more** — "Reset all" plus an add-more control ("Add more images" affordance implied by the multi-file model).

This is the meaningful editing-workflow benchmark for rotation: multi-file, per-image left/right turns with orientation filtering. CloudConvert does not offer this as a page.

## Control inventory

### Competitor — CloudConvert (from fetched static content; workspace not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Source format picker ("ANY") | dropdown | ANY | Chooses input format family | — |
| Target format picker ("ANY") | dropdown | ANY | Chooses output format family | — |
| Select File | button | — | Opens file picker | Formats per catalog grid |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Same formats |
| Format catalog tiles (3FR…XPS) | links | — | Open dedicated converter page | — |

No rotation angle, direction, EXIF, quality, resize, or preview controls were observed on the fetched CloudConvert image-converter content.

### Secondary — iLoveIMG Rotate (from published page content; not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Select images / Upload from computer/Drive/Dropbox | buttons + drop zone | — | Adds image files (multi-file) | JPG, PNG, GIF stated |
| All / Portrait / Landscape | filter tabs | All | Scopes rotation to orientation subset | — |
| Per-thumbnail rotate icon (on hover) | button | — | Turns that image one step | — |
| Rotation Right / Left | radio/choice | — | Sets turn direction for selected files | Quarter turns |
| Rotate (primary) | button | — | Starts rotation job ("Rotating images...") | — |
| Reset all | link/button | — | Clears per-image rotations | — |

### Our current workflow — Scribbleminds `rotate-image` (hands-on verified via headless Chromium)

| Label | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Choose image | button (opens picker) + drag-and-drop zone ("or drag files here") | — | Adds the single source file; workspace unhides | accept: `.jpg,.jpeg,.jfif,.jpe,.png,.webp,.avif,.gif,.tif,.tiff,.heic,.heif,.bmp,.tga,.tpic` + matching MIME types; 1 file, 16 MB max (`JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file`) |
| Selection list + Clear selection | list + secondary button (hidden until a file is chosen) | — | Lists chosen file; clears it | — |
| Preview zoom toolbar (− / 100% / + / Fit) + file meta | buttons + text | 100% (Fit available) | Zooms the large file preview; meta shows `name (size)` | Steps 50/75/100/125/150/200% |
| Original image (photo preview) | image preview (`image-preview[data-mode="photo"]`) | — | Shows EXIF-corrected, downscaled preview; alt "Preview of the original image"; status "Loading…" then image | Animated input shows first displayed frame (downscaled preview path uses `edit: 'preview'`) |
| Rotation | select (`#field-angle`) | `90° clockwise` (value `90`); options `180°` (value `180`), `90° counterclockwise` (value `270`) | Sets the turn applied on Run | Required; invalid values rejected with "Check the image settings and try again." |
| Rotate image | primary submit button (`data-run`, disabled until a file is chosen) | — | Runs rotation locally, then shows result | Disabled with no file |
| Status (`data-status`, `role="status"`) | live text | — | Announces progress then "Your image is ready to download." | `aria-atomic` |
| Error (`data-error`, `role="alert"`) | live text | — | Shows `invalid / dimensions / sequence / encode / timeout / worker / settings` messages (see Errors) | Focusable summary |
| Result row ("Your result") | result list | — | One row: `<stem>-rotate.png · <bytes> · <W> × <H> px` + finished-image preview (alt "Preview of the finished image") + `Download image` link + `Share privately` button | Blob URL + `download` attribute; Share shown when ≤10 MB |
| Download image | link (button-styled, `download="<stem>-rotate.png"`) | — | Downloads the PNG blob | Verified filenames below |
| Share privately | secondary button (per result) | — | Opens private one-to-one share dialog ("Only the recipient signed in with the verified email you enter can open it") | Only when result ≤10 MB |
| Upload again | secondary button (workspace) | — | Reopens the picker to replace the file | Ignored while controls disabled |
| Clear selection / app-shell Reset tool | buttons | — | Clears files, previews, results; Reset returns focus to Choose image | — |

## Our workflow, step by step (Scribbleminds today — verified)

Verified hands-on 2026-12-10 with Playwright against `http://127.0.0.1:4321`:

1. **Landing / upload screen (public + app)** — Public page shows hero "Rotate image", marketing/features/FAQ/related-tools below the tool; app page shows the same workspace shell without marketing. Both serve HTTP 200. Drop zone with "Choose image" + "or drag files here" + formats note. `Choose image`/`Rotate image` start disabled until JS enables them. Screenshots: `ours-01-public-landing.png`, `ours-08-app-landing.png`.
2. **Configure screen** — After `setInputFiles(scene.png)`: workspace unhides, header `Rotate image` receives focus, preview stage shows the file (`scene.png (361 B)`), zoom toolbar (−/100%/+/Fit) works, "Original image" preview renders EXIF-corrected pixels, Rotation select defaults to `90° clockwise`, `Rotate image` enables. Screenshots: `ours-02-public-configured-scene.png`, `ours-05-oriented-exif-preview.png`, `ours-07-transparent-preview.png`.
3. **Processing state** — Clicking `Rotate image` runs the Magick WASM `rotate` edit locally (`image.rotate(Number(fields.angle)); image.resetPage();` in `src/tools/image/image-edits.ts`). No network upload (consistent with the "processes on your device" note). Status announces readiness; no separate spinner text was captured beyond the status live region.
4. **Result screen** — "Your result" section with one row per run:
   - `scene.png` (120×80) default 90° CW → `scene-rotate.png · 161 B · 80 × 120 px` (width/height swapped). Verified blob downloads as a real PNG (magic `89 50 4E 47…`), `suggestedFilename() === "scene-rotate.png"`. Screenshot: `ours-03-public-result-90cw.png`.
   - Same file with Rotation `180°` → same 120×80 geometry (verified visually; screenshot `ours-04-public-result-180.png`).
   - `oriented.jpg` (stored 48×24, EXIF upper-right) default 90° CW → `oriented-rotate.png · 142 B · 48 × 24 px`. This confirms EXIF is baked in before the chosen turn (stored 48×24 displays as 24×48; +90° CW → 48×24). Screenshot: `ours-06-oriented-result.png`.
   - `red-and-transparent.png` (48×24 RGBA) default 90° CW → `red-and-transparent-rotate.png · 118 B · 24 × 48 px`. Transparency is preserved (existing Playwright suite asserts alpha survives rotation; PNG output path uses lossless encode). Screenshot: `ours-07-transparent-preview.png`.
   - Each result shows a finished-image preview plus `Download image` (blob URL + `download` attribute, aria-label `Download image <filename>`) and `Share privately` (≤10 MB).
5. **Download behaviour** — Single-file download only (tool is `maxFiles: 1`, so no ZIP). Pattern: `<stem>-rotate.png` (`scene-rotate.png`, `oriented-rotate.png`, `red-and-transparent-rotate.png`). Format is always lossless 8-bit sRGB PNG; transparency kept; EXIF/location metadata stripped (per `colorNote` and definition copy). No format/quality/size prompts, no sign-in, no paywall, no credit wall. Download observed: **yes** (3 files, all real PNGs).
6. **Reset / add-more / start-over** — No multi-file add-more by design (single-file tool). `Upload again` replaces the file; `Clear selection` empties the selection; header Reset tool clears the workspace and focuses `Choose image`. Re-running after changing Rotation replaces the result row.
7. **Errors and limits** — Observed in source + partially verified:
   - Unsupported/corrupt file → "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
   - Over 4,096 px per side / 12.5 MP / animation over 48 frames / 12 M frame pixels → "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
   - Animated PNG/AVIF/HEIC sequence → "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported."
   - Encode/worker/timeout/settings failures → corresponding `imageMessages` strings; settings errors target the Rotation field (`field-angle-error`).
   - Limits listed in UI: 9 input families (JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA — SVG/PSD/DNG/CR2/ICO accepted by the conversion pairs but **not** by this editing tool), 1 file, 16 MB/file, 4,096 px/side, 12.5 MP, animations first-frame-only (GIF/WebP first displayed frame; TIFF first page; 8-bit RGB/RGBA TIFF only), 8-bit sRGB PNG output with metadata stripped.

## Gap analysis

### P0 (missing / broken)

1. **Single-file only vs benchmark batch rotation.** iLoveIMG handles multiple images at once with per-image turns and an All/Portrait/Landscape filter. Ours accepts exactly 1 file; a user straightening a 20-photo shoot must repeat the full upload → run → download loop 20 times. If batch stays out of scope, this is by design — but it is the largest functional gap vs the editing benchmark.
2. **No per-image quick-turn affordance.** iLoveIMG lets users hover a thumbnail and tap a rotate icon (plus a Right/Left choice) without opening a dropdown. Ours requires: select Rotation from a dropdown → scroll to `Rotate image` → run → inspect result. No one-click "turn left / turn right" from the preview.
3. **Fixed PNG-only output.** CloudConvert's generic pattern converts to any format with resolution/quality options. Ours always exports `<stem>-rotate.png` (lossless 8-bit sRGB). A user wanting a rotated JPG/WebP must open a second tool (PNG to JPG / Compress image). At minimum the result panel should link those continuations (currently only marketing sections do).

### P1 (usability)

1. **No pre-run outcome preview.** The Rotation select does not show what will happen (e.g. "120 × 80 → 80 × 120") until after Run. Quarter turns swap dimensions and 180° keeps them — the FAQ explains it, but the workspace never surfaces the expected output size next to the control. Users discover dimension changes only in the result row.
2. **Dropdown value/label mismatch can confuse.** The "90° counterclockwise" option carries value `270`. Technically correct (270° CW ≡ 90° CCW) and the FAQ explains it, but devtools/source readers and future API reuse must remember the mapping. The visible labels are fine; the underlying value naming deserves a comment or an explicit `ccw` alias in code.
3. **EXIF behaviour is invisible in the workspace.** EXIF orientation is applied automatically and metadata stripped, but the panel shows no "EXIF applied / removed" note. A user comparing our preview against a viewer that ignores EXIF may think we rotated the wrong way (e.g. `oriented.jpg` preview already upright before any turn).
4. **Result actions stop at Download + Share.** No "Open in Flip / Crop / Resize / PNG to JPG" continuation from the result row. iLoveIMG-style and CloudConvert-style flows both funnel into next steps (compress/edit/download/share); ours strands the rotated PNG unless the user navigates manually.

### P2 (polish)

1. **Fixed filename pattern, no rename.** Always `<stem>-rotate.png`; repeated rotations of the same source collide (`scene-rotate.png` overwritten via browser dedup numbering). No inline rename field.
2. **No free-angle or straighten control.** Only exact 90° multiples (by design — pixel-grid turns with zero blur). Users with slightly crooked horizons need Photo editor or an external tool; the limits copy could state this explicitly ("for crooked horizons, straightening is not supported — only quarter/half turns").
3. **Transparent-checker preview is subtle at small sizes.** 48×24 fixtures render the checkerboard correctly, but at thumbnail scale transparency vs white is hard to distinguish. A slightly larger minimum preview or an explicit "transparency kept" caption would help.
4. **No animated-output path.** GIF/WebP animations export only the first displayed frame as a still PNG. The limits copy discloses it, but the workspace gives no pre-run warning when an animation is loaded (user discovers it in the result).

## Intern implementation spec (original wording, buildable without re-reading the competitor)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts. Keep all existing limits (9 input families, 1 file, 16 MB, 4,096 px/side, 12.5 MP, first-frame/page only, PNG output) unless the item says to change them.

### Screens and states

1. **Empty state (no file)** — Keep current hero: "Choose image" + "or drag files here" + formats note. **Do now:** no change.
2. **File loaded (configured)** — Keep preview stage with zoom toolbar, file meta, "Original image" preview, Rotation select, and `Rotate image` primary button. **Do now:**
   - Add a live outcome hint under Rotation: "Output: {W} × {H} px" computed from the loaded image's decoded size — swap W/H when the select is a quarter turn, keep W/H for 180°. Update on file load and on select change. Text example: "Output: 80 × 120 px (width and height swap on quarter turns)". If dimensions are unknown (decode pending), show "Output size appears after the preview loads."
   - Add two secondary buttons beside the select: "Turn left" (sets select to `90° counterclockwise`) and "Turn right" (sets select to `90° clockwise`). They only change the select value and the outcome hint; they do not run the rotation. Keep the select as the single source of truth.
   - Add one EXIF note under the preview, shown only when the decoder applied an orientation tag: "Camera orientation applied automatically; the preview shows the upright image." When no tag was present, show nothing (avoid noise).
3. **Processing** — Keep `Rotate image` → status → "Your image is ready to download." **Do now:** disable the select + Turn left/right buttons while running (same disabled scope as today), announce "Rotating…" via the existing status region before the worker resolves.
4. **Result** — Keep "Your result" row (`<stem>-rotate.png · <bytes> · <W> × <H> px`, finished-image preview, `Download image`, conditional `Share privately`). **Do now:**
   - Append a continuation line under the result actions: "Next: Flip image · Crop image · Convert PNG to JPG" (plain links to `/app/flip-image/`, `/app/crop-image/`, `/app/png-to-jpg/`).
   - Keep the fixed `<stem>-rotate.png` filename; do not add rename in this pass.
5. **Reset / start-over** — Keep `Upload again`, `Clear selection`, and header Reset behaviour. **Do now:** after a successful run, if the user changes Rotation or replaces the file, clear the stale result row before the next run (if not already the case) and move focus to the status region on the new result.
6. **Error states** — Keep all current messages verbatim. **Do now:** add one pre-run warning (non-blocking, `role="status"`, not `role="alert"`) when the loaded file is an animation or multi-page TIFF: "Animations and multi-page TIFFs export the first frame or page only." Show it beside the outcome hint; the run still proceeds.

### Copy (original wording — do not copy competitor text)

- Outcome hint: "Output: 80 × 120 px" + helper "Quarter turns swap width and height; 180° keeps them."
- Turn buttons: "Turn left" (aria-label "Select 90 degrees counterclockwise"), "Turn right" (aria-label "Select 90 degrees clockwise").
- EXIF note: "Camera orientation applied automatically; the preview shows the upright image."
- Animation note: "Animations and multi-page TIFFs export the first frame or page only."
- Continuation line: "Next: Flip image · Crop image · Convert PNG to JPG".
- Empty-output-size fallback: "Output size appears after the preview loads."

### Responsive

- ≤640 px: stack Turn left/right buttons full-width under the select; outcome hint wraps without overflow; preview `max-height` stays ≤420 px; verify at 320 px width that the workspace grid, zoom toolbar, and result actions have no horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Keep the two-column settings+preview split only at ≥1024 px (existing rule); single column below.

### Keyboard / accessibility

- Rotation select remains a native `<select>` (Tab + arrows + Enter); Turn left/right are native `<button>`s that set `select.value` and dispatch `change`/`input` so the hint updates and screen readers announce the new selection.
- Outcome hint uses `aria-live="polite"`; EXIF/animation notes are plain text (not live) to avoid double announcements.
- Status (`role="status"`) and error (`role="alert"`) regions unchanged; `Rotate image` keeps `disabled` until a file is chosen; result links keep `Download image <filename>` accessible names; finished preview keeps "Preview of the finished image" alt.
- Focus order: file → preview (non-focusable) → Rotation → Turn left → Turn right → Rotate image → status → result links. Do not move focus on select change; on new result, focus the status region (existing `sr-heading tabindex="-1"` pattern).

### Edge cases

- `scene.png` 120×80: 90° CW or CCW → 80×120; 180° → 120×80. Outcome hint must match the downloaded PNG's actual dimensions.
- `oriented.jpg` (EXIF upper-right): preview shows the upright (EXIF-applied) image; EXIF note appears; 90° CW → 48×24 PNG. Never double-apply orientation (decoder applies once, `image.rotate()` turns the already-upright pixels).
- `red-and-transparent.png` (RGBA): quarter turns swap to 24×48 with alpha intact; checkerboard preview must remain visible; output stays 8-bit sRGB PNG.
- Animated GIF/WebP: animation note appears; output is the first displayed frame only, still PNG.
- Multi-page TIFF: first page only; animation note appears (same string).
- Oversize input (>4,096 px/side, >12.5 MP, >48 frames, >12 M frame pixels): Run blocked with the existing dimension/frame message; no result row rendered.
- Animated PNG/AVIF/HEIC sequence: existing sequence message; no result row.
- Re-run after changing angle: old result cleared, new row rendered, status re-announced.
- Share button hidden when result >10 MB (existing rule); Download always available.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/scene.png`, leave Rotation at `90° clockwise`: outcome hint reads "Output: 80 × 120 px"; `Rotate image` downloads `scene-rotate.png` (real PNG, 80×120).
- [ ] Switch Rotation to `180°`: hint reads "Output: 120 × 80 px"; re-run downloads the same filename with 120×80 dimensions.
- [ ] Switch Rotation to `90° counterclockwise`: hint reads "Output: 80 × 120 px"; download is 80×120.
- [ ] "Turn left" selects `90° counterclockwise` and updates the hint; "Turn right" selects `90° clockwise`; neither runs the job alone (keyboard: Tab to button, Enter activates, select value announced).
- [ ] Upload `tests/fixtures/image-tools/oriented.jpg`: EXIF note appears; preview shows the upright image; default run downloads `oriented-rotate.png` at 48×24 px.
- [ ] Upload `tests/fixtures/red-and-transparent.png`: run downloads `red-and-transparent-rotate.png` at 24×48 px with transparency preserved (transparent corner alpha 0, red area opaque).
- [ ] Upload an animated GIF/WebP (e.g. `motion.gif`): animation note appears; run exports a still PNG of the first displayed frame.
- [ ] Oversize image (>4,096 px side or >12.5 MP) shows the dimension/frame message and no result row; corrupt file shows the invalid-file message.
- [ ] Result row shows continuation links (Flip · Crop · PNG to JPG); `Share privately` appears for results ≤10 MB.
- [ ] 320 px viewport: no horizontal overflow through upload → select → turn buttons → run → download; touch targets ≥44 px.
- [ ] Keyboard-only full run (upload → select angle → run → download) completes with accurate status announcements and visible focus throughout.

## Evidence and blockers

- **Screenshots taken: 10** (all under `.scratch/workflow-audits/rotate-image/`):
  - `ours-01-public-landing.png` — public landing, empty state (Choose image + formats note + marketing).
  - `ours-02-public-configured-scene.png` — `scene.png` loaded: preview stage, meta, Rotation select, Original image preview.
  - `ours-03-public-result-90cw.png` (full page) — default 90° CW result row (`scene-rotate.png · 161 B · 80 × 120 px`).
  - `ours-04-public-result-180.png` — result after switching to 180°.
  - `ours-05-oriented-exif-preview.png` — `oriented.jpg` loaded (EXIF preview state).
  - `ours-06-oriented-result.png` (full page) — `oriented-rotate.png · 142 B · 48 × 24 px`.
  - `ours-07-transparent-preview.png` — `red-and-transparent.png` loaded.
  - `ours-08-app-landing.png` — `/app/rotate-image/` empty state (workspace shell only).
  - `competitor-01-cloudconvert-image-converter.png` — CloudConvert Image Converter landing (generic converter, no rotate controls).
  - `competitor-02-iloveimg-rotate.png` (full page) — iLoveIMG Rotate IMAGE landing (secondary benchmark).
  - Supporting HTML dumps (not screenshots): `ours-public-html.html`, `ours-app-html.html`, `competitor-image-converter-html.html`, `competitor-iloveimg-rotate-html.html`.
- **Competitor download observed: no.** CloudConvert has no 1:1 rotate page, so no rotation upload/convert/download was attempted (a generic format conversion would not test rotation). iLoveIMG landing content was fetched and screenshotted, but its workspace upload/rotate/download was not executed (no browser-attached session; multi-file upload + account/queue state would also need verification). Treat all competitor download, filename, ZIP, quota, and paywall claims as blocked.
- **Our download observed: yes.** Three real blob downloads via headless Chromium: `scene-rotate.png` (161 B, 80×120, PNG magic verified), `oriented-rotate.png` (142 B, 48×24), `red-and-transparent-rotate.png` (118 B, 24×48). Filenames from the `download` attribute; `suggestedFilename()` confirmed for `scene-rotate.png`.
- **Blockers / how to unblock:** (1) In-app browser unavailable (`browser.not_attached`) — re-run the click path from a browser-attached session to confirm focus order, live-region announcements, and zoom toolbar behaviour with assistive tech. (2) No CloudConvert rotate equivalent — nothing to unblock; keep `image-converter` as the documented closest URL. (3) iLoveIMG interactive flow unverified — optionally re-run upload → Right/Left → Rotate → download from a browser-attached guest session and amend the secondary-benchmark claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
