# Workflow audit: heic-to-webp (Convert HEIC to WEBP)

- Slug: `heic-to-webp`
- Category: image conversion pair (HEIC input → WebP output)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/heic-to-webp/
- Scribbleminds app route: http://127.0.0.1:4321/app/heic-to-webp/
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/heic-to-webp (direct, no redirect)
- Fixture: `tests/fixtures/image-tools/still.heic` (still photo, 514 B, decodes to 48×24 px)
- Access state: guest on both sites (no login, no payment)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed with headless Chromium (Playwright file-chooser flow). Paraphrased; no competitor copy reproduced beyond short control labels.

1. **Landing.** Header with nav (Tools, API, Pricing, Sign in, Sign up). Title "HEIC to WEBP Converter" plus one intro line stating the service converts image files online and that conversion settings can adjust resolution, quality and file size. A format switcher shows HEIC → WEBP. A dropzone reads "Select your file to convert / or drop your file here" with a "Select File" button. Below are two info cards describing the HEIC and WEBP formats, with links to the generic HEIC Converter and WEBP Converter pages.
2. **Upload.** After choosing `still.heic`, a file row appears showing `still.heic`, `514 B · HEIC Image`, with per-file `Convert` and `Options` buttons. Below: a status line "1 file ready to convert" and action buttons "Convert with AI", "Add more files", and a primary "Convert" button. Multiple files are accepted (`Add more files` present; input has `multiple`).
3. **Configure (Options dialog).** Clicking `Options` opens a dialog with: Resolution group (Width in px, Height in px, "Output width/height in pixels"); an Image group with a Strip Yes/No toggle ("Remove any metadata such as EXIF data"); a Quality control ("WEBP compression level"); and an `Apply` button. Escape closes the dialog.
4. **Processing.** Clicking `Convert` did NOT start a conversion in this session (see blockers).
5. **Result / download.** Not reached — blocked. No result screen, filename, ZIP/single behaviour, or share/print actions could be observed.
6. **Reset / add-more.** `Add more files` control exists next to Convert; post-result reset behaviour could not be observed (blocked).

### Download behaviour

Not observed. Clicking `Convert` as a guest immediately showed a credit wall (see below), so no output file, filename, or download prompt was produced.

### Errors / limits (observed)

- After `Convert`: banner "Conversion credits exceeded" with text "Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." plus "Buy credits" links. The file row stayed on screen; no conversion ran. This is a guest daily-quota paywall, not a file-specific error.
- The 514 B fixture uploaded and was accepted (listed as "HEIC Image"); the wall appeared only at Convert time, so the block is account/quota-based, not format-based.

## Control inventory (competitor, as observed)

| Control | Type | Default / options | Behaviour when used |
|---|---|---|---|
| Format switcher (HEIC → WEBP) | link pair | fixed to this pair | navigates to other pair pages |
| Select File | button | — | opens OS file picker |
| Dropzone | drag-drop target | — | accepts dropped files |
| File row (name, size, type) | status | — | lists queued file |
| Options (per file) | button | — | opens Options dialog |
| Convert (per file) | button | — | blocked in this session |
| Resolution Width / Height | numeric inputs (px) | blank | not applied (blocked) |
| Strip | Yes/No toggle | unknown default | "remove metadata such as EXIF"; not applied (blocked) |
| Quality | control | — | "WEBP compression level"; not applied (blocked) |
| Apply | button | — | closes dialog (observed) |
| Convert with AI | button | — | not clicked |
| Add more files | button | — | not clicked (batch supported) |
| Convert (primary) | button | — | triggers credit wall |
| Buy credits | links | — | not followed (purchase flow out of scope) |

## Our current workflow

Observed end-to-end on both routes with the same fixture (headless Chromium, real upload/convert/download).

1. **Landing/workspace.** Hero "Convert HEIC to WebP" with `Choose HEIC` button (enabled by JS; file input `accept=".heic,.heif,image/heic,image/heif"`, single file) and drag-and-drop ("Choose HEIC or drag files here"). Hint line: "HEIC (.heic, .heif) · 1 file · 16 MB per file". `Clear selection` / `Upload again` and `Convert HEIC to WebP` (submit) buttons; Convert is disabled until a file is chosen. Side panel states local-only processing and lists limits: still HEIC only, primary photo exported, auxiliary images/HDR gain maps/metadata discarded; WebP lossless; max 4,096 px per side and 12.5 MP; 8-bit sRGB export; embedded metadata removed. Public page adds marketing/how-to/FAQ sections below the workspace; app page adds a Share-result panel (sign-in gated private link) instead.
2. **Upload.** After choosing `still.heic`, status reads "1 file selected." and Convert enables. No preview thumbnail is shown for HEIC before conversion (generic workspace, no image preview rendered pre-run in this tool).
3. **Processing.** Clicking Convert runs the local WASM pipeline; status announces progress and, for this tiny file near-instantly, "Your image is ready to download." No errors in console.
4. **Result.** Results section shows `still.webp · 84 B · 48 × 24 px` with a `Download image` link (blob URL, `download="still.webp"`) and a `Share privately` button. `Upload again` control is visible for restart.
5. **Download.** Clicking `Download image` saved `still.webp` (84 bytes, magic `RIFF....WEBPVP8L` = valid lossless WebP). Filename preserves the source basename with the `.webp` extension.
6. **Reset / start-over.** `Upload again` restarts; `Clear selection` clears the input.

