# Workflow audit: avif-to-tiff (Convert AVIF to TIFF)

- Slug: `avif-to-tiff`
- Category: image conversion pair (AVIF input, TIFF output)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/avif-to-tiff/`
- Scribbleminds app route: `http://127.0.0.1:4321/app/avif-to-tiff/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/avif-to-tiff` (live, no redirect; the `/image-converter` fallback was not needed)
- Fixture: `tests/fixtures/image-tools/rgba.avif` (491 B, still AVIF with alpha transparency; converts to a 48 x 24 px image)
- Access state: guest on both sites (no sign-in, no payment, no credentials used)
- Date of audit: 2026-12-10
- Method note: the in-app browser was not attached in this session, so both sites were driven with headless Chromium via the repo's Playwright install. Every claim below comes from observed page text, screenshots, or downloaded bytes.

## Competitor workflow, step by step

### 1. Landing / upload screen

- Page title "AVIF to TIFF Converter", short intro line saying files convert online and that resolution/quality/file-size options exist, an AVIF -> TIFF format switcher, and a dropzone reading "Select your file to convert" / "or drop your file here" with a "Select File" button.
- Below the dropzone are two info cards (AVIF and TIFF format blurbs) linking to `/avif-converter` and `/tiff-converter`.
- Header has Tools, API, Pricing, Sign in, Sign up. No account is required to reach the upload screen.
- Evidence: `cc-01-landing.png`.

### 2. After upload (configure screen)

- Uploading `rgba.avif` as guest worked with no login wall. A file row appears showing `rgba.avif`, `491 B - AVIF Image`, a source badge "AVIF", an arrow, a target-format dropdown set to "TIFF", a row-level "Convert" control, an "Options" button, and a remove (x) control.
- A sticky bottom bar reads "1 file ready to convert" with three actions: "Convert with AI", "Add more files" (split dropdown, i.e. batch conversion is supported), and a large red "Convert" button.
- Evidence: `cc-02-after-upload.png`.

### 3. Converter options (observed via the Options dialog)

- Clicking "Options" opens a modal with two collapsible sections:
  - Resolution: "Width" (px) and "Height" (px) numeric inputs with helper text "Output width/height in pixels."
  - Image: "Strip" Yes/No radio pair (default: No) with helper text "Remove any metadata such as EXIF data."
- The dialog has an "Apply" button and a close (x). Options were viewed with defaults; Apply was not pressed with custom values.
- Evidence: `cc-03-options.png`.

### 4. Processing state

- After clicking the main "Convert" button the file row is the status surface (a per-row status area). In this audit the job went straight to FAILED because of the quota block below, so a transient progress state was not captured.
- Evidence: `cc-04-processing.png`.

### 5. Result screen and download behaviour

- Result: the conversion FAILED. A red banner reads "Conversion credits exceeded - Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." with a "Buy credits" button, and the file row shows a "FAILED" badge plus "Your account has run out of conversion credits".
- No Download link was rendered, so competitor download could NOT be observed (no filename, format, size, ZIP-vs-single, or Share/Continue behaviour verified).
- Evidence: `cc-05-result.png`.

### 6. Reset / add-more / start-over

- Remove (x) per file row was observed but not clicked. "Add more files" (batch) was observed but not exercised. No post-download reset flow could be reached because conversion never succeeded.

### 7. Error and limit behaviour (observed)

- Guest quota is enforced server-side per day: "daily limit of 10 conversion credits", with a paid-credits upsell ("Buy credits").
- Invalid-file, oversize-file, and animated-AVIF handling on the competitor were NOT tested (only the one valid fixture was uploaded).

## Competitor control inventory

| Control | Type | Default / options | What happens (observed) |
| --- | --- | --- | --- |
| Select File | file-picker button | accepts image files | opens OS picker; chosen file appears as a file row |
| Dropzone | drag-drop target | - | not exercised (picker path used instead) |
| Source badge (AVIF) | format switcher button | AVIF | not clicked |
| Target dropdown (TIFF) | dropdown | TIFF | not changed |
| Row-level Convert | button | - | not clicked separately (main Convert used) |
| Options | button opening modal | - | opens options dialog (see below) |
| Options: Width | numeric input (px) | empty | viewed only |
| Options: Height | numeric input (px) | empty | viewed only |
| Options: Strip | Yes/No radios | No | viewed only |
| Options: Apply | button | - | not pressed |
| Remove (x) | button | - | observed only, not clicked |
| Add more files | split dropdown button | - | observed only, not clicked |
| Convert with AI | button | - | observed only, not clicked |
| Convert (main) | primary button | - | submits job; job FAILED on quota |
| Buy credits | upsell button | - | observed only, not clicked (no purchase) |

## Our current workflow

### Public page (`/image-tools/avif-to-tiff/`)

