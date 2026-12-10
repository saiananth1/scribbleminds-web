# Workflow audit — webp-to-jpg (Convert WebP to JPG)

- Slug: `webp-to-jpg` · Category: image (conversion pair, WebP → JPG)
- Scribbleminds public route: `/image-tools/webp-to-jpg/`
- Scribbleminds app route: `/app/webp-to-jpg/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/webp-to-jpg` (HTTP 200, no redirect; fallback to `/image-converter` not needed)
- Fixture files used: `tests/fixtures/image-tools/rgba.webp` (48×24, RGBA, still, has a fully transparent pixel), `tests/fixtures/image-tools/motion.webp` (48×24, RGBA, 3 frames, animated)
- Access state: guest on both sites, no login, no payment
- Date of audit: 2026-12-10
- Method note: the in-app browser was not attached to this session, so all runs were driven with headless Chromium (Playwright) from the repo. Screenshots and downloaded outputs below are real runs, not mockups.

## Competitor workflow, step by step

### 1. Landing / upload screen
- Header: logo, Tools, API, Pricing, Sign in, Sign up.
- Converter header names the pair (source tile “WEBP”, arrow “TO”, target tile “JPG”). The two format tiles are buttons that open the format picker, so the pair can be changed in place.
- Central dropzone: “Select your file to convert / or drop your file here” plus a “Select File” button. Below, short editorial cards describe each format in general terms (lossy/lossless notes, typical uses).
- Screenshot: `.scratch/workflow-audits/webp-to-jpg/cc-landing.png`

### 2. File selected (configure screen)
- Uploaded `rgba.webp` (48 B) as guest with no sign-in prompt. Page stays on the same URL.
- A file row appears: filename, byte size, detected type badge (“WEBP Image”), and a remove control.
- Status line: “1 file ready to convert”.
- Action row: format pills (WEBP → JPG), “Options”, “Convert with AI”, “Add more files” (batch), and a primary “Convert” button.
- Screenshot: `.scratch/workflow-audits/webp-to-jpg/cc-uploaded.png`

### 3. Options dialog (wrench)
- Clicking “Options” opens a settings panel for the JPG target with:
  - Resolution: Width (px) and Height (px) numeric fields (“Output width/height in pixels”).
  - Image → Strip: Yes/No toggle (“Remove any metadata such as EXIF data”).
  - Quality: numeric/slider field, range 1–100 (“JPEG compression level from 1 … to 100. The default is to estimate the quality based on your input image”).
  - “Apply” button to confirm.
- Defaults were left unchanged during this audit (quality = estimate-from-input default).
- Screenshot: `.scratch/workflow-audits/webp-to-jpg/cc-options.png`

### 4. Processing state
- Clicking “Convert” starts a server-side job on the same page (file row shows progress/status area).
- Screenshot: `.scratch/workflow-audits/webp-to-jpg/cc-processing.png`

### 5. Result screen — BLOCKED, not observed
- Conversion failed before any result: the file row shows “FAILED / Your account has run out of conversion credits”, plus a banner “Conversion credits exceeded — Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service” with a “Buy credits” action.
- No result row, no Download button, no ZIP/Share/Print actions were reachable as guest.
- Competitor download observed: **no** (credit wall).

### Download behaviour (competitor)
- Not observed. Nothing about output filename, size prompt, or single-vs-ZIP could be verified. Do not treat any assumed CloudConvert download behaviour as a requirement.

### Error and limit behaviour (competitor)
- Credit exhaustion is surfaced inline on the file row (FAILED + “run out of conversion credits”) and as a page banner pointing at paid credits.
- Stated free allowance seen in the banner: 10 conversion credits per day (guest). Login-gated or paid steps beyond that are unverified.
- Invalid-file, oversize, and animation-specific handling on CloudConvert were not exercised (only the valid fixture was uploaded). Not verified — do not invent.

## Control inventory (competitor, guest-reachable)

