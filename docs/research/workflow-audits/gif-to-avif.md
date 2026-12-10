# Workflow audit — gif-to-avif (Convert GIF to AVIF, image)

- Slug: `gif-to-avif`
- Category: image conversion pair (GIF → AVIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/gif-to-avif/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/gif-to-avif/
- Competitor: CloudConvert, https://cloudconvert.com/gif-to-avif (direct URL, no redirect)
- Fixture used: `tests/fixtures/image-tools/rgba.gif` (48×24, transparency) for the main
  pass; `tests/fixtures/image-tools/motion.gif` (48×24, animated) for the edge case
- Access state: guest on both sites (no login on either)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

1. **Landing / upload screen.** Hero heading plus a short paragraph describing online
   image conversion and pointing at resolution/quality/size options. Two format
   cards (GIF in, AVIF out, each clickable to change format) with a direction
   indicator between them. Central dropzone: cloud-upload icon, "Select your file
   to convert / or drop your file here", a "Select File" button and a source-picker
   chevron (URL/Drive/Dropbox-style sources). Below, two info cards summarize the
   GIF and AVIF formats with links to the generic GIF/AVIF converter pages.
2. **Configure (queue) screen.** After choosing `rgba.gif`, a queue row appears:
   "GIF TO AVIF", filename, "155 B · GIF Image". Row-level buttons: "Options",
   and a remove control. Under the queue: "1 file ready to convert", plus
   "Convert with AI", "Add more files", and a primary "Convert" button.
3. **Options dialog.** "Options" opens a dialog with tab buttons "Resolution" and
   "Image". Observed fields: Width and Height (empty number inputs) and a Strip
   metadata toggle (Yes/No). "Apply" and "Close" buttons. The page copy advertises
   resolution, quality, and file-size controls; width/height/strip were directly
   observed, while dedicated quality/file-size fields were not individually
   verified in this dialog state.
4. **Processing state.** Clicking "Convert" moves the row into a working state.
5. **Result screen.** Not reached: the job immediately went to a FAILED row state
   reading "Your account has run out of conversion credits", with a banner that
   the daily allowance (10 conversion credits for guests) was used up and an
   offer to buy credits ("Buy credits"). The queue ("1 file ready to convert",
   "Add more files", "Convert") stays on screen for retry.
6. **Download behaviour.** Not observed — blocked by the credits wall (see above).
   No file was produced, so filename/format/size prompts could not be recorded.
7. **Reset / add-more behaviour.** "Add more files" (batch queueing) and per-row
   removal are present; post-conversion reset could not be verified because no
   conversion completed.
8. **Errors / limits behaviour.** The credits failure is shown inline on the job
   row (FAILED + out-of-credits explanation) rather than as a modal. Wrong-type
   uploads and oversize files were not probed on the competitor (one upload only,
   to stay within guest limits).

## Control inventory (competitor, guest-verified unless noted)

- Format-in card "GIF" (button, opens format picker) — not clicked through.
- Format-out card "AVIF" (button, opens format picker) — not clicked through.
- Dropzone + "Select File" (button, opens file picker; hidden `input[type=file]`,
  multiple) — used for upload; accepted the `.gif` fixture.
- Source chevron (button, alternate file sources) — observed, not opened.
- Queue row: file name, size, detected type ("155 B · GIF Image") — read-only.
- "Options" (button per row) — opens options dialog (see step 3).
- Width / Height (number inputs, empty = keep source) — observed, not submitted.
- Strip metadata Yes/No (toggle buttons, default Yes) — observed, not changed.
- "Apply" / "Close" (dialog buttons) — dialog closed via Escape; Apply not used.
- "Convert with AI" (button) — observed, not used.
- "Add more files" (button, batch upload) — observed, not used.
- "Convert" (primary button) — clicked; triggered the credits failure.
- "Buy credits" (link/button in the failure banner) — observed, not followed.
- Header: Tools, API, Pricing, Sign in, Sign up, theme toggle — observed only.

## Download behaviour (competitor)

- Competitor download: **no** (paywall/credits wall).
- The guest conversion failed with an out-of-credits message before any output
  existed. Filename, format, size prompts, ZIP-vs-single, and share/continue
  actions are all unverified — never invent them.

## Errors / limits (competitor)

- Guest quota: 10 conversion credits/day; this session's single 155-byte
  conversion was refused with FAILED + "account has run out of conversion
  credits" plus a buy-credits upsell. Treated as a hard blocker for the
  download step, not as a product fact about registered users.

## Our current workflow (Scribbleminds, verified end to end)

1. **Public landing** (`/image-tools/gif-to-avif/`): H1 "Convert GIF to AVIF",
   "Choose GIF" file button plus drag-and-drop zone ("GIF (.gif) · 1 file ·
   16 MB per file"), a "Convert GIF to AVIF" button, a limits block (still and
   animated GIF accepted; AVIF is lossy and keeps transparency; animated input
   exports its first displayed frame; max 48 frames / 12M animation pixels;
   4096 px per side / 12.5 MP; 8-bit sRGB export; metadata stripped), numbered
   steps, FAQ (transparency kept; animation not kept — first frame only;
   quality 85; limits; on-device privacy; free), related tools, and an empty
   "Your result" panel.
2. **App workspace** (`/app/gif-to-avif/`): same converter; observed buttons —
   Choose GIF, Clear selection, Upload again, Convert GIF to AVIF, Close,
   Check sign-in, Upload and create link, Copy link. Inputs: file input,
   recipient-email + link-expiry + private-link controls for sharing.
3. **After upload** (`rgba.gif`): preview thumbnail on checkerboard (alpha)
   background, file chip, Convert enabled. Screenshot `ours-03-after-upload.png`.
4. **Processing:** click Convert → local worker runs (ImageMagick WASM,
   in-tab). No progress readout beyond the working state; 35 s client timeout
   with a "took too long" message. Screenshot `ours-04-processing.png`.
5. **Result:** "Your result" fills in with `rgba.avif · 515 B · 48 × 24 px`,
   a "Download image" anchor (blob URL, `download="rgba.avif"`), and Share
   privately. Clicking Download saved a valid AVIF
   (`0000001c6674797061766966` = `…ftypavif`). Flow also works identically from
   the public page controls. Screenshot `ours-05-result.png`.
6. **Reset:** "Upload again" / "Clear selection" return the form to the empty
   state; no multi-file path (single-file tool by design).
7. **Edge case A — animation (`motion.gif`):** converts and downloads
   `motion.avif` (496 B, 48×24). Output is a still: the first displayed frame
   only, matching the documented limit ("Animated input exports its first
   displayed frame", WebP is the animation-preserving target). No separate
   animation warning appears at result time beyond the limits text.
8. **Edge case B — invalid file (`not-an-image.txt`):** rejected before
   conversion with an inline message: "not-an-image.txt" is not a supported
   file type. Choose GIF (.gif). Screenshot `ours-08-invalid.png`.
9. **Encoding facts (source-verified):** AVIF output at fixed quality 85,
   original display dimensions, alpha preserved (no white-flattening, unlike
   JPG), `images[0]` encoded for multi-frame input, metadata stripped, 8-bit
   sRGB.

## Gap analysis

- P0 (missing/broken): none observed. Upload → convert → download works on
  both routes for still and animated GIF, invalid files are rejected cleanly,
  and downloads are valid AVIF files.
- P1 (usability / parity):
  1. No output controls. Competitor offers Width/Height, metadata stripping
     choice, and advertised quality/file-size options; ours is fixed (quality
     85, source dimensions, always strip). Users wanting smaller files or
     resized output must discover Compress/Resize separately.
  2. Single-file only. Competitor queues batches ("Add more files"); ours takes
     one file per run.
  3. Animation is silently still. The first-frame-only behaviour is documented
     in limits/FAQ but nothing at upload or result time tells the user "frame
     1 of N exported" or points animated-GIF users to GIF→WebP.
- P2 (polish):
  1. Result panel shows size/dimensions but no encoding facts (quality 85,
     transparency kept) that would reassure users comparing with the source.
  2. Download filename is always `<base>.avif`; duplicates append `-2`, which
     is fine but unadvertised.

## Intern implementation spec

- Keep the current screens/states: landing with dropzone → post-upload preview
  with Convert → working state → result card (filename · size · dimensions +
  Download image + Share privately) → Upload again / Clear selection reset.
  No new screen is required for this audit; changes below are additive.
- If output options are added later, mirror the competitor's structure with
  original wording: a settings disclosure with Width and Height (blank = keep
  source dimensions, capped at 4096 px / 12.5 MP) and a metadata-strip toggle
  (default on, matching current always-strip behaviour). Suggested labels:
  "Maximum width (optional)", "Maximum height (optional)", "Remove metadata".
  Validate non-numeric/oversize entries inline before Convert is enabled.
- Add an animation notice: when an uploaded GIF has more than one frame, show
  one line under the preview such as "Animated GIF: only the first frame will
  be saved. To keep the animation, use GIF to WebP instead." Show the same
  one-liner in the result card. Wording must stay original; do not copy
  competitor text.
- Keep single-file scope; do not build batch queueing in this task.
- Keep conversion on-device with the current ceilings (16 MB/file, 48 frames,
  12 M animation pixels, 4096 px side, 12.5 MP, 35 s timeout) and the current
  error strings; surface the existing "first displayed frame" limit text
  unchanged.
- Responsive/keyboard: file input stays keyboard-reachable with a visible
  label; Convert is disabled until a valid file is chosen; result Download is
  a real anchor with a filename; status and error text live in an aria-live
  region; previews keep alt text and the checkerboard alpha background.
- Edge cases to handle: transparent GIF (alpha must survive — add a
  transparency fixture assertion), animated GIF (first frame only + notice),
  non-GIF upload (existing inline rejection), oversize/dimension-busting input
  (existing dimension message), worker/timeout failure (existing retry path).

## Acceptance checklist

- [ ] Uploading `tests/fixtures/image-tools/rgba.gif` and clicking Convert
      yields a downloadable `.avif` that identifies as AVIF and keeps the
      48×24 dimensions and transparency.
- [ ] Uploading `tests/fixtures/image-tools/motion.gif` yields a still AVIF
      (first frame) plus a visible "first frame only" notice pointing to
      GIF→WebP for animation.
- [ ] Uploading a non-GIF file shows the unsupported-type message and never
      enables conversion.
- [ ] Result card shows filename, byte size, and dimensions; Download saves as
      `<original-base>.avif`.
- [ ] No file bytes leave the browser except via explicit Share privately;
      metadata is stripped.
- [ ] Landing states the still+animated input support, first-frame export,
      transparency retention, and the size/dimension/frame ceilings.
- [ ] Keyboard-only flow (choose → convert → download) works; errors are
      announced.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/gif-to-avif/`):
  - Ours: `ours-01-public-landing.png`, `ours-02-app-landing.png`,
    `ours-03-after-upload.png`, `ours-04-processing.png`, `ours-05-result.png`,
    `ours-06-motion-upload.png`, `ours-07-motion-result.png`,
    `ours-08-invalid.png`
  - Competitor: `cc-01-landing.png`, `cc-02-after-upload.png`,
    `cc-03-options.png`, `cc-03b-options-image-tab.png`,
    `cc-04-processing.png`, `cc-05-result.png` (credits-failure state)
  - Downloads kept alongside: `ours-download-rgba.avif` (515 B, ftypavif
    magic verified), `ours-motion-download-motion.avif` (496 B)
  - Runner scripts `audit-*.mjs` document the automation method.
- Competitor download observed: **no** — guest quota exhausted (10 daily
  credits used up; FAILED row + buy-credits banner). Filename/format/size
  prompts and share/continue actions on CloudConvert are unverified.
- Our download observed: **yes** — `rgba.avif` (515 B) and `motion.avif`
  (496 B), both valid AVIF, no login, no payment, no watermarks.
- Method note: the in-app browser was unavailable in this session, so the
  walkthrough was driven with headless Playwright (cached Chromium) against
  the running dev server and the live competitor page. Every competitor claim
  above comes from observed DOM/text/screenshots; unreached steps are marked
  blocked, not described.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