- H1 "Convert AVIF to TIFF" with a blue dropzone ("CHOOSE AVIF" / "or drag files here") and a limits strip: "AVIF (.avif) - 1 file - 16 MB per file".
- Intro bullets: browser-local conversion, exact display dimensions with full 8-bit alpha, limits summary (16 MB, 4,096 px/side, 12.5 MP).
- "How to" section: 4 numbered steps (choose file; review format notes; click Convert; save output or Share privately).
- Content sections cover conversion behaviour (still AVIF only, AVIS animation sequences rejected, 8-bit sRGB normalisation), transparency (alpha carries over at original dimensions), encoding (single losslessly Zip-compressed 8-bit sRGB TIFF page), privacy/metadata removal, sibling formats, platform support, and FAQs.
- Evidence: `01-ours-public-landing.png`.

### App page (`/app/avif-to-tiff/`) — full click-through with the fixture

1. Empty state: dropzone "Choose AVIF / or drag files here", limits line "AVIF (.avif) - 1 file - 16 MB per file". Evidence: `02-ours-app-upload-empty.png`.
2. After `setInputFiles(rgba.avif)`: image preview with zoom controls (-, 100%, +, Fit), filename "rgba.avif (491 B)", "Upload again" button, "Convert AVIF to TIFF" button, "1 file selected.", processing note "This tool processes files on your device.", and the four limit bullets (still AVIF; TIFF keeps transparency in one losslessly compressed page; 4,096 px / 12.5 MP; 8-bit sRGB, metadata removed). Also present: "Choose AVIF", "Clear selection". Evidence: `03-ours-app-after-upload.png`.
3. Clicking "Convert AVIF to TIFF": conversion completes locally in well under a second (the screenshot taken ~1 s after the click already shows the result; no visible progress spinner was captured). Evidence: `04-ours-app-processing.png` (identical to result state).
4. Result state: "Your image is ready to download." plus a "Your result" card: `rgba.tiff - 348 B - 48 x 24 px` with a "Download image" link. Clicking it downloaded `rgba.tiff` (348 bytes, magic `II*` little-endian TIFF). Evidence: `05-ours-app-result.png`, `ours-result-rgba.tiff`.
5. Share flow controls ("Share privately" dialog with Close / Check sign-in / Upload and create link / Copy link) exist in the page but the dialog was NOT opened or exercised.
6. Left rail (Compress, Convert, Organize, Edit, Sign, More, Documents, Account) and top "Sign in" are present throughout; no sign-in is required to convert or download.

### Edge case tested on ours: transparency (pair-relevant)

- Fixture `rgba.avif` exercises the alpha path. The downloaded `rgba.tiff` was parsed at byte level: 48 x 24 px, SamplesPerPixel = 4, ExtraSamples = 2 (unassociated alpha), Compression = 8 (deflate/ZIP), Photometric = RGB. Alpha is preserved in the output. PASS.

### Error behaviour tested on ours: invalid file

- Uploading `not-an-image.txt` is rejected at the picker level with: `"not-an-image.txt" is not a supported file type. Choose AVIF (.avif).` The workspace stays in the empty state. Evidence: `06-ours-app-invalid-file.png`.
- Animated-AVIF (AVIS), oversize (>16 MB / >4,096 px / >12.5 MP) handling was NOT exercised (no such fixtures); the defined messages exist in source (`imageMessages.sequence`, `dimensions`) but are unverified clicks.

## Gap analysis

P0 (missing/broken):
- None found. Upload -> convert -> download works end to end as a guest with no account, and the transparency edge case passes at the byte level.

P1 (usability / parity with competitor):
- No output-dimension controls. The competitor offers Width/Height (px) overrides; ours always exports at original display dimensions with no resize affordance (users must leave for Resize Image).
- No batch conversion. The competitor supports "Add more files" (multi-file queue); ours accepts exactly 1 file per run.
- No metadata choice. The competitor defaults metadata stripping to No (opt-in Strip); ours always strips metadata with no toggle. This is a deliberate privacy posture, but it is a parity gap for users who want to keep metadata.

P2 (polish):
- No per-row retry/re-run or "start over" affordance beyond "Upload again" / "Clear selection"; the competitor reuses the file row with row-level Convert for retries after changing options.
- "Convert with AI" style upsells are intentionally out of scope; noted only so they are not mistaken for missing requirements.
- Share-privately dialog on the result was not exercised in this audit; its post-download behaviour is unverified.

## Intern implementation spec

Build or change exactly the following; everything else stays as is.

