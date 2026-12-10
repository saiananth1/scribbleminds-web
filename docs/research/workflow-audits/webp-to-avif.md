# Workflow audit — webp-to-avif (Convert WebP to AVIF)

- Slug: `webp-to-avif`
- Category: image conversion pair (WebP → AVIF)
- Scribbleminds public route: `/image-tools/webp-to-avif/` (HTTP 200)
- Scribbleminds app route: `/app/webp-to-avif/` (HTTP 200)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/webp-to-avif` (loads directly, no redirect needed)
- Fixture used: `tests/fixtures/image-tools/rgba.webp` (48 B, reported 48×24 px; transparency case); edge case: `tests/fixtures/image-tools/motion.webp` (218 B, animated)
- Access state: guest (not signed in) on both sites
- Date of audit: 2026-12-10
- Method note: the harness in-app browser was not attached, so this audit was run with headless Chromium via Python Playwright (same actions: visit, upload, click every reachable control, screenshots). Competitor text below is paraphrased.

## Competitor workflow, step by step

### 1. Landing / upload screen
- Header: logo, `Tools`, `API`, `Pricing`, `Sign in`, `Sign up`, dark-mode toggle, menu button.
- Heading "WEBP to AVIF Converter" plus one intro sentence (online conversion; supported inputs include PNG, JPG, GIF, WEBP, HEIC; options control resolution, quality, file size).
- Format pills: `WEBP` → `to` → `AVIF` (each a button to change that side of the pair), plus an `Operation: convert` control (disabled until a file is added).
- Large dropzone: "Select your file to convert / or drop your file here" with a `Select File` button and a source-picker button (URL/Drive-style sources).
- Below: two format info cards (WEBP and AVIF, each with a short description and a link to that format's converter page), then standard footer (About, Security, Blog, Status, Privacy, Terms, Imprint, Contact).

### 2. Configure screen (after selecting rgba.webp as guest — upload works without login)
- File row appears: `rgba.webp`, `48 B · WEBP Image`, with a remove button.
- Per-file target control: `AVIF` button (change output format) and `Options` button.
- Row status line: `1 file ready to convert`.
- Extra actions: `Convert with AI` (opens a chat panel: "Describe what should happen with your files", suggestion chips like "Convert to JPG", "Resize to 1200 px wide"; NOT used further), `Add more files` (batch; observed present, not exercised), and a primary `Convert` button (enabled).

### 3. Options dialog (opened via `Options`, closed via Escape)
Contents observed, in order:
- `Resolution` section: `Width` (px number field, "Output width in pixels") and `Height` (px number field, "Output height in pixels"). Both blank by default (keep source size).
- `Image` section header.
- `Strip` toggle: `Yes` / `No` ("Remove any metadata such as EXIF data").
- `Apply` button to confirm.
- No quality/compression slider was shown for this direction (dialog fully captured; ends at `Apply`).

### 4. Processing → FAILED (credit wall, guest)
- Clicking the exact `Convert` button starts a job, which immediately fails for this guest session.
- Banner: "Conversion credits exceeded — Your daily limit of 10 conversion credits exceeded. You can buy credits to continue" with `Buy credits` links.
- File row status: `FAILED` — "Your account has run out of conversion credits".
- No processing progress, result preview, or Download control ever appears.

### 5. Result / download behaviour
- NOT observed — blocked by the credit wall (see above). Filename pattern, size prompts, ZIP-vs-single, Share/Print/Continue actions on CloudConvert could not be verified. Do not treat any assumed CloudConvert download behaviour as a requirement.

### 6. Reset / add-more / error behaviour observed
- `Add more files` offers batch queueing (present, not exercised past the failed job).
- Wrong-file and oversize behaviour on CloudConvert was not tested (no credits to spend); recorded as unverified.

## Control inventory (competitor, guest-visible)

| Control | Type | Default / options | Behaviour observed |
|---|---|---|---|
| WEBP (source) | button | fixed to WEBP on this URL | opens format picker (not clicked through) |
| Operation: convert | button | disabled until file added | no-op while disabled |
| AVIF (target) | button | fixed to AVIF | opens format picker (not clicked through) |
| Select File / dropzone | file input + button | accepts image files | guest upload of 48 B .webp succeeds; file row appears |
| File row remove | button | per file | present (not clicked) |
| Per-file AVIF | button | AVIF | change output (not clicked) |
| Options | button | — | opens options dialog (see §3) |
| Width / Height | number inputs (px) | blank = source size | present in dialog; values not submitted (blocked job) |
| Strip Yes/No | toggle | default not recorded | present in dialog |
| Apply | button | — | closes dialog (also closed via Escape) |
| Convert with AI | button | — | opens AI chat panel with suggestion chips; actual conversion NOT triggered by it (first-run mistake: clicking it only opened the chat) |
| Add more files | button | — | present; batch queueing implied, not exercised |
| Convert | button (primary) | enabled after upload | starts job → FAILED under credit wall |
| Buy credits | links | — | credit purchase page (not followed) |
| Sign in / Sign up | links | — | not used (guest audit) |

## Our current workflow (Scribbleminds, verified end to end)

### Public page (`/image-tools/webp-to-avif/`)
1. Landing: title "Convert WebP to AVIF", on-device copy, dropzone with `CHOOSE WEBP` button and "or drag files here". Limits line: `WebP (.webp) · 1 file · 16 MB per file`. Hidden `input[type=file]` (accepts .webp).
2. Upload `rgba.webp`: preview appears with zoom controls (`−`, `100%`, `+`, `Fit`), file line `rgba.webp (48 B)`, `Upload again` button, primary `Convert WebP to AVIF` button, `1 file selected` note, "processes files on your device" note, spec bullets (still + animated WebP supported; AVIF lossy + keeps transparency; animated input exports first displayed frame; ≤48 frames / 12M px animation cap; ≤4096 px per side / 12.5 MP; 8-bit sRGB export, metadata stripped).
3. Convert: one click → result panel `Your image is ready to download.` — `Your result: rgba.avif · 515 B · 48 × 24 px` with `Download image` and `Share privately`.
4. Download: real file download captured — `rgba.avif`, 515 bytes, magic bytes `ftypavif` (valid AVIF). No sign-in, no payment, no prompts.
5. Related links: WebP to GIF, Compress Image, Resize Image, WebP to PNG, WebP to JPG, Crop Image, Images to PDF; 5-question FAQ (transparency kept, animation first-frame, AVIF vs JPG/WebP incl. quality 85, size/dimension/frame limits, local-only + metadata stripped); share panel (Sign in, recipient email, expiry select, Upload-and-create-link).

### App page (`/app/webp-to-avif/`)
Same converter workspace inside the app shell (left rail: Compress/Convert/Organize/Edit/Sign/More categories, Documents, Account; slim header with `Reset tool`). Upload → convert → download flow identical to public. `Reset tool` button present in header.

### Edge cases tested on ours
- Animated input: `motion.webp` (218 B) uploads, converts, and downloads as still `motion.avif` (496 B, 48×24 px) — first displayed frame only, as documented. Verified.
- Invalid file: uploading a `.txt` file is rejected inline with `"…​" is not a supported file type. Choose WebP (.webp).` — verified (screenshot 07).
- Transparency: conversion of the RGBA fixture succeeds and the AVIF decodes at the exact source dimensions (48×24). Pixel-level alpha preservation was not instrumented in this audit (tiny fixture, no AVIF decoder in harness) — carried as an acceptance check, not a failure.

## Gap analysis

### P0 (missing/broken) — none
Upload → convert → download works on both routes; output is a valid AVIF at source dimensions; invalid input is rejected with a clear message; animated input follows the documented first-frame rule. No P0 gaps found.

### P1 (usability vs competitor)
1. **No convert options at all.** CloudConvert offers per-job Width/Height (resolution) and metadata Strip toggle; ours is fixed (original dimensions, quality 85, metadata always stripped). This matches the stated product direction ("original display dimensions"), so options are a feature request, not a bug — but the gap should be a conscious decision.
2. **Single file only.** CloudConvert has `Add more files` batch queueing; ours accepts 1 file. Same treatment: conscious scope decision, but document it.

### P2 (polish)
3. Competitor shows per-file status rows (`1 file ready to convert`, FAILED states); ours covers the equivalents (`1 file selected`, invalid-type message) but has no visible failure state for a mid-conversion error (e.g. corrupt WebP that passes the extension check). Consider an explicit "conversion failed, try another file" state.
4. Our result already shows filename + byte size + dimensions, which meets the competitor-result convention. No change needed; keep it.

## Intern implementation spec (no re-read of competitor site needed)

Current state is shippable; implement only the items below. All copy suggestions are original wording — do not copy CloudConvert text.

1. **Keep the pipeline as-is**: `conversionDefinition('webp', 'avif')` + `imageProcessor({ from: 'webp', to: 'avif' })`. Fixed settings: original display dimensions, lossy AVIF (~quality 85), 8-bit sRGB, alpha preserved, metadata stripped, 16 MB / 4096-px / 12.5-MP caps, animated input → first displayed frame (48-frame / 12M-px animation cap). These are already documented in-page; do not change defaults.
2. **Add a conversion-failure state (P2 #3)**: if decoding/encoding throws for a file that passed the type check (e.g. truncated or corrupt `.webp`), show an inline error under the file row: `"We couldn't convert <name>. The file may be damaged — try another WebP."` with `Upload again` focused. Must be reachable by keyboard; announce via `aria-live="polite"`.
3. **Do not add** quality sliders, resolution fields, batch queueing, or AI actions in this task (P1 #1–#2 are deferred scope decisions, not requirements).
4. **Accessibility/keyboard checks**: dropzone reachable by Tab; `CHOOSE WEBP`, `Convert WebP to AVIF`, `Download image`, `Upload again` all real buttons; focus moves to the result heading on completion; error messages use `aria-live`.
5. **Responsive**: preview + result stack single-column under ~640 px; zoom controls (`−/100%/+/Fit`) must not overlap the filename line.
6. **Edge cases to handle**: (a) animated WebP → still AVIF, first frame, note stays visible; (b) non-WebP extension → existing "not a supported file type" message; (c) file over 16 MB or side over 4096 px → existing limits guidance (Resize/Compress pointers); (d) corrupt WebP → new failure state from item 2.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/rgba.webp` on `/app/webp-to-avif/`: converts and downloads `rgba.avif` with `ftypavif` magic at 48×24 px.
- [ ] Decoded AVIF pixels preserve transparency (alpha channel) from the RGBA source — verify with an AVIF decoder, not just file size.
- [ ] Upload `tests/fixtures/image-tools/motion.webp`: result is a still AVIF of the first displayed frame at source dimensions.
- [ ] Upload a non-image (`.txt`): inline "not a supported file type. Choose WebP (.webp)." message, no conversion attempted.
- [ ] Upload a corrupt/truncated `.webp`: friendly failure state from spec item 2 appears (no silent hang, no console-only error).
- [ ] No network upload of file bytes during conversion (local-only; verify via devtools request log).
- [ ] Keyboard-only run (Tab → Choose → Convert → Download) completes; result and errors announced.
- [ ] Mobile-width (≤640 px) layout: no overlapping controls, result readable.
- [ ] Limits text (16 MB, 4096 px, 12.5 MP, 48 frames) still visible pre-upload.

