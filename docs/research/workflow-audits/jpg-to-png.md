# Workflow audit — Convert JPG to PNG (jpg-to-png)

- Slug: `jpg-to-png`
- Category: image conversion pair (JPG → PNG)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/jpg-to-png/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/jpg-to-png/
- Competitor: CloudConvert — URL actually used: https://cloudconvert.com/jpg-to-png (live, no redirect needed)
- Fixture used: `tests/fixtures/image-tools/rgb.jpg` (48×24 RGB JPEG, 721 B); edge-case fixture `tests/fixtures/image-tools/oriented.jpg` (stored 48×24, EXIF orientation = upper-right)
- Access state: guest on both sites, no login. CloudConvert conversion blocked by exhausted guest credits (paywall observed, not bypassed).
- Date of audit: 2026-12-10

## Competitor workflow, step by step (CloudConvert JPG → PNG)

Landing / upload screen (guest):
1. Page title is the pair name with a one-line description of online image conversion and a note that resolution, quality, and file-size controls are available.
2. A format switcher shows `JPG → PNG` as two buttons with an operation control between them. Short format blurbs sit below (JPG described as a lossy 10:1–20:1 photo format for the web; PNG as a lossless raster format, RGB-only, not for print/CMYK).
3. A drop zone reads "Select your file to convert / or drop your file here" with a prominent "Select File" button plus a source-picker control (local files plus cloud sources).
4. Screenshot: `.scratch/workflow-audits/jpg-to-png/competitor-01-landing.png`.

Configure (after choosing `rgb.jpg`):
1. The file appears as a queue row: `rgb.jpg · 721 B · JPG Image`, keeping the `JPG → PNG` switcher next to it.
2. Per-file `Options` button, `Add more files` (batch), `Convert with AI` upsell, and a primary `Convert` button. Queue status reads "1 file ready to convert".
3. `Options` dialog (paraphrased): Resolution — Width (px), Height (px) ("output width/height in pixels"); Image — Strip Yes/No ("remove metadata such as EXIF"); Advanced — Quality ("zlib compression level … and filter type", encoded as quality/10 and quality%10); `Apply` button to confirm.
4. Screenshots: `competitor-02-after-upload.png`, `competitor-02b-converter.png`, `competitor-03-options.png`.

Processing / result:
1. Clicking `Convert` immediately failed on this guest session: banner "Conversion credits exceeded — daily limit of 10 conversion credits exceeded", file row status `FAILED` with "Your account has run out of conversion credits", and a "Buy credits" call-to-action. No progress bar or result row was reachable.
2. Screenshots: `competitor-04-processing.png`, `competitor-05-result.png`.

Download behaviour:
1. Not observed — no result row or download link was produced because conversion never ran under the exhausted guest quota. No filename, size prompt, ZIP-vs-single, or Share/Print/Continue action could be verified. See blockers.

Reset / add-more:
1. `Add more files` control is present for batch queues (not exercised — exercising it would still hit the same credit wall at Convert).

Error and limit behaviour (observed):
1. Credit wall: guest daily quota message (10 conversion credits/day) + per-file FAILED state + buy-credits prompt. Honest blocker; nothing invented beyond this.
2. Wrong-type tolerance: choosing a `.txt` file did not reject it — the page retargeted itself to a "TXT to PNG" converter row (`probe.txt · 12 B · TXT Document`) with the same Convert/Options queue. No conversion was attempted. Screenshot: `competitor-06-invalid.png`.
3. Format blurbs state PNG as RGB-only (CMYK sources cannot be saved as PNG) — noted as text, not exercised with a CMYK file.

## Control inventory (CloudConvert JPG → PNG)

- Format-from button (`JPG`): opens input-format picker. Observed only.
- Operation control (convert icon between formats): present; not changed.
- Format-to button (`PNG`): opens output-format picker. Observed only.
- `Select File` button + hidden `input[type=file]`: opens file picker. Used to attach `rgb.jpg`.
- Source-picker button (beside Select File): cloud/import sources. Observed only, not clicked.
- Drop zone: drag-and-drop target with same behaviour as Select File. Observed only (picker path used).
- Queue row: filename, byte size, detected kind (`JPG Image`). Read-only display.
- Per-file `Options` dialog: Width (number + px), Height (number + px), Strip (Yes/No), Quality (advanced numeric), `Apply`. Opened and read; values not changed (changing them would still hit the credit wall).
- `Add more files`: batch queue control. Observed only.
- `Convert with AI`: upsell button. Observed only.
- `Convert` (primary): starts server conversion. Clicked once; resulted in credit-exceeded FAILED state.
- `Buy credits` links: paywall resolution path. Observed only, not followed.
- Header: Tools, API, Pricing, Sign in, Sign up, dark-mode toggle, menu. Observed only.