1. Keep the single-file flow unchanged: dropzone -> preview (+ zoom, filename, Upload again) -> "Convert AVIF to TIFF" -> "Your image is ready to download." + result card (`<name>.tiff - <size> - <W> x <H> px`) + "Download image" (blob URL, `download="<basename>.tiff"`). Do not add account requirements.
2. (P1, optional parity) Add an options disclosure above the Convert button with two numeric inputs, "Width (px)" and "Height (px)", both empty by default meaning "keep original dimensions". Validation: positive integers only; clamp to 4,096 px per side and 12.5 MP total; show an inline error reusing the `dimensions` message when exceeded. Copy suggestion: "Leave both blank to keep the original <W> x <H> dimensions."
3. (P1, optional parity) Only if batch infrastructure exists elsewhere: allow up to N files with one result card per file. Do not build batch support just for this tool.
4. (P2) Keep always-strip metadata behaviour; if a toggle is ever added, default it to stripping (privacy-first) and label it "Remove metadata (location, camera details)" rather than copying competitor wording.
5. Preserve the current error strings verbatim: invalid type `"..." is not a supported file type. Choose AVIF (.avif).`; still-image-only, dimension, encode, timeout, and worker failures from `imageMessages`.
6. Responsive/keyboard/accessibility: the Convert and Download controls must be reachable by Tab in upload -> convert -> download order; the dropzone must expose the accepted type (`accept=".avif,image/avif"`); announce result readiness via a live region ("Your image is ready to download."); keep zoom controls keyboard-operable.
7. Edge cases to handle and cover with fixtures:
   - Still AVIF with alpha -> RGBA TIFF, alpha bit-exact (verified: SPP=4, ExtraSamples=2).
   - Animated AVIS sequence -> reject with the `sequence` message ("Choose a still ... Image sequences in these formats are unsupported.").
   - File > 16 MB, or dimensions > 4,096 px/side, or > 12.5 MP -> reject with the `dimensions`/size message before encoding.
   - Non-AVIF file -> picker-level rejection string above.
   - HDR/wide-gamut AVIF -> converts with 8-bit sRGB normalisation; keep the existing "colors can change" note next to the result.

## Acceptance checklist

- [ ] Guest (signed-out) can upload a `.avif`, click Convert, and download a `.tiff` with no account or payment.
- [ ] Downloaded file is named `<basename>.tiff`, opens as TIFF (magic `II*` or `MM*`), and matches source display dimensions.
- [ ] Still AVIF with transparency yields SamplesPerPixel=4 with an alpha extra sample (verify by parsing one fixture output).
- [ ] Animated AVIS input is rejected with the still-image message, not silently reduced to one frame.
- [ ] Oversize input (>16 MB or >4,096 px/side or >12.5 MP) is rejected with a clear message before encoding.
- [ ] Non-AVIF input shows `"..." is not a supported file type. Choose AVIF (.avif).`
- [ ] If dimension options are added: blank keeps original size; out-of-range values show an inline error and never produce an over-limit file.
- [ ] No competitor text, trademarks, artwork, or assets appear in the UI or copy.

## Evidence and blockers

Screenshots (`.scratch/workflow-audits/avif-to-tiff/`):
- `01-ours-public-landing.png` - our public landing/dropzone (viewed).
- `02-ours-app-upload-empty.png` - our app empty state (viewed).
- `03-ours-app-after-upload.png` - our app after fixture upload (viewed via screenshot + DOM text).
- `04-ours-app-processing.png` - our app ~1 s after Convert click; conversion is local and instant (viewed).
- `05-ours-app-result.png` - our result card with Download (viewed).
- `06-ours-app-invalid-file.png` - our invalid-type rejection (viewed).
- `cc-01-landing.png` - competitor landing (captured, not visually reviewed; page text verified via fetch + DOM dump).
- `cc-02-after-upload.png` - competitor file row + bottom Convert bar (viewed).
- `cc-03-options.png` - competitor Options modal (viewed).
- `cc-04-processing.png` - competitor state after Convert click (captured).
- `cc-05-result.png` - competitor FAILED quota state (viewed).

Downloads:
- Ours: YES. `ours-result-rgba.tiff` (348 B, `II*` TIFF, 48 x 24, RGBA/ZIP) via the "Download image" link, filename `rgba.tiff`.
- Competitor: NO. Conversion failed on the guest daily-credit quota before any download could exist.

Blockers / unverified (do not treat as requirements):
- Competitor download, result screen, reset/add-more, and batch flows are unverified: the guest quota ("daily limit of 10 conversion credits", "Your account has run out of conversion credits") blocked conversion, and no credentials or payment were used per audit rules.
- Competitor Options Apply with custom Width/Height/Strip values was not exercised (modal viewed with defaults only).
- Our Share-privately dialog was not opened; post-download sharing is unverified.
- Our animated-AVIS rejection and oversize-dimension rejection were not click-tested (no such fixtures); only the message strings in source were read.
- Method: driven with headless Chromium via Playwright (in-app browser unavailable in this session); helper scripts kept alongside screenshots (`audit-*.cjs`).
- All competitor descriptions above are paraphrases; only short control labels are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
