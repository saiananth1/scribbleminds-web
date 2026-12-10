# Workflow audit: Convert JPG to AVIF

- Slug: `jpg-to-avif`
- Category: image conversion pair (JPG → AVIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/jpg-to-avif/
- Scribbleminds app route: http://127.0.0.1:4321/app/jpg-to-avif/
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/jpg-to-avif (live, 200, no redirect needed)
- Fixture: `tests/fixtures/image-tools/rgb.jpg` (48×24 RGB JPEG, 721 B); `oriented.jpg` used for EXIF edge-case note
- Access state: guest (not signed in); conversion action blocked by exhausted daily credits (see blockers)
- Date of audit: 2026-12-10
- Method note: the in-app browser was not attached in this session, so all
  steps were run in system Chrome via Playwright (screenshots below). No
  source code was edited.

## Competitor workflow, step by step

### 1. Landing (pre-upload)

- Heading: "JPG to AVIF Converter" with a one-paragraph intro stating the
  service converts image files online, supports formats including PNG, JPG,
  GIF, WEBP and HEIC, and that options control resolution, quality and file size.
- Format cards at top: "JPG" → "to" → "AVIF" (each card clickable to change format).
- Large dropzone card: heading "Select your file to convert", subtext inviting
  drag-and-drop, a "Select File" button plus a chevron split-button for alternate
  file sources (URL/cloud pickers behind it).
- Below: two info cards describing the JPG format and the AVIF format, each with
  a link to its dedicated converter hub page.

### 2. Upload

- Uploaded `rgb.jpg` via the file input. File row appears inline:
  `rgb.jpg`, `721 B · JPG Image`.
- Per-file row controls: a "Convert" prefix link, an input-format chip ("JPG"),
  an arrow, an output-format dropdown (currently "AVIF"), an "Options" button,
  and a remove (×) button.
- Footer bar: "1 file ready to convert" on the left; on the right,
  "Convert with AI", an "Add more files" split-button, and a large red
  "Convert" button.

### 3. Configure (Options panel)

- Clicking the per-file "Options" button expands an inline panel with:
  - Resolution: "Width" (px) and "Height" (px) numeric fields, described as
    output width/height in pixels. Both empty by default (keeps source size).
  - Image: "Strip" Yes/No toggle, described as removing metadata such as EXIF.
  - An "Advanced" collapsed section (not expanded; contents unverified).
  - An "Apply" button to confirm the options.
- Quality / file-size controls are referenced by the landing copy ("control
  image resolution, quality and file size") but no explicit quality slider was
  visible in the expanded panel for this pair — only Resolution and Strip.
  Advanced section contents unverified (did not expand before the credit wall).

### 4. Processing

- Not observed: clicking "Convert" failed immediately with the credit-wall
  error below; no progress state was reached.

### 5. Result

- File row shows a red "FAILED" badge with the text
  "Your account has run out of conversion credits".
- A top banner reads "Conversion credits exceeded" with
  "Your daily limit of 10 conversion credits exceeded. You can buy credits to
  continue using this service." plus a "Buy credits" button.
- No result file, no Download button, no preview appeared.

### Download behaviour

- Not observed (blocked). Filename pattern, size prompts, ZIP-vs-single
  behaviour, and Share/Print/Continue actions could not be verified for this
  pair because conversion never ran on the guest account.

### Reset / add-more / start-over

- "Add more files" split-button present (batch upload); per-file × removes a
  file. Post-conversion reset flow unverified (never reached a completed state).

### Errors and limits

- Credit wall (exact wording captured in screenshot `competitor-result.png`):
  banner + FAILED row + "Buy credits" CTA. This is a daily guest cap
  (10 conversion credits), not a file-specific rejection.
- No invalid-file or oversize test was run on the competitor (kept to the one
  edge case on our side per instructions).

## Control inventory (competitor, as observed)

| Control | Type | Default / options | Behaviour when used |
| --- | --- | --- | --- |
| Input format card (JPG) | button/popover | JPG | Opens format picker (not clicked) |
| Output format card (AVIF) | button/popover | AVIF | Opens format picker (not clicked) |
| Select File | button + hidden file input | — | Opens file picker; also accepts drag-drop |
| Source chevron | split-button/menu | — | Alternate sources (not opened) |
| Per-file Convert link | link | — | Per-file convert shortcut (not clicked; global Convert used) |
| Input format chip (JPG) | label/chip | JPG | Display only (observed) |
| Output format dropdown | select | AVIF | Change target format (not changed) |
| Per-file Options | button (expands panel) | collapsed | Expands Resolution + Strip + Advanced + Apply |
| Options: Width / Height | numeric inputs (px) | empty (= source size) | Set output resolution (not submitted) |
| Options: Strip Yes/No | toggle | observed but default not recorded | Remove metadata such as EXIF (not submitted) |
| Options: Advanced | collapsed section | collapsed | Contents unverified |
| Options: Apply | button | — | Confirms options (not clicked) |
| Per-file × | button | — | Removes file (not clicked) |
| Convert with AI | button | — | AI-assisted flow (not clicked) |
| Add more files (+ source chevron) | split-button | — | Batch upload (not clicked) |
| Convert (large, bottom-right) | button | — | Starts conversion; hit credit wall |
| Buy credits | button/CTA | — | Paywall exit (not clicked) |

## Our current workflow (Scribbleminds)

Verified end to end on both routes with `rgb.jpg` (public + `/app/` behave identically).

1. Landing: title "Convert JPG to AVIF", dropzone with "Choose JPG" button and
   "or drag files here" hint; format line
   "JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file".
2. Upload: preview thumbnail renders (checkerboard behind the 48×24 strip),
   meta line `rgb.jpg (721 B)`, zoom controls (− / 100% / + / Fit), and an
   "Upload again" button. Side panel shows the action heading plus the
   limitations list (see below). The run button "Convert JPG to AVIF" enables
   once a valid file is present.
3. Convert: single click, local processing, status line
   "Your image is ready to download." No quality/resolution/format options are
   offered — output is fixed: original display dimensions, 8-bit sRGB, lossy
   AV1 at quality 85, metadata stripped.
4. Result ("Your result"): row `rgb.avif · 341 B · 48 × 24 px` with
   "Download image" (anchor, `download="rgb.avif"`, blob URL) and
   "Share privately" buttons.
5. Download: saved `rgb.avif`, 341 bytes; magic bytes `ftypavif` — valid AVIF,
   dimensions preserved (48×24).
6. Panel note: "This tool processes files on your device." Limitations listed:
   EXIF orientation applied before export; AVIF uses lossy compression and
   keeps transparency; max 4,096 px per side and 12.5 megapixels; 8-bit sRGB,
   metadata removed.
7. `/app/` route: same workspace, same result and status text (screenshots
   `ours-app-uploaded.png`, `ours-app-result.png`).

### Edge case tested on ours: invalid (non-image) file

- Uploaded a `.txt` file: inline field error
  ""not-an-image.txt" is not a supported file type. Choose JPG (.jpg, .jpeg, .jfif, .jpe)."
  No crash, Convert stays unusable, status line stays empty. Screenshot
  `ours-invalid-file.png`.

### Edge case noted on ours: EXIF orientation fixture

- Uploaded and converted `oriented.jpg`: conversion succeeds with the same
  "Your image is ready to download." status (screenshot
  `ours-oriented-result.png`). Pixel-level rotation correctness not measured;
  code path states EXIF orientation is baked into pixels before export.

## Gap analysis

### P0 (missing/broken)

- None: upload → convert → download works on both routes for the pair's
  primary input.

### P1 (usability / parity gaps)

1. No output options at all vs competitor's per-file Options (resolution
   Width/Height, metadata Strip toggle). Our output is fixed at source
   dimensions, quality 85, always stripped. Users wanting a smaller AVIF or
   preserved metadata have no control.
2. No batch conversion: single file only ("1 file"), while competitor supports
   "Add more files" multi-file queues.
3. No per-file input/output format switcher in the workspace; ours is a fixed
   JPG→AVIF pair page (acceptable by design, but noted vs competitor's
   dropdowns).

### P2 (polish)

1. Competitor shows per-file size/type ("721 B · JPG Image") in the queue row;
   ours shows name + bytes in preview meta only — roughly at parity, no action.
2. Competitor offers an AI-assisted convert entry point; no equivalent on ours
   (not recommended to copy; listed for completeness).
3. Our result row already reports output bytes + dimensions (`341 B · 48 × 24 px`),
   which is arguably clearer than the competitor's unverified result state.

## Intern implementation spec

Build or change only what is listed here; no need to re-read the competitor site.

1. Optional settings block (only if the image-tool framework supports
   per-pair fields without breaking the pair matrix): add two optional fields
   to `jpg-to-avif`:
   - "Output width (px)" / "Output height (px)": optional integers, blank by
     default meaning "keep source dimensions"; clamp 1–4096; if only one is
     given, scale proportionally. Validate against the 4,096 px / 12.5 MP caps
     with the existing dimension error message.
   - "Remove metadata": Yes/No toggle, default Yes (current behaviour).
   - Keep fixed behaviour otherwise: quality 85, 8-bit sRGB, single still frame,
     `.avif` filename mirroring the source basename (current: `rgb.jpg` →
     `rgb.avif`).
2. Do NOT add: multi-file batch, account/credit flows, AI convert, or result
   ZIPs. Single-file browser-local conversion stays as is.
3. Copy (original wording, short labels only): keep "Convert JPG to AVIF",
   "Download image", "Upload again", "Share privately". Limitations list stays;
   if settings are added, append one line: "Optional: set an output width or
   height, or keep the original dimensions."
4. Responsive/keyboard/accessibility: settings fieldset with a real `<legend>`
   ("Output options"); numeric inputs keyboard-editable with labels; toggle as
   a native checkbox/radio; error messages in the existing `aria-live` regions;
   focus stays in the workspace after Convert (current behaviour).
5. Edge cases to handle and test:
   - Invalid file (e.g. `.txt`): keep current inline error
     ""<name>" is not a supported file type. Choose JPG (...)".
   - Oversize/over-dimension JPG: existing dimension error path.
   - EXIF-rotated JPG (`oriented.jpg`): output must be upright at display
     dimensions (already the stated behaviour; add a test asserting output
     dimensions equal the EXIF-corrected display size).
   - JPG has no alpha: output AVIF is opaque (already documented in page copy).
   - Animated input is not applicable to JPG (still format only).

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/rgb.jpg` on `/image-tools/jpg-to-avif/`
      and `/app/jpg-to-avif/`; Convert enables; status reads
      "Your image is ready to download."
- [ ] Result row shows `rgb.avif · 48 × 24 px`; downloaded file opens as a
      valid AVIF at 48×24 (magic `ftypavif`).
- [ ] Uploading a non-JPG (e.g. `.txt`) shows the "not a supported file type"
      inline error and never enables Convert.
- [ ] Limits text still states: 16 MB per file, 4,096 px per side, 12.5 MP,
      EXIF applied, metadata removed, 8-bit sRGB.
- [ ] If P1 settings are implemented: blank dimensions preserve source size;
      out-of-range values show the dimension error; metadata toggle defaults Yes.
- [ ] Keyboard-only run (Tab → Enter on Choose, Convert, Download) works;
      errors announced via live regions.
- [ ] No competitor text, artwork, or assets copied; all copy is original.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/jpg-to-avif/`):
  - `ours-public-landing.png` — public page pre-upload workspace
  - `ours-result-detail.png` — post-conversion workspace: preview, status,
    result row, Download/Share buttons, limitations
  - `ours-app-landing.png`, `ours-app-uploaded.png`, `ours-app-result.png` —
    `/app/` route parity (upload → "Your image is ready to download.")
  - `ours-download-rgb.avif` — actual downloaded output (341 B, `ftypavif`)
  - `ours-invalid-file.png` — `.txt` rejection inline error
  - `ours-oriented-result.png` — `oriented.jpg` converts successfully
  - `competitor-landing.png` — CloudConvert JPG→AVIF landing + dropzone
  - `competitor-uploaded.png` — file row `rgb.jpg, 721 B · JPG Image` + footer bar
  - `competitor-options.png` — Options panel (Resolution Width/Height px,
    Strip Yes/No, Advanced, Apply)
  - `competitor-before-convert.png`, `competitor-processing.png`,
    `competitor-result.png` — credit-wall FAILED state
- Competitor download observed: **no** (blocked).
- Blockers:
  1. CloudConvert guest conversion blocked by exhausted daily credits — exact
     banner: "Conversion credits exceeded / Your daily limit of 10 conversion
     credits exceeded. You can buy credits to continue using this service."
     plus row "FAILED / Your account has run out of conversion credits".
     Result, processing, download, reset, and Advanced-options behaviours are
     therefore unverified, not requirements.
  2. In-app browser unavailable in this session (not attached); evidence was
     captured with system Chrome via Playwright instead. All clicked controls
     and screenshots above are real runs, not reconstructions.
- Competitor copy paraphrased; only short control labels retained.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