## Our current workflow (Scribbleminds jpg-to-png)

Public page (`/image-tools/jpg-to-png/`):
1. Landing: hero title, "Choose JPG / or drag files here" drop zone, accept hint `JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file`. Marketing sections explain EXIF handling, opacity (no transparency invented), lossless PNG growth, privacy/metadata stripping, and sibling tools. Screenshot: `ours-01-public-landing.png`.
2. After upload (`rgb.jpg`): preview appears with zoom controls (− / 100% / + / Fit), filename + byte size (`rgb.jpg (721 B)`), `Upload again` + `Convert JPG to PNG` (submit) buttons, "1 file selected" status, and the device-processing + limits notes (EXIF applied; lossless PNG; 4,096 px side / 12.5 MP ceiling; 8-bit sRGB; metadata removed). No quality/size/format options — correct for this deterministic pair. Screenshot: `ours-02-after-upload.png`.
3. Processing is effectively instant for the fixture; result state reads "Your image is ready to download" with result row `rgb.png · 142 B · 48 × 24 px` plus `Download image` (anchor with `download="rgb.png"`) and `Share privately`. Screenshot: `ours-03-result.png` (and `ours-04-after-download.png` after clicking download).
4. Download verified: `expect_download` captured `rgb.png`, 142 bytes, `file` reports `PNG image data, 48 x 24, 4-bit colormap, non-interlaced`. Saved as `ours-downloaded-rgb.png`. Single-file download; no ZIP, no size prompt.
5. App route (`/app/jpg-to-png/`): same workflow shell (drop zone → preview → Convert → result) without the marketing sections. Screenshot: `ours-07-app-landing.png`.

Errors / limits (ours, observed):
1. Wrong extension rejected client-side before conversion: choosing `invalid-note.txt` shows "“invalid-note.txt” is not a supported file type. Choose JPG (.jpg, .jpeg, .jfif, .jpe)." Screenshot: `ours-05-invalid-file.png`.
2. EXIF orientation applied: `oriented.jpg` (stored 48×24, EXIF upper-right) exports as `oriented.png · 169 B · 24 × 48 px` — display dimensions, rotated upright. Screenshot: `ours-06-oriented-result.png`.
3. Stated ceilings (from UI + `formats.ts`): 1 file, 16 MB per file, 4,096 px per side, 12.5 MP, 8-bit sRGB output, metadata stripped. Over-limit files were not exercised (no harness-sized over-limit JPG fixture); treat the over-limit message path as unverified.
4. No animation dimension applies (JPG has no animation); no transparency invented (JPG has no alpha) — both correctly absent.

## Gap analysis

P0 (missing/broken):
- None found for the core pair job: upload → convert → download works guest-side with correct filename, dimensions, and EXIF handling.

P1 (usability — consider, do not break the deterministic flow):
1. No output-size preview: PNG-from-JPG usually grows (lossless expansion); ours shows result bytes (142 B here) but never warns when the PNG is much larger than the JPG. The marketing FAQ explains it, but the workspace does not surface a "larger than source" hint or a Compress-image next step at result time.
2. No dimension confirmation for rotated photos: EXIF is applied silently. The result row shows final `W × H`, which is sufficient, but there is no "rotated per EXIF" note in the workspace (only in marketing copy). A one-line result note would match the oriented-photo FAQ.
3. Reset path is `Upload again` (works) but there is no explicit "Convert another / Start over" result action; the user must find `Upload again` above the result row.