## Evidence and blockers

Screenshots (`.scratch/workflow-audits/webp-to-avif/`):
- `01-ours-public-landing.png` — public page landing
- `02-ours-app-landing.png` — app workspace landing
- `03-ours-uploaded.png` — ours after rgba.webp upload
- `04-ours-result.png` — ours result panel (rgba.avif · 515 B · 48×24)
- `06-ours-animated.png` / `06-ours-animated-result.png` — animated fixture upload + still result
- `07-ours-invalid.png` — invalid `.txt` rejection message
- `10-comp-landing.png` — CloudConvert landing (direct `/webp-to-avif`, no redirect)
- `11-comp-uploaded.png` — CloudConvert after upload (file row, Options, Convert)
- `11-comp-options.png` — CloudConvert Options dialog (Resolution W/H, Strip, Apply)
- `12-comp-convert.png` — mis-click state (AI panel; documents the `Convert with AI` control)
- `12-comp-processing.png` / `13-comp-result.png` — FAILED credit-wall state
- Downloads: `ours-download-rgba.avif` (515 B, valid). Raw run logs: `runlog.json`, `runlog2.json`. (Audit helper scripts `audit_run.py`/`audit_run2.py` also in that folder; scratch only.)

Download observations:
- Ours: YES — free, instant, no account. `rgba.avif`, 515 B, valid `ftypavif`.
- Competitor: NO — guest conversion blocked. Exact blocker: "Your daily limit of 10 conversion credits exceeded… Buy credits" / job status FAILED ("account has run out of conversion credits"). Conversion settings beyond Options, processing UX, and download behaviour (filename/format prompts) are therefore UNVERIFIED — not requirements.

Blockers / honesty notes:
- Harness in-app browser was detached; headless Chromium via Playwright was used instead. All screenshots and downloads above are real runs, not invented.
- Competitor quota state is IP/account based; a different session with fresh credits could observe the Convert→Download path this audit could not.
- Pixel-level alpha verification of our AVIF output was not instrumented (no AVIF decoder in harness); listed as acceptance item, not claimed.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