| Control | Type | Default / options | What happens when used |
| --- | --- | --- | --- |
| Source tile “WEBP” | Button | WEBP | Opens format picker to change input |
| Target tile “JPG” | Button | JPG | Opens format picker to change output |
| Select File / dropzone | File picker + drag-drop | — | Opens OS picker; after choice shows file row + “1 file ready to convert” |
| File row remove | Button | — | Removes the queued file (present; not clicked) |
| Options | Button → dialog | — | Opens JPG settings panel |
| Options → Width / Height | Numeric fields (px) | Blank (source dimensions) | Sets output resolution |
| Options → Strip | Yes/No toggle | Observed default not recorded (left untouched) | Controls metadata removal |
| Options → Quality | Numeric 1–100 | Estimate-from-input default | Sets JPEG compression level |
| Options → Apply | Button | — | Confirms settings, closes panel |
| Convert with AI | Button | — | Not clicked (secondary upsell path) |
| Add more files | Button | — | Batch queue (not exercised) |
| Convert | Primary button | — | Starts server conversion; here it ended in FAILED (credit wall) |
| Buy credits | Link/button in banner | — | Not followed (purchase path out of scope) |
| Sign in / Sign up | Links | — | Not used (no credentials) |

## Our current workflow (Scribbleminds)

### Public page (`/image-tools/webp-to-jpg/`)
1. Landing shows title, trust bullets, and the workflow panel: “Choose WebP / or drag files here”, format hint “WebP (.webp) · 1 file · 16 MB per file”, and a “Convert WebP to JPG” button. No quality/size/format settings — fixed output by design (original dimensions, quality-92 JPG, white flatten).
2. Selecting `rgba.webp` shows the file chip (“rgba.webp (48 B)”), an image preview with zoom controls, “Upload again” and “Clear selection” actions.
3. Clicking Convert runs locally (brief processing state) and yields “Your image is ready to download.” plus a result row: `rgba.jpg · 320 B · 48 × 24 px`, a “Download image” button (anchor download, saved as `rgba.jpg`, 320 bytes, valid JPEG magic `ffd8ff`), and “Share privately”.
4. Behaviour notes listed on the page match the implementation: still + animated WebP accepted; animated exports first displayed frame; transparency composited on white; 16 MB / 4,096 px / 12.5 MP ceilings; 8-bit sRGB; metadata stripped.
5. Screenshots: `ours-landing.png`, `ours-selected.png` / `ours-configure.png`, `ours-processing.png`, `ours-result.png` (full page).

### App page (`/app/webp-to-jpg/`)
- Same converter panel inside the workspace shell (left rail, slim header, Share dialog). No functional difference from the public page.
- Screenshot: `ours-app.png` (full page).

### Edge case tested on ours — transparency (rgba.webp)
- Source pixel at (24,12) is fully transparent `(0,0,0,0)`; the exported `rgba.jpg` pixel at the same position is `(255,255,255)` — composited on white as documented. Output is RGB JPEG, 48×24, 320 B.
- Evidence: `ours-rgba.jpg` (downloaded output).

### Edge case tested on ours — animation (motion.webp, 3 frames)
- Converted to a single still `motion.jpg`, 48×24 RGB JPEG, 600 B (first displayed frame). Result row named `motion.jpg`.
- Evidence: `ours-animated-selected.png`, `ours-motion-firstframe.jpg` (downloaded output).

### Edge case tested on ours — invalid file
- Forcing a `.txt` file into the picker shows an inline error: “`not-an-image.txt` is not a supported file type. Choose WebP (.webp).” No conversion runs.
- Evidence: `ours-invalid.png`.

### Reset / start-over (ours)
- “Clear selection” empties the queue; “Upload again” re-opens the picker; the site header has a reset-tool button. Verified “Upload again” between runs (still → animated → invalid sequence worked without reload).

## Gap analysis

### P0 (missing / broken)
- None found. Upload → convert → download works for still, transparent, animated, and invalid inputs; the credit-wall-blocked competitor steps are not requirements.

### P1 (usability, consider only if scope changes)
1. No output settings (quality slider, width/height, metadata-strip toggle) while CloudConvert offers them. This matches our fixed-output design (original dimensions, quality 92, always stripped) and the page documents it — only add settings if the pair spec ever changes.
2. Single-file only vs competitor “Add more files” batch queue. Matches our `maxFiles: 1` design — only revisit for a deliberate batch feature.