P2 (polish):
1. `Share privately` sits next to Download on a trivially small conversion result; fine as-is, but its dialog copy is generic file-hosting text, not conversion-specific.
2. Zoom controls (−/100%/+/Fit) are shown for a 48×24 fixture where they add noise; harmless, consistent shell behaviour.
3. Competitor offers Width/Height/Strip/Quality overrides; ours intentionally has zero options (deterministic 1:1 Math, strip-always). Do not add options to close this gap — the difference is by design (browser-local, no-credit model). Recorded here only so builders do not misread the competitor options panel as a requirement.

## Intern implementation spec

Do not change the deterministic conversion. Only add surfacing/wording:

1. Result row (keep): `{base}.png · {bytes} · {width} × {height} px` + `Download image` (anchor, `download` attribute) + `Share privately`. No new controls.
2. Add a conditional result hint when `outputBytes > inputBytes`: "Lossless PNG is larger than your JPG ({in} → {out}). Need a smaller file? Try Compress image." Link to `/image-tools/compress-image/`. Show only when larger; hide otherwise.
3. Add a conditional result note when EXIF orientation was applied (worker knows the applied rotation): "EXIF orientation applied — exported upright at {width} × {height}." Show only when applied; otherwise show nothing.
4. Keep the invalid-type message exactly as-is (it names the accepted extensions). Keep single-file, 16 MB, 4,096 px / 12.5 MP, 8-bit sRGB, metadata-stripped notes in the workspace.
5. Responsive/keyboard: no change — existing drop zone, file input, submit, and download anchor already keyboard-reachable. Keep focus order: picker → Convert → Download → Upload again.
6. Edge cases: (a) `.jfif`/`.jpe` aliases must keep working (accept list already includes them); (b) CMYK/profiled JPGs normalize to 8-bit sRGB; (c) over-limit files must keep failing with the dimensions message, never hang; (d) non-image files must keep the not-supported message before any processing.

## Acceptance checklist

- [ ] Choosing `tests/fixtures/image-tools/rgb.jpg` and Convert produces `rgb.png` at 48 × 24 px that downloads with that filename.
- [ ] `tests/fixtures/image-tools/oriented.jpg` exports upright at swapped display dimensions (24 × 48) with the EXIF-applied note shown.
- [ ] Choosing a `.txt` file shows the not-supported-type message naming JPG extensions, with no conversion attempted.
- [ ] Result row shows filename, byte size, and dimensions; `Download image` works without login.
- [ ] "Larger than source" hint appears only when PNG bytes exceed JPG bytes and links to Compress image.
- [ ] No format/quality/size options are added; single-file 16 MB ceiling and dimension limits remain stated.
- [ ] `/app/jpg-to-png/` matches the public workspace behaviour minus marketing sections.

## Evidence and blockers

Screenshots (all under `.scratch/workflow-audits/jpg-to-png/`):
- Ours: `ours-01-public-landing.png`, `ours-02-after-upload.png`, `ours-03-result.png`, `ours-04-after-download.png`, `ours-05-invalid-file.png`, `ours-06-oriented-result.png`, `ours-07-app-landing.png`; downloaded output `ours-downloaded-rgb.png` (142 B PNG 48×24).
- Competitor: `competitor-01-landing.png`, `competitor-02-after-upload.png`, `competitor-02b-converter.png`, `competitor-03-options.png` (options dialog), `competitor-04-processing.png` + `competitor-05-result.png` (credit-exceeded FAILED state), `competitor-06-invalid.png` (txt retargeted to TXT→PNG).

Download observations:
- Ours: yes — `rgb.png`, 142 B, 48×24 PNG, via `Download image`, no login, no prompt.
- Competitor: no — conversion never ran; guest quota exhausted ("daily limit of 10 conversion credits exceeded", per-file FAILED, buy-credits prompt). No download behaviour verified.

Blockers / unverified:
- In-app browser tab was not attached to this session, so all browsing ran through headless Chromium via Playwright from the shell; screenshots are viewport captures, not in-app tab captures.
- Competitor Convert, processing progress, result row, download filename/format/prompts, batch ZIP behaviour, and Width/Height/Strip/Quality effects are unverified (credit wall). Do not treat any assumed competitor download behaviour as a requirement.
- Ours over-limit (>16 MB / >4,096 px / >12.5 MP) rejection path not exercised — no such JPG fixture exists; stated limits taken from UI + `formats.ts`.
- Competitor option defaults and numeric ranges not recorded beyond labels (no conversion could run).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
