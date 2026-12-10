# Workflow audit — watermark-image (Watermark Image, image)

- Slug: `watermark-image`
- Category: image (editing tools group)
- Scribbleminds public route: `/image-tools/watermark-image/`
- Scribbleminds app route: `/app/watermark-image/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/image-converter` (fetched 2026-12-10; HTTP 200 via fetch reader). No 1:1 equivalent exists: `https://cloudconvert.com/watermark-image` returns 404. Secondary pattern note only: iLoveIMG `https://www.iloveimg.com/watermark-image` (fetched 2026-12-10; static copy only).
- Fixture used: `tests/fixtures/image-tools/scene.png` (120×80 photo-like sample, 361 bytes; intended primary upload) and `tests/fixtures/red-and-transparent.png` (intended transparency check). Neither was uploaded — see Method note.
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.open` → `[browser.not_attached]`), so no live upload, click-through, download, or screenshots were possible on either site. Competitor steps below come from fetched static page content only; interactive workspace/download behaviour is marked unverified. Our-app steps come from dev-server HTML (both routes returned HTTP 200 via fetch), source code (`src/tools/image/edit-tools.ts`, `src/tools/image/image-edits.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/formats.ts`, `src/tools/browser-workflow.ts`, `src/tools/definitions/watermark-image/definition.ts`, `processor.ts`), and the Playwright spec (`tests/image-tools.spec.ts`, watermark test at lines 244–255).

## Competitor workflow, step by step (CloudConvert image converter)

Observed from fetched static content only. Short labels quoted; descriptive copy paraphrased. CloudConvert offers format conversion, not watermarking — there is no text-overlay step anywhere in this flow.

1. **Landing / upload screen.** Heading "Image Converter". Sub-copy says the service converts image files online and names supported inputs (PNG, JPG, GIF, WEBP, HEIC among others), with options for resolution, quality, and file size. Two format pickers read "ANY to ANY". Central drop target reads "Select your file to convert" / "or drop your file here" with a "Select File" button. Below, a long "Available converters" catalog lists every supported input family (3FR, ARW, AVIF, BMP, CR2, CR3, DNG, EPS, GIF, HEIC, ICO, JPG, PNG, PSD, TGA, TIFF, WEBP, and dozens more RAW/container types), each linking to a dedicated converter page. No watermark, text, placement, opacity, or overlay control appears on this page.
2. **1:1-equivalent check.** Navigating to `/watermark-image` on the same host returns HTTP 404 ("non 2xx status code"). Spot-checking a single-format converter (`/png-converter`, fetched same day) shows only "Convert from PNG" / "Convert to PNG" format pickers — again no watermark step. Conclusion: CloudConvert has no dedicated watermark page; `image-converter` is the closest available reference, and it does not cover this job.
3. **Configure screen.** Not observed interactively. Static copy advertises conversion options (resolution, quality, file size) but no watermark-specific settings were captured. Actual option widgets, defaults, and validation are unverified.
4. **Processing state.** Not observed. No spinner, progress, or queue labels captured.
5. **Result screen.** Not observed interactively. No result preview, file list, or follow-up actions captured.
6. **Download behaviour.** NOT observed (blocked — see below). Advertised only as generic conversion download. Actual filename, format choice, size prompts, ZIP-vs-single behaviour, and any credit/login gating are unverified for this task.
7. **Reset / add-more / start-over.** Not observed. No "add more", "convert more", or "start over" control captured.
8. **Errors and limits.** Not observed interactively. No per-file size, quota, or error strings captured from the fetched copy.

### iLoveIMG Watermark IMAGE — secondary pattern note (not the assigned competitor)

Included briefly because `docs/research/tool-sources.md` names iLoveIMG/ImageResizer as the editing-suite benchmark. Static copy only, not clicked:

- Landing heading "Watermark IMAGE" with sub-copy about stamping images or text over images at once. Upload entry: "Select images" button plus "Upload from computer", Drive/Dropbox pickers, and "or drop images here".
- Two watermark modes: "Add image" (logo stamp) and "Add text" (with a "Write your text here" field). Text controls listed: font family choices (Arial, Impact, Verdana, Courier, Comic, Times, Lohit variants, and similar), "Font Size", "Font color", "Background color", "Font shadow", and "Opacity". Image mode warns when the stamp is smaller than the base ("will look pixelated") or is auto-shrunk to keep proportion.
- Primary action labelled "Watermark images". Processing copy includes "Uploading file 0 of 0", "Time left / Upload speed", "Uploaded", and "Stamping images...". Result/download behaviour, filenames, and any login/paywall were not observed.

## Competitor control inventory

CloudConvert `image-converter` (static-page evidence only; "unverified" = named in copy but not clicked):

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| Source format picker ("ANY") | Dropdown/button | ANY + full catalog | Selects input family (unverified — not clicked) |
| Target format picker ("ANY") | Dropdown/button | ANY + full catalog | Selects output family (unverified) |
| "Select File" | Button (landing) | — | Opens file picker (unverified) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped file (unverified) |
| Per-format converter links (e.g. "PNG to JPG", "HEIC to PNG") | Link catalog | Dozens of pairs | Navigates to dedicated converter (observed as links; destinations not walked) |
| Conversion options (resolution / quality / file size, per sub-copy) | Options panel | — | Tunes output (unverified; no widgets captured) |
| Watermark / text overlay controls | — | — | **None exist on this page (observed absence).** |

iLoveIMG pattern (static copy only, for scope contrast):

| Control | Type | Notes |
|---|---|---|
| "Select images" / Drive / Dropbox / drop zone | Upload entry | Multi-image wording ("Stamp images … at once") |
| "Add image" vs "Add text" | Mode tabs | We offer text mode only |
| "Write your text here" | Text field | Comparable to our Watermark text |
| Font family list | Dropdown | We fix bold sans-serif (no font picker) |
| "Font Size", "Font color", "Background color", "Font shadow", "Opacity" | Styling controls | We offer size %, white/black ink with auto contrasting outline, opacity % — no background/shadow pickers |
| "Watermark images" | Primary action | Comparable to our "Watermark image" |
| Drag-to-position stamp on canvas | Canvas interaction | We offer Top/Center/Bottom anchor only, no free drag or rotation |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live click-through in this session).

1. **Landing (public `/image-tools/watermark-image/`).** Hero workspace with "Source image" group: "Choose image" button, "or drag files here" hint, and limits line "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file". Below the workspace: original marketing copy (readable-text-in-seconds up to 100 characters with contrasting outline; placement/scale/opacity; on-device privacy with EXIF strip; transparency-safe PNG export; no-plugins; instant download or recipient-only Share), a 4-step how-to (pick/drop ≤16 MB → type text + Top/Center/Bottom + White/Black → tune Text size % + opacity % → "Watermark image" → preview + download PNG or share link), 6 FAQs, related-tool links (Photo Editor, Compress Image, PNG to JPG, Watermark PDF), and guides. `<noscript>`-style fallback text is part of the shared shell ("Enable JavaScript" pattern per sibling audits).
2. **App (`/app/watermark-image/`).** Same tool workspace inside the app shell (left rail, slim header, Reset tool button); marketing/how-to/FAQ sections are omitted on the app route. Share dialog copy ("Share this result" / recipient-only expiring link) is present in the shell.
3. **Upload.** Single-file picker (`accept` built from `basicInputs`: jpg, png, webp, avif, gif, tiff, heic, bmp, tga) plus drag-and-drop onto the zone. Validation is generic (`browser-workflow.ts` `selectFiles`): wrong type → wrong-type message naming accepted formats; empty file → empty-file message; over 16 MB → file-too-large message; combined-total guard for multi-file tools (not reachable here, maxFiles 1). On success the file row shows "`<name>` · `<size>`" and the photo preview dispatches `image-selection` (original preview, `imagePreview: 'photo'`).
4. **Configure.** Five labelled controls (exact labels from `edit-tools.ts`):
   - "Watermark text" — text input, required, maxLength 100. Empty/whitespace-only at run time → `settings` error ("Check the image settings and try again.") via `overlayText` (throws when trimmed text is empty and `watermark=true`).
   - "Text placement" — select, default `bottom`, options Top / Center / Bottom. Anchors the stamp with a 4%-of-shorter-side edge margin; Center vertically centers the text band.
   - "Text color" — select, default `white`, options White / Black. White ink gets a black outline and vice versa (contrasting stroke, `lineWidth ≈ 11%` of font size, round joins) so text stays legible on light and dark areas.
   - "Text size (%)" — number input, min 3, max 40, default 12. Hint: "Measured as a percentage of the shorter image side." Non-integer or out-of-range → `settings` error. Oversized phrases are squeezed horizontally to fit (`fillText`/`strokeText` with `maxWidth = width - 1`).
   - "Watermark opacity (%)" — number input, min 10, max 100, default 50. Same integer/range validation → `settings` error.
   - Guide line above the form: "Enter your watermark text, then choose where and how prominently it appears."
5. **Processing.** Primary button "Watermark image" (action = title). Clicking runs entirely in-browser: ImageMagick WASM decode → canvas text-layer render (bold sans-serif at `floor(min(w,h) × size%)`, centered, alpha = opacity/100) → composite `Over` at `(margin, y)` → PNG encode. UI shows busy/processing state per the shared workflow ("This tool processes files on your device."; controls disabled while running). Failure strings from `imageMessages`: invalid file, dimension/frame limits, animation-sequence rejection, encode failure, timeout, worker start failure, settings/rectangle errors. Animated GIF/WebP use the first displayed frame (frameNote); multi-page TIFF uses page one; animated PNG/AVIF or HEIC sequences are rejected with guidance; 8-bit RGB/RGBA TIFF only; EXIF orientation applied pre-export.
6. **Result.** Status "Your image is ready to download." plus a result row: link "Download image `<source>-watermark.png`" (e.g. Playwright asserts `scene-watermark.png` for `scene.png`; `aria-label` = "Download image `<filename>`"), human-readable byte size, dimensions caption, and a finished-image preview (`alt` "Preview of the finished image"). If the PNG is ≤ 10 MB, a "Share privately" button opens the recipient-verified expiring-link dialog (guest sees sign-in prompt; creating the link requires sign-in).
7. **Reset / start-over.** Shared workspace controls: file-list "Clear selection" (empties files/results/errors) and app-header "Reset tool". Changing the file selection clears prior results. No multi-file "add more" (single-file tool); no "watermark again with same settings" shortcut beyond re-clicking the primary button.
8. **Errors and limits (exact source strings).** Processor messages: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." / "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." / "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported." / "The requested image could not be encoded. Try a smaller image or another output format." / "Processing took too long on this device. Try a smaller image or fewer frames." / "The image processor could not start. Reload the page or try a current browser." / "Check the image settings and try again." Stated limits: 1 file, 16 MB per file, 4,096 px per side, 12.5 MP max, animations ≤ 48 frames / 12 M pixels across full-size frames; exports are 8-bit sRGB PNG with transparency preserved and metadata stripped; "The text becomes part of the exported PNG." EXIF camera/GPS tags are removed; sideways camera shots are auto-oriented.

## Gap analysis

P0 (missing or broken vs the watermark job):

- P0-1 No logo/image watermark mode. iLoveIMG offers "Add image" stamping alongside "Add text"; we accept a source image plus typed text only, with no second-file logo input, no scale/opacity for a logo layer, and no placement for it. Users needing a brand-mark overlay have no path in this tool.
- P0-2 Single horizontal anchor line only. We offer Top / Center / Bottom anchoring with auto margins; there is no free drag-to-position, no corner presets (top-left/top-right/bottom-left/bottom-right), no rotation/diagonal text, and no multi-line or repeated tiling. Long marks on wide images can look unbalanced; diagonal draft-style stamps are impossible.
- P0-3 Single-file only. iLoveIMG wording implies batch stamping ("images … at once"); bulk-resize precedent exists in our catalog but watermark accepts 1 file. Stamping an event album means repeating the full flow per file.

P1 (usability):

- P1-1 No live positioned preview before running. The photo preview shows the source; the watermarked composite only appears after clicking "Watermark image". Users must guess size/opacity/placement, run, inspect, and re-run. A live canvas preview (or at minimum a placement diagram) would cut trial runs.
- P1-2 No font or emphasis choice. Fixed bold sans-serif with auto contrasting outline is legible but inflexible: no serif/mono/script, no weight toggle, no letter-spacing, no outline-thickness control. Mixed-script text (Latin + non-Latin) gets no special-font fallback messaging as iLoveIMG does.
- P1-3 Output is PNG-only with a fixed suffix. No JPG/WebP choice for photo deliverables that must stay small; `scene.png` → `scene-watermark.png` always. Users targeting upload ceilings must chain into Compress/Convert tools manually.
- P1-4 Empty-text failure surfaces only at run time. The field is required but the primary button stays enabled; clicking with blank text yields the generic "Check the image settings…" error rather than an inline "Enter watermark text" message and disabled action.

P2 (polish):

- P2-1 Repeated downloads overwrite by default (`scene-watermark.png` each run); no rename affordance and no run-to-run setting memory signal.
- P2-2 Tiny-source legibility floor: at Text size 3% on a 120×80 fixture the stamp is only a few pixels tall and the contrasting outline dominates — expected, but the page never warns that very small sizes on very small images may be unreadable.
- P2-3 Transparency + white-ink edge case is unflagged: white text with black outline over a transparent checker/alpha area composites fine, but users stamping near-transparent PNG edges get no guidance on which ink reads better (preview is the only signal).
- P2-4 No continue path after result ("Open in Compress / Crop / Convert to JPG") even though the marketing copy explicitly suggests pairing with cropping, compression, or JPG conversion.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy CloudConvert or iLoveIMG text, artwork, or layout — all wording below is original and ready to use.

1. **Inline empty-text validation (P1-4, smallest fix).**
   - Where: watermark form definition + shared `markOption` path (`browser-workflow.ts`); fields stay `text` maxLength 100, required.
   - What: when "Watermark text" trims to empty on input or on "Watermark image" click, show inline error under the field: "Enter watermark text up to 100 characters." Set `aria-invalid="true"` on the input and move focus to it; do not run the processor. Clear the message on next non-empty input. Keep the generic `settings` error as a fallback for out-of-range numbers.
   - Edge cases: 100 spaces → treated as empty; 101+ chars → hard-cap at 100 with counter "N / 100"; pasted newlines → trim/collapse to a single line (tool renders one line only — state that in the hint: "Single line, up to 100 characters.").
   - Tests: empty → inline message, no result row; 100-char input → runs; 101-char paste → capped at 100.

2. **Result continue links (P2-4, docs-level).**
   - Where: `showResults` branch for watermark (both routes).
   - What: under the Download row render "Next steps:" followed by links "Compress image", "Crop image", "Convert PNG to JPG" pointing at the matching route prefix of the current page (`/image-tools/…` on public, `/app/…` in app). Original wording: "Need a smaller file or a different crop? Compress, crop, or convert the watermarked PNG next." Links are plain navigation (no blob handoff — note in code comments).
   - Edge cases: links must not appear when there is no result; Share button behaviour unchanged.

3. **Live placement preview (P1-1, evaluate then build).**
   - Where: existing `imagePreview: 'photo'` preview area; no new routes.
   - What (proposal, not yet built): overlay the configured text on the source preview canvas on every field change (debounced ~150 ms), reusing the same font/outline/alpha math as `overlayText` but at display scale. Add a visually-hidden status "Preview updated." only on placement/size/opacity changes (not on each keystroke) to avoid live-region chatter.
   - If live render is too costly this pass: add a static placement diagram (three-line thumbnail showing Top/Center/Bottom bands) with `alt=""` plus visible caption "Preview shows placement after you select Watermark image." Either way, keep "Watermark image" as the explicit commit action.
   - Responsive: preview canvas max-width 100%, height auto; controls stack below preview under 480 px. Keyboard: all five controls natively focusable; placement/color selects operable via arrows; number inputs support arrow-step. Touch targets ≥ 44 px.

4. **Output-format note + filename stability (P1-3/P2-1, docs-only this pass).**
   - Do NOT add JPG/WebP output in this pass. Instead, in limitations add: "Exports a lossless PNG named `<source>-watermark.png`. For a smaller photo file, continue in Compress Image or convert the result to JPG." Keep the fixed suffix so the Playwright assertion (`scene-watermark.png`) stays green.
   - Edge cases: source without extension, dotted names (`my.photo.png` → `my.photo-watermark.png`); confirm existing helper handles them — if not, file a follow-up rather than renaming here.

5. **Out-of-scope parity items (explicitly NOT building).**
   - Logo/image upload stamping (P0-1), free-drag/diagonal/tiled text (P0-2), batch watermarking (P0-3), and font-family pickers (P1-2) are new features with new parsers, gestures, and tests — not part of this spec. Keep the FAQ answer that states "single horizontal line of text up to 100 characters" so scope is honest.

6. **Responsive / keyboard / a11y (verify).**
   - Verify at 320–360 px: no horizontal scroll (`document.documentElement.scrollWidth <= window.innerWidth` pattern from the crop test); number inputs usable with touch keyboards (`inputmode="numeric"`); labels programmatically associated (`getByLabel` patterns in the spec must keep passing: "Watermark text", "Text placement", "Text color", "Text size (%)", "Watermark opacity (%)").
   - Contrast: white-ink/black-outline and black-ink/white-outline swatches in the color select must meet non-text-contrast guidance for the control itself; error text uses `role="alert"`, status uses `role="status"`.
   - Focus: after a successful run move focus to the result heading/link; after Clear/Reset return focus to "Choose image".

7. **Edge cases to cover in tests.**
   - `scene.png` + text "Scribbleminds", opacity 100, placement center → `scene-watermark.png` differs from source in the text band but corner pixel (10,10) is unchanged (mirrors existing spec).
   - `red-and-transparent.png` + white ink at 50% → output keeps alpha (transparent stays transparent outside the stamp) and dimensions match source.
   - Empty text → inline message (item 1), no download row.
   - Text size 3 and 40, opacity 10 and 100 → all run; size 2/41, opacity 9/101 → `settings` error path.
   - 16 MB + 1 byte file → file-too-large message; second file added → max-files message; encrypted/unsupported (e.g. `.pdf` renamed `.png`) → invalid-file message.

## Acceptance checklist

- [ ] Uploading `tests/fixtures/image-tools/scene.png`, entering text, and clicking "Watermark image" downloads `scene-watermark.png` (PNG, same dimensions as source) whose text band differs from the source while an unstamped corner pixel is unchanged.
- [ ] Watermarking `tests/fixtures/red-and-transparent.png` preserves transparency outside the stamp and keeps source dimensions.
- [ ] "Watermark text" is required: empty input shows exactly "Enter watermark text up to 100 characters.", focuses the field, and produces no result row.
- [ ] "Text placement" offers Top / Center / Bottom (default Bottom); "Text color" offers White / Black (default White); "Text size (%)" accepts integers 3–40 (default 12); "Watermark opacity (%)" accepts integers 10–100 (default 50); out-of-range entries show the settings error path.
- [ ] Oversized phrases shrink horizontally to fit instead of overflowing; single-line behaviour is hinted.
- [ ] Result row shows "Download image `<source>-watermark.png`" with size + dimensions, finished-image preview with correct alt text, and Share-privately affordance only for outputs ≤ 10 MB.
- [ ] Limits enforced: 1 file, 16 MB per file, 4,096 px / 12.5 MP caps, first-frame/page rules for animations and TIFFs, still-only rejection for animated PNG/AVIF and HEIC sequences, 8-bit sRGB PNG output with metadata stripped.
- [ ] No file bytes leave the device during watermarking (network assertion pattern per sibling specs; share-session check only on Share click).
- [ ] Page is usable at 320 px with no horizontal scroll; all controls keyboard-reachable with associated labels; status/error live regions announce correctly.
- [ ] No competitor copy, artwork, or assets reproduced; all user-facing wording is original.

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.open` → `[browser.not_attached]`), so landing/upload/configure/processing/result screens could not be captured on either site. Directory `.scratch/workflow-audits/watermark-image/` was created and is empty. Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** No file was uploaded to CloudConvert or iLoveIMG and no Convert/Download/Watermark action was executed; filenames, formats, sizes, ZIP behaviour, credit walls, and login/paywall prompts are unknown. CloudConvert claims above come from static fetch copy only and paraphrase it; the 404 for `/watermark-image` was observed via fetch.
- Blockers: (1) in-app browser unavailable — full click-through (upload, every control, primary action, Download) blocked on both sites; (2) CloudConvert has no watermark-equivalent page, so workflow parity, control defaults, and download behaviour for watermarking are unverifiable against the assigned competitor; iLoveIMG was consulted as a secondary pattern source per `tool-sources.md` but likewise not clicked; (3) never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source files read (`edit-tools.ts` fields/ranges/defaults, `image-edits.ts` `overlayText` math, `image-tool.ts` messages, `formats.ts` inputs/limits, `browser-workflow.ts` result/download rendering, watermark `definition.ts` copy/how-to/FAQs); Playwright spec `tests/image-tools.spec.ts` watermark test asserts text/opacity/placement controls and `scene-watermark.png` pixel behaviour; fixture `scene.png` confirmed 120×80.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Add image", "Add text", "Watermark images", "Opacity") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): The assigned competitor has no watermark-equivalent page, so the post-upload watermark flow could not be observed anywhere. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
