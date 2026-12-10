# Workflow audit — heic-to-jpg (Convert HEIC to JPG)

- Slug: `heic-to-jpg`
- Category: image conversion pair (HEIC → JPG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/heic-to-jpg/`
- Scribbleminds app route: `http://127.0.0.1:4321/app/heic-to-jpg/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/heic-to-jpg` (live, no redirect)
- Fixture used: `tests/fixtures/image-tools/still.heic` (still photo, no alpha; 514 bytes, valid HEIF container)
- Access state: guest (not signed in) on both sites
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed with headless Chromium as a guest. Landing and queue/options states were screenshotted and read; conversion itself was blocked by the credit wall (see below).

1. **Landing.** Hero shows two format tiles, "HEIC" and "JPG", with a swap-style "to" indicator. Below is a drop zone card: heading paraphrased as "Choose the file to convert" plus "or drop your file here", a "Select File" button, and a source-picker chevron (choose file origin). Under the hero, two info cards describe the HEIC and JPG formats, each linking to its format hub page.
2. **Upload / queue.** After selecting `still.heic`, a queue row appears showing filename, size ("514 B"), and detected type ("HEIC Image"). A line reads "1 file ready to convert". Action buttons: "Options", "Convert with AI", "Add more files", and a primary "Convert" button.
3. **Configure (Options dialog).** Clicking "Options" opens a panel with:
   - Resolution: "Width" (px) and "Height" (px) numeric fields ("Output width/height in pixels").
   - Image / "Strip": Yes/No toggle ("Remove any metadata such as EXIF data").
   - "Quality": JPEG compression level 1–100 ("default is to estimate the quality based on your input image").
   - "Apply" button to confirm.
4. **Processing.** Clicking "Convert" starts an upload/convert job on the file row (progress state), but the job immediately ends in a "FAILED" state.
5. **Result.** No result row or Download link ever appears. Instead a banner states the daily guest credit allowance is exhausted and offers a "Buy credits" action.
6. **Download behaviour.** Not observed — blocked. No filename, format prompt, ZIP, or share action could be recorded.
7. **Reset / add more.** "Add more files" button remains available in the queue; per-row remove was not exercised (conversion already blocked).
8. **Errors / limits.** The only error observed is the credit failure: paraphrased, "daily limit of conversion credits exceeded — buy credits to continue", file marked "FAILED ... run out of conversion credits". Free guest quota stated as 10 conversion credits per day. No format-rejection or size-limit error was triggered (the valid fixture uploaded fine).

## Control inventory (competitor, guest-visible)

| Control | Type | Default / options | What happens |
| --- | --- | --- | --- |
| Input format tile ("HEIC") | button/popover | HEIC | Opens format picker to change source format |
| Output format tile ("JPG") | button/popover | JPG | Opens format picker to change target format |
| "Select File" | button | — | Opens file picker (also reachable via source chevron) |
| Drop zone | drag target | — | Accepts dropped files; uploaded `still.heic` OK |
| "Options" | button | — | Opens quality/resize/metadata panel |
| Width / Height | numeric inputs (px) | blank (keep original) | Sets output resolution |
| Strip | Yes/No toggle | (observed, default not recorded) | Removes metadata such as EXIF when Yes |
| Quality | numeric input 1–100 | auto-estimate from input | Sets JPEG compression level |
| "Apply" | button | — | Confirms option choices |
| "Convert with AI" | button | — | Present in queue; not clicked (would consume credits) |
| "Add more files" | button | — | Adds files to the batch |
| "Convert" | primary button | — | Starts server conversion; failed on credit wall |
| "Buy credits" | link/button in banner | — | Leads to paid credit purchase (not followed) |

## Our current workflow (Scribbleminds, verified hands-on)

Same fixture, headless Chromium against the local dev server, public page and app page.

1. **Landing (public + app).** Title "Convert HEIC to JPG", drop zone with "Choose HEIC" button and "or drag files here" hint, plus limit line "HEIC (.heic, .heif) · 1 file · 16 MB per file". No format pickers (single fixed pair). Marketing sections, how-to steps, FAQs, and related-tool links below (public page only).
2. **Select.** Uploading `still.heic` enables the "Convert HEIC to JPG" submit button; selection list shows the file. Workspace panel shows the title, a lock note ("This tool processes files on your device"), and the behaviour/limit bullets.
3. **Convert / processing.** Clicking "Convert HEIC to JPG" runs local WASM decoding; status text shows a processing message, then "Your image is ready to download."
4. **Result.** Result row shows a "Download image `still.jpg`" link-button (filename = source basename + `.jpg`), dimension details, and an inline image preview. Verified download: `still.jpg`, 324 bytes, starts with JPEG magic `FFD8FF`. A "Share privately" secondary button appears next to Download when eligible. "Upload again" button resets for a new file.
5. **Options.** None — fixed pipeline: primary still image only, 8-bit sRGB, quality-92 lossy JPEG, alpha flattened on white. No quality slider, no resize fields, no metadata toggle (metadata is always stripped).
6. **Edge case tested (wrong file type).** Uploading `scene.png` is rejected client-side before conversion with the message: `"scene.png" is not a supported file type. Choose HEIC (.heic, .heif).` No result is produced. (Screenshot `04-ours-wrong-type.png`.)
7. **Known engine behaviour (from repo tests/source, consistent with this audit).** Still-photo only: sequences rejected; HDR gain maps, depth maps, and EXIF/GPS metadata discarded; limits 16 MB, 4,096 px per side, 12.5 MP. A full-size `phone-size.heic` (4032×3024) converts to matching-dimension JPEG per the existing Playwright suite.

## Gap analysis

### P0 (missing/broken)
- None for the core job: upload → convert → download works locally with no account, which already beats the competitor's guest credit wall.

### P1 (usability, competitor has it / users expect it)
1. **No quality control.** Competitor exposes a 1–100 JPEG quality setting (auto-estimate default); ours is fixed at quality 92 with no way to trade size against fidelity for strict portal byte ceilings. Workaround today is a second trip through Compress Image.
2. **No output resize.** Competitor offers Width/Height fields; ours always exports exact display dimensions. Users hitting dimension-capped forms must visit Resize Image separately.
3. **No metadata-strip choice messaging.** Both strip metadata, but competitor states it as an explicit Yes/No "Strip" option. Ours always strips; the behaviour is documented in page copy but not surfaced as a choice or confirmation at conversion time.

### P2 (polish)
1. Queue shows minimal file info (name/size). Competitor also shows detected type ("HEIC Image") — minor confidence cue.
2. Competitor accepts multi-file batches ("Add more files"); ours is single-file (`maxFiles: 1`) for this pair, consistent with all conversion pairs — only consider if batch conversion becomes a pattern.
3. "Convert with AI" style upsell: intentionally out of scope; do not copy.

## Intern implementation spec

Do not touch the decode/encode pipeline. All work is UI copy/controls on the `heic-to-jpg` workspace; do not invent competitor text — wording below is original.

1. **Optional quality setting (if approved):** add a numeric field "JPG quality" (1–100, default 92) to the workspace settings panel, wired through to the existing JPEG encoder quality parameter. Validate out-of-range input with the existing `settings` processor message. If encoder plumbing is unavailable, leave fixed at 92 and close this item as blocked.
2. **Optional resize (if approved):** add Width/Height numeric fields (blank = keep original), reusing the Resize Image dimension-validation messages; export keeps aspect behaviour documented on that tool. Do not build cropping here.
3. **Always-strip note:** add one line under the Convert button or in the limitations list: "Metadata such as location and camera details is always removed." (Already in page copy; this only surfaces it at action time.)
4. **Keep states as-is:** empty → selected → processing (disable button, status text) → result with `Download image {basename}.jpg` + dimensions + preview + Share + Upload again. Keep the wrong-type rejection message exactly as-is.
5. **Responsive/keyboard:** settings fields stack single-column under 768 px; all controls reachable by Tab with visible focus; errors announced via the existing `role="alert"` summary; full-page screenshots at 360 px and 1280 px widths must show no clipped controls.
6. **Edge cases to handle:** `.heif` extension accepted same as `.heic`; 0-byte file → empty-file message; >16 MB → too-large message; oversized pixels → dimension-limit message with Resize/Compress guidance; animated/sequence HEIC → sequence rejection message; double extension (`photo.heic.jpg` renamed) keeps basename logic unchanged.

## Acceptance checklist

- [ ] Uploading `tests/fixtures/image-tools/still.heic` and clicking Convert produces a `Download image still.jpg` link; downloaded bytes start with `FFD8FF` and open as JPEG at the source dimensions.
- [ ] Uploading a non-HEIC file (e.g. `scene.png`) shows the unsupported-type message and no Download link.
- [ ] Convert button is disabled until a valid file is selected and during processing; status text announces processing then success.
- [ ] Result shows filename, dimensions, preview thumbnail, Download, and Upload-again actions.
- [ ] No network upload occurs during conversion (local-only; only explicit Share sends bytes).
- [ ] If quality/resize settings are added: defaults preserve current output (q92, original dimensions); invalid entries show inline errors and block conversion.
- [ ] Keyboard-only run (Tab → Enter on Choose, Convert, Download) completes without a mouse; errors announced.
- [ ] Mobile (360 px) and desktop (1280 px) screenshots show no clipped or overlapping workspace controls.

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/heic-to-jpg/`):
  - `01-ours-landing.png` — public page landing/drop zone
  - `02-ours-selected.png` — after `still.heic` selected, Convert enabled
  - `03-ours-result.png` — result with `Download image still.jpg`
  - `04-ours-wrong-type.png` — PNG rejection message
  - `05-ours-app-landing.png` — `/app/heic-to-jpg/` landing
  - `06-competitor-landing.png` — CloudConvert HEIC→JPG landing
  - `07-competitor-uploaded.png` — queue with `still.heic` ready
  - `08-competitor-options.png` — Options panel (resolution/strip/quality)
  - `09-competitor-processing.png` — FAILED state with credit banner
  - `10-competitor-result.png` — final blocked state, no download
- Competitor download observed: **no** — blocked by guest conversion-credit wall ("daily limit of 10 conversion credits exceeded", buy-credits prompt, job FAILED). Options content and queue behaviour above were directly observed; anything about post-conversion download/filename is unverified, not assumed.
- Our download observed: **yes** — `still.jpg` (324 bytes, JPEG magic `ffd8ff`) from `still.heic` via local Convert button.
- Browser note: the in-app browser was unavailable in this session, so verification ran via headless Chromium (Playwright, already vendored in the repo) against the running dev server — same pages, same clicks, real file bytes.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
