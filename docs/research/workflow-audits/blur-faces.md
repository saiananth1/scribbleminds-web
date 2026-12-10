# Workflow audit — blur-faces (Blur Faces, image)

- Slug: `blur-faces`
- Category: image editing (manual face-area blur group)
- Scribbleminds public route: `/image-tools/blur-faces/`
- Scribbleminds app route: `/app/blur-faces/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/image-converter` (fetched 2026-12-10; HTTP 200 via fetch reader). **No 1:1 blur equivalent exists on CloudConvert.** The catalog lists only format-to-format image converters plus generic resolution/quality/size options; there is no face-blur, region-blur, or redact page. All CloudConvert claims below describe that generic converter landing, not a blur workflow.
- Secondary reference (per brief, noted briefly only): iLoveIMG Blur face — `https://www.iloveimg.com/blur-face` (fetched 2026-12-10; static page only, no interaction).
- Fixture used: `tests/fixtures/image-tools/scene.png` (120×80 8-bit RGB PNG, 361 bytes; photo-like primary sample per brief) and `tests/fixtures/red-and-transparent.png` (109 bytes, for transparency behaviour where relevant). No real faces uploaded.
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.list` returned `connected: false`), so no live upload, click-through, or screenshots were possible on either site. Competitor steps below come from fetched static page content only; interactive workspace/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200), source code (`src/tools/image/edit-tools.ts`, `src/tools/image/image-edits.ts`, `src/tools/image/formats.ts`, `src/tools/definitions/blur-faces/definition.ts`), and the fetched public-page copy.

## Competitor workflow, step by step (CloudConvert Image Converter — generic, no blur equivalent)

Observed from the fetched page. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "Image Converter". Intro states the service converts image files online including PNG, JPG, GIF, WEBP and HEIC, with options for resolution, quality and file size. Two format selectors ("ANY to ANY") sit above a drop zone reading "Select your file to convert" / "or drop your file here" with a "Select File" button. Below is a catalog grid of per-format converters (3FR, ARW, AVIF, BMP, CR2/CR3, DNG, EPS, GIF, HEIC/HEIF, ICO, JPG/JPEG variants, PNG, PSD/PSB, RAW families, TGA, TIF/TIFF, WEBP, and others).
2. **Configure screen.** NOT a blur workflow. Page copy only promises generic per-conversion controls (resolution, quality, file size). No region selector, no click-to-place preview, no blur-strength slider, no face-detection toggle exists anywhere in the fetched copy. There is nothing to configure for blurring because the tool does not offer it.
3. **Processing state.** Not observed. Generic converter flow implies an upload → convert → download sequence, but no spinner, progress, or queue labels were captured for this audit.
4. **Result screen.** Not observed interactively. No blur result screen exists. The generic converter advertises a converted-file download; blur-specific result actions (preview blurred faces, adjust-and-retry, per-face toggles) do not exist on CloudConvert.
5. **Download behaviour.** NOT observed (blocked — see below). No file was uploaded and no Download action was executed. Filename, format, size prompts, ZIP-vs-single behaviour, and any sign-in or credit prompts are unverified for the generic converter and inapplicable to blur.
6. **Reset / add-more / start-over.** Not observed. The generic landing supports dropping a file and picking formats; blur-specific reset/add-face/start-over controls do not exist.
7. **Errors and limits.** Not observed interactively. No blur-relevant limits (face count, detection confidence, min face size) exist to record. Generic converter quotas/pricing were not evaluated in this audit.

**Secondary note — iLoveIMG Blur face (static fetch only, not the assigned competitor):** heading "Blur face" with sub-copy about anonymizing faces via automatic multi-face blur or manual sections. Upload row offers "Select images", computer upload, Google Drive, Dropbox, and drag-and-drop. Option tabs list "Automatic detection" vs "Customised detection", sensitivity choices "Recommended" / "Low detection" / "High detection", an "Add blur area" action, a reference-portrait upload ("Add a clear image of the face that you want to anonymize", "Add portrait"), and per-face "Blur this face" / "Exclude this face" toggles. None of this was clicked; workspace, processing, download, and paywall behaviour are unverified. Included only to show the pattern gap CloudConvert leaves: iLoveIMG pairs auto-detection with manual areas, while Scribbleminds is manual-only (see gaps).

## Competitor control inventory

CloudConvert image-converter page (static evidence only; "unverified" = named in copy, not clicked):

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "ANY to ANY" format selectors | Dropdowns | Any image format | Choose conversion direction (observed as labels; not operated) |
| "Select your file to convert" / "Select File" | Button | — | Opens file picker (unverified — not clicked) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified) |
| Format catalog links (PNG, JPG, GIF, WEBP, HEIC, DNG, PSD, …) | Link grid | ~51 image formats | Open per-format converter pages (observed as links; targets not opened) |
| Resolution / quality / file-size options | Per-conversion controls (per intro copy) | Varies by output | Tune generic output (unverified; no blur relevance) |
| Region / blur-area selector | — | — | **Does not exist** (gap confirmed by absence in fetched copy) |
| Blur-strength control | — | — | **Does not exist** |
| Face-detection toggle | — | — | **Does not exist** |

## Our current workflow, step by step

Verified via dev-server HTML + source + fetched public copy (not visually verified).

1. **Landing (`/image-tools/blur-faces/`).** Hero drop zone with "Choose image" and "or drag files here". Accepted-formats line: "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file". Marketing subtitle: hide faces, plates, or badges with region placement plus adjustable strength, processed in-browser. Trust bullets: 100% client-side, click-to-place preview + 1%–100% strength, free with no account. Feature cards, 4-step how-to ("Select or drag…; set Area width/height then tap the preview — or edit Left/Top edge — to cover the face; pick Blur strength 1–100% (75% default) and press Blur faces; verify preview, download PNG, repeat with the downloaded file for more faces"), 6 FAQs (positioning, strength vs legibility, multi-face re-upload loop, no AI detection, formats + EXIF stripping, free/safe), related-tool links (Crop, Watermark, Photo Editor, Compress, Resize, PNG to JPG). `<noscript>`-style JS requirement applies per shared workspace.
2. **Upload.** "Choose image" file picker plus drag-and-drop (single file; `basicInputs` = jpg, png, webp, avif, gif, tiff, heic, bmp, tga). Stated caps: 16 MB per file, 4,096 px per side, 12.5 MP total; animated inputs use the first displayed GIF/WebP frame or first TIFF page; still HEIC and 8-bit RGB TIFF only (per definition FAQ + `limitsNote`/`frameNote`/`colorNote`). Oversize/unsupported input is rejected with a settings/limit error (exact strings live in the shared image workspace; not re-quoted here — see spec item 5).
3. **Configure / workspace.** Five numeric fields (from `edit-tools.ts` blur-faces entry): "Left edge (%)" 0–99 default 0; "Top edge (%)" 0–99 default 0; "Area width (%)" 1–100 default 50; "Area height (%)" 1–100 default 50; "Blur strength (%)" 1–100 default 75. `region: true` enables the region preview (`imagePreview: 'region'`): a live preview draws the selection box over the picture; clicking/tapping the face recenters the box and updates Left/Top while clamping left+width and top+height to ≤ 100% (per FAQ). Primary action "Blur faces" (label per how-to copy) runs the job locally.
4. **Processing.** Runs fully client-side: `blurArea` in `image-edits.ts` crops the percentage rectangle to a patch, applies Gaussian blur with radius scaled to the smaller box side (`0.05 + amount × 0.7`, clamped 1–100), and composites the patch back at its origin. Busy/status announcement pattern follows the shared image workspace (exact spinner text unverified — see spec item 5).
5. **Result.** Blurred image preview for verification plus a PNG download at original dimensions (all non-compress edits encode to PNG via `encode(image, 'png')`; 8-bit sRGB with camera/GPS EXIF removed per copy). Multi-face loop: each run blurs exactly one rectangle; covering another face means downloading the PNG and loading it back in for a fresh box. If the result is ≤ 10 MB, the "Share privately" recipient-locked share path is available (per marketing card; guest flow requires sign-in to create the link, consistent with the shared workspace).
6. **Reset / add-more / start-over.** Single-file tool: loading a new image replaces the current one; per shared workspace there is a clear/reset path (exact button labels unverified in this session — confirm in browser before implementing spec item 5). No multi-image batch (contrast `bulk-resize-images` fileCount 10) and no "add another blur box in the same run".
7. **Errors and limits (source-derived).** Rectangle validation: left/top 0–99 integers, width/height 1–100 integers, left+width and top+height ≤ 100 else `rectangle` error. Strength must be an integer 1–100 else `settings` error. Stated limits appended to every edit tool: 4,096 px/side + 12.5 MP cap, first-frame/page rule, 8-bit RGB TIFF rule, color/EXIF note ("Exports save as 8-bit sRGB PNGs with … EXIF metadata removed"), plus the blur-specific caution "You select each face manually. Check the download before sharing, since some details may remain recognizable."
8. **Transparency note (fixture reasoning, not executed).** `red-and-transparent.png` path: blur composites an opaque blurred patch over the selected rectangle; outside the box, alpha is preserved through the PNG encode. A box overlapping a transparent edge would composite blurred RGBA including transparency — verify visually once the browser is available (spec item 4).

## Gap analysis

P0 (missing/broken vs the competitor flow):
- P0-1 No true competitor baseline to close against — CloudConvert has no blur tool, so parity cannot be defined by this audit. Treat iLoveIMG's pattern (auto-detect + manual areas + per-face include/exclude) as the aspirational bar, but do NOT build auto-detection in this pass: it would require a face-detection model/API and contradicts the current privacy story ("no cloud face-detection APIs", all-local). If scope stays manual-only, say so earlier in the workspace (spec item 1).
- P0-2 Single rectangle per run with a re-upload loop is the largest workflow gap. iLoveIMG blurs multiple faces in one shot with per-face toggles; we require download → reload → reposition per face, which degrades quality planning (each cycle re-encodes) and loses prior box positions. Multi-box in one run needs its own design (box list state, per-box preview, single composite pass) — evaluate, do not build, in this pass (spec item 2).

P1 (usability):
- P1-1 No pixel readout or size guard on tiny boxes. At 1% strength on a small box the blur radius bottoms out at 1.0 and may leave a face identifiable; the FAQ warns to "raise the percentage", but the workspace does not show computed box pixels or warn when the box is very small. Add a hint line (spec item 3).
- P1-2 Click-to-place discoverability. The core interaction (tap the face to recenter) is described in marketing/FAQ/how-to but its affordance inside the workspace (cursor, hint text over the preview, keyboard equivalent) was unverifiable here and is easy to miss. Make it explicit in-workspace (spec item 1).
- P1-3 Strength has no live visual scaling cue. Users pick 1–100% blind, run, then inspect. A before-run estimate ("higher = less recognizable") plus the existing verify-Download step is the minimum; live preview is a larger project — keep as evaluate-only (spec item 2).

P2 (polish):
- P2-1 Result filename/extension behaviour unverified (assumed PNG per engine; confirm `blur-faces.png` vs input-stem naming and whether repeated downloads collide) — verify in browser (spec item 4).
- P2-2 No pixelate/blackout alternative. Blur softens rather than blacks out (FAQ is honest about this); iLoveIMG-style pixelate or solid-box mode would be a separate edit mode, not this spec.
- P2-3 Transparency edge: box overlapping transparent pixels composites blurred translucency — acceptable, but call it out in tests (spec item 4).

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use. No auto-detection, no multi-box, no live preview in this pass.

1. **In-workspace manual-only disclosure + click hint (P0-1, P1-2).**
   - Where: blur-faces workspace intro/guide area (both routes), sourced from `src/tools/definitions/blur-faces/definition.ts` guide/limits.
   - What: above the preview, render two lines of original copy. Line 1 (scope): "You place each blur box by hand — this tool does not find faces for you." Line 2 (action): "Set the box size, then select the face in the preview to center the box on it."
   - States: static text, always visible once an image is loaded; hidden pre-upload (drop zone hint stays as-is).
   - Edge cases: touch devices — "select" covers tap; keep existing Left/Top numeric fields as the non-pointer path.
   - A11y: plain text associated with the preview via `aria-describedby`, not a live region.

2. **Multi-face / live-preview evaluation note (P0-2, P1-3 — evaluate, do NOT build).**
   - Do NOT add multiple boxes, per-face lists, pixelate mode, or live strength preview in this pass. The re-upload loop stays the documented path. If product later wants one-shot multi-face, it needs: box-list state (add/remove/select), per-box handles in the region preview, one composite pass over all boxes, and strength applied per box or globally — flag as out of scope with its own design and tests.

3. **Box-size + strength guard hint (P1-1).**
   - Where: blur-faces workspace, under the "Blur strength (%)" field; compute from image dimensions × percentage fields (same math as `rectangle()` in `image-edits.ts`: x/y floor, far edges ceil).
   - What: render "Blur covers about W × H px at these settings." plus conditional caution when min(W,H) < 24 px OR strength < 25: "Small or light blurs can stay recognizable — enlarge the box or raise the strength, then check the download at full size." Original wording; do not moralize beyond legibility.
   - States: updates on any field/image change; hidden until an image is loaded. Never blocks Run.
   - Edge cases: GIF/WebP/TIFF first-frame dimensions are the source of truth (match engine); rounding must mirror `rectangle()` so the hint never disagrees with the output by more than 1 px.
   - A11y: `aria-describedby` on the strength input pointing at the hint; hint container `role="status"` only if it changes the caution visibility, else plain text.

4. **Edge cases to cover in tests (needs a browser session).**
   - `scene.png` (120×80): default box (left 0, top 0, 50×50% → ≈60×40 px) at strength 75 blurs the top-left quadrant; output is PNG at 120×80; pixels outside the box are byte-comparable to a same-settings PNG encode of the input (or perceptually identical — pick one and record which).
   - left+width > 100 (e.g. left 80 + width 50) → exact `rectangle` error and no download row.
   - Strength 1 vs 100 on the same box produce visibly different outputs (hashes differ).
   - `red-and-transparent.png`: blur a corner overlapping transparency → alpha outside the box preserved; record behaviour inside the box as observed (do not assert a specific blend until first browser run pins it).
   - 16 MB / 4,096 px / 12.5 MP rejections show the shared image-workspace exact strings; animated GIF input blurs its first frame only.
   - Filenames: record actual download name(s) for fresh vs repeated runs and whether a second run overwrites the first in the Downloads list.

5. **Responsive / keyboard / a11y (verify — blocked this session, confirm before closing).**
   - Verify at 360 px width: all five numeric fields usable without horizontal scroll; preview + box outline visible; primary action reachable.
   - Keyboard: every field operable by keyboard; click-to-place must have a keyboard equivalent (Left/Top/width/height fields already are — confirm focus order and that arrow-key stepping fires the same clamp logic as clicks).
   - Focus: after Run, focus lands on the status/result heading; after image removal, focus returns to the drop zone control.
   - Live regions: status via `role="status"`, errors via `role="alert"`; box-recenter announcements (if any) must not spam the live region on every pointermove — announce on commit only.
   - Exact error strings for oversize/unsupported/encrypted inputs: copy from the shared image workspace source at implementation time and assert exact matches in tests (they were intentionally not re-quoted here to avoid drift).

## Acceptance checklist

- [ ] Uploading `scene.png` and running with defaults downloads a PNG at 120×80 with the top-left ≈60×40 px region blurred and the remainder sharp.
- [ ] All five fields enforce integer ranges (left/top 0–99, width/height 1–100, strength 1–100); out-of-range or left+width/top+height > 100 shows the exact engine error and produces no download.
- [ ] In-workspace copy states manual-only placement and the select-to-center hint (spec item 1) on both routes.
- [ ] Box-size hint shows "about W × H px" and the recognizability caution appears exactly when min(W,H) < 24 px or strength < 25 (spec item 3).
- [ ] Multi-face path works by downloading the PNG and re-uploading it; second box applies over the first result without errors.
- [ ] `red-and-transparent.png` run preserves transparency outside the box; behaviour recorded, no crash.
- [ ] Oversize (>16 MB), oversized-dimension (>4,096 px side or >12.5 MP), and animated-first-frame cases behave per the shared image-workspace strings.
- [ ] Keyboard-only run (fields → Run → Download) succeeds; focus and live-region behaviour per spec item 5; usable at 360 px.
- [ ] No image bytes leave the device during blur (only Share-private flows hit the network, and only on click).
- [ ] No CloudConvert/iLoveIMG copy, artwork, or layout reproduced; control labels only where short and functional.

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.list` → `connected: false`), so landing/upload/configure/processing/result screens could not be captured on either site. No screenshot files exist under `.scratch/workflow-audits/blur-faces/` (directory created; empty). Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** No file was uploaded to CloudConvert (which has no blur tool) or iLoveIMG, and no Download action was executed; filenames, formats, sizes, ZIP behaviour, and any login/paywall/credit prompts are unknown. All competitor claims above come from static page copy only and paraphrase it.
- Blockers: (1) in-app browser unavailable — full click-through (upload `scene.png`, position box, run, Download) blocked on both sites; (2) CloudConvert has no 1:1 blur page, so step-by-step parity is structurally impossible — the generic `image-converter` page was used per the brief and its URL recorded; (3) iLoveIMG Blur face was fetch-read only (no interaction, no account) — its workspace/download/limit claims are unverified; never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source files read (`edit-tools.ts` blur-faces field table, `image-edits.ts` `rectangle`/`blurArea`/`editImage`, `formats.ts` `basicInputs`/`maxDimension`/`limitsNote`, `definition.ts` marketing/how-to/FAQ); fixture stats verified (`scene.png` 120×80 RGB 361 bytes; `red-and-transparent.png` 109 bytes).
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Add blur area", "Blur this face") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): The assigned competitor has no 1:1 blur page, so step-by-step competitor parity is not applicable beyond the generic converter pattern (a secondary editor was consulted fetch-only). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