### Edge case tested (ours)

Uploading `tests/fixtures/image-tools/scene.png` (wrong format) to the app page: file rejected with inline error `"scene.png" is not a supported file type. Choose HEIC (.heic, .heif).` Convert stays disabled. Screenshot `app-02-wrong-format.png`.

## Gap analysis

- **P0 (missing/broken):** None. Upload → convert → download works on both routes; output is a valid lossless WebP; rejection of non-HEIC input is clean.
- **P1 (usability / parity):**
  1. No quality control — competitor offers a WEBP compression-level setting; ours always encodes lossless (method 3). Users wanting smaller lossy files have no in-tool lever (workaround: Compress image afterwards).
  2. No resize control — competitor offers output Width/Height; ours always keeps display dimensions (workaround: Resize image first).
  3. No metadata-strip choice — competitor lets users keep or strip EXIF; ours always strips (privacy-positive default, but no opt-out for users who want to keep metadata).
  4. Single file only — competitor supports batch (`Add more files`); ours accepts 1 file per run.
- **P2 (polish):**
  1. No before/after size readout on the result (competitor pattern shows savings; ours shows output size only).
  2. No pre-conversion preview thumbnail for HEIC sources.
  3. Processing state is near-instant for small files (fine), but for large HEICs there is no progress indication beyond the status line — acceptable, no change required.

## Intern implementation spec

Core flow needs no rebuild — it already matches the "choose → convert → download" pattern with correct limits copy. Implement only the items below if parity work is scheduled; each is independent.

1. **Optional: Quality selector.** Add a `webp-quality` field to the conversion definition (choices: Lossless default, plus lossy levels, e.g. High/Balanced/Small). Original wording: label "Quality", hint "Lossless keeps every pixel; lossy makes smaller files." Default must stay lossless to match current behaviour and page copy. Wire to encoder quality; keep `download` filename logic unchanged.
2. **Optional: Resize fields.** Add Width/Height (px) numeric fields, blank = keep display dimensions. Original wording: legend "Resize (optional)", hints "Output width in pixels — leave empty to keep original." Validate against the 4,096 px / 12.5 MP ceilings with existing `dimensions` message.
3. **Optional: Keep-metadata toggle.** Add a Strip metadata Yes/No choice defaulting to Yes (current behaviour). Original wording: "Remove embedded details (recommended)". If No: still strip GPS/location (privacy floor), keep only harmless descriptive tags — or keep full strip and document it; do not silently retain location data.
4. **Optional: Batch.** Raise `fileCount` to a small batch (e.g. 5) with one result row per file, each with its own Download link. Respect the existing batch-download size guard.
5. **Do not change:** single-run happy path, filename rule (`<basename>.webp`), 16 MB / 4,096 px / 12.5 MP limits, error strings, local-only processing. Keep competitor text out of all copy.
- Responsive/keyboard: options (if added) must be real labelled inputs reachable by Tab, with `aria-describedby` hints; dialog-free inline fieldset preferred (matches other tools' settings pattern).
- Edge cases to cover: animated/burst HEIC sequences → keep existing `sequence` rejection; oversize dimensions → `dimensions` message; corrupt HEIC → `invalid` message; very large files → `timeout` message path.

## Acceptance checklist

- [ ] `still.heic` converts on public and app routes with status "Your image is ready to download." and result row `<basename>.webp · <bytes> · <w> × <h> px`.
- [ ] Downloaded file starts with `RIFF....WEBP` and opens as a valid WebP image.
- [ ] Non-HEIC file (e.g. `scene.png`) is rejected with `"…" is not a supported file type. Choose HEIC (.heic, .heif).` and Convert stays disabled.
- [ ] Limits text visible: still HEIC only / primary photo / 16 MB / 4,096 px / 12.5 MP / metadata removed.
- [ ] `Upload again` restarts the flow; no console page errors during convert.
- [ ] If quality/resize/strip/batch options are added: defaults reproduce today's output byte-equivalently; all new controls keyboard-reachable with labels; batch shows one download per file.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/heic-to-webp/`): `ours-01-landing.png`, `ours-02-uploaded.png`, `ours-03-processing.png`, `ours-04-result.png`, `app-01-landing.png`, `app-02-wrong-format.png`, `app-03-result.png`, `cc-01-landing.png`, `cc-02-after-upload.png`, `cc-03-chooser-upload.png`, `cc-04-file-ready.png`, `cc-05-options.png`, `cc-06-result.png` (all 1440×900 PNG). Downloads: `ours-download-still.webp` (84 B, verified `RIFF....WEBPVP8L`). Probe scripts: `run-audit.mjs`, `run-cc.mjs`, `run-cc2.mjs`.
- Competitor download observed: **no**. Blocker: guest Convert hit the daily 10-conversion-credit quota wall ("buy credits to continue"); no login or payment used, so conversion, processing state, result screen, and output download on CloudConvert are unverified. Options dialog contents and pre-convert controls were observed directly and are recorded above.
- Note: the quota may be shared per egress IP, so parallel audits from the same machine may have contributed; the wall itself is genuine observed behaviour, not an inference.
- In-app harness browser was unavailable (no desktop app attached), so the audit used Playwright-driven Chromium instead; all competitor claims above come from live page fetches and scripted interaction, and no competitor behaviour was invented.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