### P2 (polish)
1. Competitor shows per-file type badge (“WEBP Image”) and credit status; ours shows name + byte size + dimensions, which is already equivalent-or-better for a local tool. No change needed.
2. The invalid-type error message is accurate; keep its exact wording and the `Choose WebP (.webp)` guidance.

## Intern implementation spec

No code changes are required — this pair is complete and verified. Preserve exactly:

1. **States to keep**: idle (Choose WebP + hint `WebP (.webp) · 1 file · 16 MB per file`) → selected (file chip with name + size, preview, Upload again / Clear selection) → processing → result (“Your image is ready to download.”, row `{base}.jpg · {bytes} · {w} × {h} px`, Download image, Share privately).
2. **Conversion semantics** (do not alter): accept only `.webp`/`image/webp`; decode still + animated WebP (coalesce); export first displayed frame only; flatten alpha against solid white `#FFFFFF` at quality 92; keep source display dimensions; output 8-bit sRGB; strip all metadata.
3. **Limits to keep**: 16 MB per file, ≤ 4,096 px per side, ≤ 12.5 MP, animation ≤ 48 frames / 12 M full-size-frame pixels. Reuse the shared `imageMessages` strings for invalid/dimensions/encode/timeout/worker cases.
4. **Download**: filename = source basename with extension replaced by `.jpg` (dedupe with `-2`, `-3` suffixes for batches); trigger via anchor download of the blob.
5. **Original wording** (already on page, keep): “JPG is lossy. Transparent pixels are composited on white.” / “Animated input exports its first displayed frame.”
6. **Responsive / keyboard / a11y**: keep the existing `BrowserWorkflow` patterns — labelled file input, visible focus, error announced via `role="alert"`, result announced via status region, zoom controls keyboard-reachable, mobile single-column stacking. No new controls means no new a11y surface.
7. **Do not copy** CloudConvert’s marketing text, quality-estimation behaviour, credit/pricing model, or “Convert with AI” upsell.

## Acceptance checklist

- [ ] Uploading `rgba.webp` produces “Your image is ready to download.” with row `rgba.jpg · 48 × 24 px` and a working Download image button.
- [ ] Downloaded file is a valid JPEG (magic `ffd8ff`), RGB, same dimensions as source; a fully transparent source pixel exports as near-white (255,255,255).
- [ ] Uploading `motion.webp` (3 frames) yields a single-frame `motion.jpg` still (first displayed frame).
- [ ] Uploading a non-WebP file (e.g. `.txt`) shows “is not a supported file type. Choose WebP (.webp).” and no result.
- [ ] Limits text states 16 MB, 4,096 px, 12.5 MP, 48 frames; oversized input surfaces the dimensions message.
- [ ] Download filename keeps the source basename with a `.jpg` extension.
- [ ] No network upload occurs during conversion (local-only; Share privately is the only upload path).
- [ ] Public and `/app/` routes behave identically for this tool.

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/webp-to-jpg/`): `ours-landing.png`, `ours-selected.png`, `ours-configure.png`, `ours-processing.png`, `ours-result.png`, `ours-animated-selected.png`, `ours-invalid.png`, `ours-app.png`, `cc-landing.png`, `cc-uploaded.png`, `cc-options.png`, `cc-processing.png`.
- Downloaded outputs: `ours-rgba.jpg` (320 B, JPEG 48×24 RGB), `ours-motion-firstframe.jpg` (600 B, JPEG 48×24 RGB).
- Run scripts kept as method evidence: `audit-run.mjs`, `audit-run2.mjs`, `cc-run.mjs`, `cc-run2.mjs`, `cc-run3.mjs`; invalid probe file `not-an-image.txt`.
- Competitor download observed: **no** — blocked by guest credit wall (“daily limit of 10 conversion credits exceeded … buy credits”, file row FAILED). No login or payment attempted; authenticated/paid steps are unverified.
- Competitor invalid-file, oversize, and animation-output behaviour: not exercised, unverified — do not invent.
- Our oversize/dimension-limit path was verified by code inspection (`formats.ts` ceilings + `dimensions` message) but not live-run with a giant fixture; the invalid-type and animation paths were live-run.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
