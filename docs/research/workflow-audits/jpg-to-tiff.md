# Workflow audit: jpg-to-tiff (Convert JPG to TIFF)

- Slug: `jpg-to-tiff`
- Category: image conversion pair (JPG → TIFF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/jpg-to-tiff/
- Scribbleminds app route: http://127.0.0.1:4321/app/jpg-to-tiff/
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/jpg-to-tiff (canonical, no redirect; fallback not needed)
- Fixture used: `tests/fixtures/image-tools/rgb.jpg` (48×24 RGB, 721 bytes; `oriented.jpg` exists for EXIF note)
- Access state: guest on both sites (no login). Competitor guest conversion quota exhausted (see blockers).
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All competitor copy below is paraphrased; only short control labels are quoted verbatim.

1. **Landing / upload screen.** Hero heading ("JPG to TIFF Converter") plus one line explaining online conversion with controls for resolution, quality and file size. A format switcher shows "JPG TO TIFF". Below is a drop zone ("Select your file to convert or drop your file here") with a "Select File" button. Below the fold: short encyclopedia-style blurbs for JPG and TIFF with links to the generic JPG/TIFF converter pages, then standard footer (Company / Resources / Legal / Contact). No settings are visible before upload.
2. **File selected (pre-convert).** After uploading `rgb.jpg`, the page lists the file row ("rgb.jpg, 721 B · JPG Image") with per-file controls: a "Convert" dropdown (target format), a "JPG TIFF" direction indicator, and an "Options" button. A status line reads "1 file ready to convert". Bottom bar: "Convert with AI", "Add more files", and a primary "Convert" button. Screenshot: `08-competitor-uploaded.png`.
3. **Configure screen (Options dialog).** Clicking "Options" opens a panel with: "Resolution" (Width [px], Height [px], described as output size in pixels), "Image" section with "Strip" Yes/No (removes metadata such as EXIF), an "Advanced" collapsed section, and an "Apply" button. No quality slider is shown for this pair (TIFF output). Screenshot: `09-competitor-options.png`.
4. **Processing state.** Clicking the bottom "Convert" button starts the job; the file row shows a progress state. In this audit the job immediately ended FAILED (see blockers).
5. **Result screen.** Not reachable in this audit — the conversion failed before producing a result row, so no result/download/preview UI was observed.
6. **Download behaviour.** Not observed (blocked). No download button, filename, ZIP-vs-single prompt, or Share/Print/Continue actions were reached.
7. **Reset / add-more / start-over.** "Add more files" control is present in the pre-convert bar (not clicked through, since the single-file job already exhausted the path). Not verified further.
8. **Error and limit behaviour (observed).** After clicking Convert, the file row showed "FAILED" with the message "Your account has run out of conversion credits" plus a banner: "Conversion credits exceeded — Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." with a "Buy credits" button. Screenshot: `10-competitor-processing.png`. Guest quota is IP/shared-pool based, so even the first conversion in this session was rejected.

## Control inventory

### Competitor (CloudConvert /jpg-to-tiff, guest)

| Control | Type | Default / options | What happens |
|---|---|---|---|
| Format switcher (JPG → TIFF) | direction indicator | JPG to TIFF | Indicates conversion direction; switching format navigates to another pair page |
| Drop zone + "Select File" | file picker | — | Opens OS file dialog; also accepts drag-drop. `rgb.jpg` accepted and listed |
| Per-file "Convert" dropdown | select | TIFF | Target format for that file |
| "Options" | button opening dialog | — | Opens settings panel (see below) |
| Options → Width / Height | numeric inputs (px) | blank (original size) | Output width/height in pixels |
| Options → Strip Yes/No | toggle | (observed, default not recorded) | Remove metadata such as EXIF |
| Options → Advanced | collapsed section | — | Not expanded in this audit |
| Options → Apply | button | — | Closes panel, keeps settings |
| "Convert with AI" | button | — | Alternative AI flow; not clicked |
| "Add more files" | button | — | Batch upload; not exercised |
| Bottom "Convert" | primary button | — | Starts server-side conversion; here it produced the credits-exceeded failure |
| "Buy credits" | link/button on error banner | — | Paywall path; not followed |

### Ours (Scribbleminds /image-tools/jpg-to-tiff/ and /app/jpg-to-tiff/)

| Control | Type | Default / options | What happens |
|---|---|---|---|
| "Source image / Choose JPG" drop zone | file picker + drag-drop | accepts `.jpg .jpeg .jfif .jpe`, 1 file, 16 MB max | Uploaded `rgb.jpg` listed in selection area; workspace preview appears (`04-ours-workspace.png`) |
| "Convert JPG to TIFF" | primary run button | — | Runs local WASM encode; status "Your image is ready to download." |
| "Download image" | download link-button | filename `rgb.tiff` | Downloads converted file (verified: 352 bytes, TIFF magic `II*\0`, 48×24 RGB) |
| "Share privately" (Share result) | button next to download | — | Opens private-link dialog (expiring link locked to one verified email); not executed |
| Clear/remove selection | button | — | Clears file, hides workspace (standard workflow shell) |
| App rail (Compress/Convert/Organize/Edit/Sign/More, Documents, Account) | nav | — | Workspace navigation; same on both routes |
| No quality/size/resolution options | n/a | — | Pair exposes zero conversion settings by design (fixed: original dimensions, Zip compression, 8-bit sRGB) |

## Our current workflow

1. **Landing.** Public page shows H1 "Convert JPG to TIFF", the workflow panel (drop zone + limits line "JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file"), format-behaviour notes (EXIF rotation applied, metadata stripped), a 4-step how-to, FAQ, related tools. App route shows the same workspace in the slim `/app/` shell. Screenshots: `01-ours-public-landing.png`, `02-ours-app-landing.png`.
2. **Upload.** Choosing `rgb.jpg` lists the file and shows the image preview workspace. Screenshot: `04-ours-workspace.png`.
3. **Processing.** Clicking "Convert JPG to TIFF" encodes locally (near-instant for the fixture; status text announces processing then success). No option controls exist on this pair.
4. **Result.** Result row shows filename, byte size, dimensions, and (for viewable types) a preview image; "Download image" plus "Share privately". Screenshot: `05-ours-result.png`. Verified download `rgb.tiff` opens as 48×24 RGB TIFF.
5. **Download behaviour.** Single-file direct download, `download` attribute filename `<base>.tiff` (deduplicated with `-2` suffix on collisions per `process-image.ts`). No ZIP, no prompts. Share flow available as an alternative.
6. **Errors/limits (verified).** Wrong-bytes file named `wrong.jpg` → alert "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Screenshot: `06-ours-invalid.png`. Published limits: 16 MB/file, 4,096 px per side, 12.5 MP; EXIF orientation applied (covered by `image-tools.spec.ts` EXIF/first-page test on the same engine); JPG has no alpha so output is opaque.

## Gap analysis

- **P0 (missing/broken):** None found. Upload → convert → download works end to end for the pair's fixture; error path works.
- **P1 (usability):**
  1. No output-size control: competitor offers Width/Height + metadata-strip toggle in Options; ours is fixed at original dimensions with metadata always stripped. Users wanting a smaller TIFF must make a second trip to Resize Image (the public page does link it, which mitigates this).
  2. Competitor failure mode is quota/paywall messaging; ours has no equivalent concept (local processing), which is a strength — but our dimension/byte-limit errors could link to Resize/Compress helpers the way the marketing section already cross-links sibling tools.
- **P2 (polish):**
  1. Result preview: TIFF blobs are not in the previewable mime list (`png/jpeg/webp` only), so the result row shows no thumbnail — expected, but a generic file icon or dimension badge would confirm success visually.
  2. TIFF-specific reassurance (single page, Zip compression, opaque output) currently lives in marketing copy/limits; a one-line note in the result area would close the loop for print/archival users.

## Intern implementation spec

No new screens are required; the pair works. If the P1/P2 items are picked up, implement exactly this:

1. **Optional width/height fields (only if a follow-up asks for parity):** add two numeric inputs to the pair's settings grid labelled "Max width (px)" and "Max height (px)", blank = keep original, validated as positive integers ≤ 4096; rejection message reuses the existing dimensions string. Do not add a quality slider (TIFF output here is lossless). Keep metadata stripping unconditional and say so in the limits list.
2. **Wording (original, do not copy CloudConvert text):** limits already state "Images can have up to 4,096 pixels on either side and 12.5 megapixels." Result-area note suggestion: "Single-page TIFF, lossless Zip compression, original dimensions."
3. **Responsive/keyboard/accessibility:** settings grid already collapses to one column under 768 px; any new inputs must use the shared `ToolField` with labels, `aria-invalid` handling, and error links as in `browser-workflow.ts`. Convert button stays full-width on mobile.
4. **Edge cases to handle:** invalid bytes (already handled); oversized dimensions (already handled); EXIF-rotated JPG (engine applies orientation — keep); `.jfif`/`.jpe` aliases (already accepted); multi-select is capped at 1 file (already enforced).

## Acceptance checklist

- [ ] `rgb.jpg` (48×24) converts and downloads as `<base>.tiff`, verified TIFF magic bytes and 48×24 dimensions
- [ ] Non-image bytes with a `.jpg` name show the "could not be read" alert and no download link appears
- [ ] EXIF-oriented JPG exports at display orientation (covered by engine test in `tests/image-tools.spec.ts`)
- [ ] Limits enforced: >16 MB file rejected; >4096 px side / >12.5 MP rejected with dimensions message
- [ ] Download filename preserves base name with `.tiff` extension; collisions deduplicated
- [ ] Both `/image-tools/jpg-to-tiff/` and `/app/jpg-to-tiff/` return 200 with identical workspace behaviour
- [ ] No network upload occurs during conversion (local WASM only)

## Evidence and blockers

- Screenshots in `.scratch/workflow-audits/jpg-to-tiff/`: `01-ours-public-landing.png`, `02-ours-app-landing.png`, `03-competitor-landing.png`, `04-ours-workspace.png`, `05-ours-result.png`, `06-ours-invalid.png`, `07-competitor-afterload.png`, `08-competitor-uploaded.png`, `09-competitor-options.png`, `10-competitor-processing.png` (credit-exhausted error state). Helper scripts (`shots.mjs`, `run.mjs`, `verify.mjs`, `comp*.mjs`) and verified output `rgb-output.tiff` kept alongside.
- Our download verified: `rgb.tiff`, 352 bytes, little-endian TIFF (`49 49 2A 00`), 48×24 RGB — matches source dimensions and red-pixel content per the repo's conversion test matrix.
- Competitor download: **not observed (no)**. Guest conversion blocked by exhausted shared conversion credits ("Conversion credits exceeded… daily limit of 10… Buy credits"; file row "FAILED — Your account has run out of conversion credits"). No login was performed (per audit rules), so authenticated download behaviour is unverified. Do not treat competitor download/quality behaviour as a requirement.
- Competitor edge cases (e.g. invalid file, EXIF handling): not reachable without spending credits — recorded only as far as actually run above.
- Browser note: no interactive desktop browser was attached in this session, so all navigation/uploads were driven via headless Playwright against the same URLs; page content and screenshots are real and retained.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
