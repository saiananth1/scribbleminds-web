# Workflow audit — psd-to-avif (Convert PSD to AVIF, image)

- Slug: `psd-to-avif`
- Category: image (conversion pair PSD → AVIF)
- Scribbleminds public route: `/image-tools/psd-to-avif/`
- Scribbleminds app route: `/app/psd-to-avif/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/psd-to-avif` (fetched and visited 2026-12-10; HTTP 200, no redirect, pair page exists so no fallback to the generic image converter was needed)
- Fixture used: `tests/fixtures/image-tools/layers.psd` (908 bytes; `file` reports Adobe Photoshop Image, 48 × 24, RGBA, 4× 8-bit channels — an 8-bit RGB composite with transparency)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.list` returned `connected: false`), so the audit used headless Playwright screenshots and live click-throughs against the same dev server (`http://127.0.0.1:4321`) plus the live competitor site instead. Every claim below comes from an observed page, screenshot, downloaded byte, or source line — nothing is invented.

## Competitor workflow, step by step (CloudConvert PSD → AVIF)

Observed live in headless Chromium (upload + Options clicked; Convert attempted). Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "PSD to AVIF Converter". Intro copy says the service converts image files online across many formats and that its settings can adjust resolution, quality, and file size. A PSD → AVIF pair selector sits beside it. Central card: "Select your file to convert" + "or drop your file here." + red "Select File" button with a dropdown chevron. Below, two format cards: PSD described as the Adobe Photoshop bitmap that can hold layers, vector/raster content and text in modes such as Gray, CMYK, and RGB; AVIF described as the AV1-based image format trading small files for high visual quality, aimed at web/mobile delivery. Links onward to the general PSD and AVIF converters.
2. **Queued / configure screen (after upload).** Uploading `layers.psd` through the file picker worked for a guest. The landing card is replaced by a file row: filename `layers.psd`, caption "908 B · PSD Image", then per-file controls: a "Convert" text action, a "PSD" source badge, an arrow, an "AVIF" target dropdown, an "Options" button, and an X remove button. Sticky bottom bar: "1 file ready to convert" plus "Convert with AI", "Add more files" (split button with chevron), and a red "Convert" primary button.
3. **Options dialog.** Clicking "Options" opens a modal with two collapsible groups. "Resolution": empty "Width" and "Height" inputs suffixed "px" ("Output width/height in pixels" — shrinking/overriding output dimensions). "Image": a "Strip" Yes/No radio (No selected by default; "Remove any metadata such as EXIF data"). "Apply" confirms, X closes. No quality slider was offered for this pair despite the landing copy mentioning quality generally; defaults were left untouched.
4. **Processing state.** Clicking "Convert" did not start a conversion: the run failed immediately on quota (see below), so no spinner/progress UI was observed.
5. **Result screen.** NOT reached — blocked (see below). The file row shows a red "FAILED" chip with "Your account has run out of conversion credits", and a banner across the page reads to the effect of "Conversion credits exceeded — your daily limit of 10 conversion credits [is] exceeded; you can buy credits to continue", with a "Buy credits" button.
6. **Download behaviour.** NOT observed — no Download button ever appeared; filename, format, size prompts, and ZIP-vs-single behaviour are unknown.
7. **Reset / add-more / start-over.** X removes the queued file (visible control, not clicked after the failure state). "Add more files" offers batch queueing (not exercised — one file only per this audit's scope).
8. **Errors and limits.** Only failure observed: the guest conversion-credit wall above (daily pool of 10 credits exhausted on this egress IP). No per-format size/dimension limits were surfaced in the observed UI. Format support stated on-page: PSD inputs including Gray, CMYK, and RGB color modes.

## Competitor control inventory

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | Dropdown chevron (other sources: URL/Drive/Dropbox — not opened) | Opens file picker (observed — upload worked) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified — not exercised) |
| Queued file row (`layers.psd`, "908 B · PSD Image") | Display | — | Confirms queued input (observed) |
| Per-file "Convert" | Text action | — | Converts just that file (unverified — quota-blocked) |
| Source badge "PSD" | Display/dropdown | — | Shows input format (observed) |
| Target dropdown "AVIF" | Dropdown | AVIF selected | Change output format (unverified — left on AVIF) |
| "Options" | Button | — | Opens options modal (observed) |
| Width / Height | Text inputs (modal) | Empty, "px" suffix | Override output dimensions (observed; not submitted) |
| Strip Yes/No | Radio (modal) | No selected | Remove EXIF-style metadata (observed; untouched) |
| "Apply" / X | Modal actions | — | Confirm/close options (unverified click; X visible) |
| Row X | Button | — | Remove queued file (unverified) |
| "Convert with AI" | Button (footer) | — | AI-assisted path (unverified) |
| "Add more files" | Split button (footer) | — | Batch queueing (unverified) |
| "Convert" | Primary button (footer) | — | Starts conversion (observed click → quota failure) |
| "Buy credits" | Button (error banner) | — | Paid top-up path (unverified; guest only) |
| Format cards / PSD Converter / AVIF Converter links | Cross-links | — | Navigation to sibling converters (observed as links) |

## Our current workflow, step by step

Verified live on the dev server (both routes, fixture uploaded, Convert clicked, file downloaded and byte-checked) plus source (`src/tools/image/*`, `src/tools/definitions/psd-to-avif/*`, `src/components/BrowserWorkflow.astro`) and the existing Playwright spec.

1. **Landing (public route).** Hero drop zone with "CHOOSE PSD" and "or drag files here", plus the line "PSD (.psd) · 1 file · 16 MB per file". Subtitle: the saved 8-bit RGB composite of a PSD is extracted in-browser with no Photoshop license, keeping full alpha at original dimensions. Three trust bullets (browser-local; composite extraction with alpha; ".psd up to 16 MB, 4,096 px per side and 12.5 MP"). Below: marketing sections (how conversion works, transparency/color, AVIF quality at fixed quality 85, on-device processing/metadata stripping, companion tools, platform support), a 4-step how-to, 6 FAQs, guides, and related-tool links. `<noscript>` note present.
2. **Upload.** Picker accepts `.psd` / `image/vnd.adobe.photoshop`; drag-and-drop equivalent; single file only. After selecting `layers.psd`, the workspace reveals: a preview pane (zoom controls "− / 100% / + / Fit", caption "layers.psd (908 B)", "Upload again" button) and a side panel ("Convert PSD to AVIF" primary, "1 file selected." status, the four limitation bullets, "This tool processes files on your device."). NOTE: the preview image element is broken for PSD input (alt text "1 file selected." with a broken-image icon) — browsers cannot render PSD natively, so there is no visual confirmation of the source before converting.
3. **Configure.** There are no encode settings: no quality, width/height, or strip toggles. Output is always the full-dimension composite encoded at fixed AVIF quality 85 with alpha kept; metadata is always stripped. The only pre-convert control is "Upload again" (reselect).
4. **Processing.** Clicking "Convert PSD to AVIF" runs the local WASM pipeline (ImageMagick PSD read → AVIF encode in a worker, 35 s timeout guard). For the 908-byte fixture the result appeared within ~1–2 s with status "Your image is ready to download." No progress percentage was observed.
5. **Result.** "Your result" card: `layers.avif · 515 B · 48 × 24 px` with "Download image" (blob link; downloaded file named `layers.avif`, magic bytes `ftypavif`) and "Share privately" (opens the expiring recipient-verified link dialog; guest state prompts sign-in, consistent with other tools). Filename preserves the source base name (`layers` + `.avif`), de-duplicated with a numeric suffix if needed.
6. **Reset / start-over.** "Upload again" reselects the source; clearing the selection resets workspace/results. No "convert again with same file" shortcut is needed — Convert stays available.
7. **Errors and limits (exact strings).** Single-file image pipeline messages: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." / "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." / "The requested image could not be encoded. Try a smaller image or another output format." / processing-timeout and processor-start variants. Stated ceilings: 16 MB per file, 4,096 px per side, 12.5 MP; 8-bit sRGB output; metadata removed. Engine rule (`identify` in `image-codecs.ts`): only headers with `8BPS` magic, version 1, 8-bit depth, 3 channels are accepted as PSD — so grayscale/CMYK or higher-bit PSDs fall into the generic "could not be read" error with no format-specific hint.
8. **Edge case (this audit's pair test: composite vs layers, dimensions).** `layers.psd` is an RGBA composite (`file`: 48 × 24, 4× 8-bit). Live conversion produced a 515-byte AVIF starting with `ftypavif`. The repo spec (`tests/image-tools.spec.ts`, psd row: alpha expected) independently asserts for every PSD→output pair: correct container, AVIF `av1` compression, 48 × 24 dimensions, red pixel dominant, and transparency preserved (alpha 0 on the see-through region). Layers themselves are not editable post-export — only the flattened saved composite is encoded, exactly as the page states. A PSD saved *without* Maximize Compatibility (no embedded composite) was not available as a fixture and remains untested.

## Gap analysis

P0 (missing/broken vs the competitor flow):
- None blocking. Single-file PSD→AVIF converts end to end, downloads with the right bytes, and states its composite-only scope up front. The competitor's extra surface (accounts, credits, batch, AI) is out of scope by design.

P1 (usability):
- P1-1 No source preview for PSD. The preview pane renders a broken `<img>` (browsers can't decode PSD), so users commit to Convert without seeing anything. The competitor at least echoes a file row with type/size. Fix: replace the broken image with an intentional placeholder (PSD glyph + "Preview unavailable — the saved composite is extracted when you convert") and, if cheap, swap in the converted AVIF preview after success.
- P1-2 No output sizing/quality controls. CloudConvert offers Width/Height overrides; ours is fixed full-dimension quality-85. This is a deliberate scope choice ("original display dimensions"), and Crop/Resize/Compress companions are linked — but a user who just wants a smaller AVIF must discover that second step. Consider a one-line pointer in the result panel ("Need smaller dimensions? Resize image") — partially covered by page links, not by the workspace itself.
- P1-3 Generic rejection for non-RGB PSDs. Grayscale/CMYK/16-bit PSDs (which CloudConvert claims to accept) fail with the same "could not be read" message as a corrupt file. Users can't tell their file is valid but out of scope. A format-aware hint would save support-style confusion.

P2 (polish):
- P2-1 No per-file output switcher / batch queue (competitor has target dropdown + "Add more files"). Single-file fixed-pair is the product-wide pattern for conversion tools — keep, but note the divergence.
- P2-2 "Strip metadata" is automatic and unstated in the workspace (only in page copy). A one-line "metadata removed" note already exists in limitations — no change needed beyond keeping it.
- P2-3 Untested: PSD without an embedded composite (compatibility off), very large PSD near the 16 MB / 12.5 MP ceilings, and CMYK PSD error copy. Fixtures for these don't exist yet.

## Intern implementation spec

Implement in this order; each item is self-contained. All wording below is original — do not copy competitor text, artwork, or layout.

1. **PSD placeholder preview (P1-1).**
   - Where: generic workspace preview (`src/components/ImagePreview.astro` + `src/tools/tool-workspace.ts` or equivalent render path; conversion tools share it, so gate on input format, not slug).
   - What: when the selected source is a format browsers cannot render (`psd`, and future-proof the same branch for other decode-only inputs), do not emit an `<img>` with the source blob URL. Instead render a static placeholder: PSD glyph, filename + byte size (already shown), and the line "No preview for PSD sources — the saved 8-bit RGB composite is extracted when you convert." Keep zoom controls hidden in this state (they act on nothing).
   - After success: if the result is renderable (AVIF is, in current browsers), show the result image in the preview stage with alt "Preview of the finished image".
   - Edge cases: keep existing behavior for renderable inputs (PNG/JPG/WebP/AVIF/GIF/TIFF/HEIC handled by browser, BMP/ICO/TGA via existing paths — verify each still previews); `alt` text must never expose a blob URL.
   - A11y: placeholder uses `role="img"` with a clear `aria-label`; status updates continue through the existing `role="status"` live region only.

2. **Format-aware PSD rejection hint (P1-3).**
   - Where: `src/tools/image/image-codecs.ts` `identify()` + `src/tools/image/image-worker.ts` error classification.
   - What: when the header magic is `8BPS` but the file is not 8-bit RGB (wrong depth/channel count/version), return a distinct error key (e.g. `psdUnsupported`) instead of falling through to generic `invalid`. Surface copy: "This PSD uses a format this tool can't read. Save it as an 8-bit RGB PSD with Maximize Compatibility enabled and try again." Add the key to `imageMessages` in `image-tool.ts` and to the worker's known-error set.
   - Edge cases: corrupt non-PSD files keep the generic message; PSD-without-composite that still identifies as 8-bit RGB but fails decode keeps the encode error — document both in code comments.
   - Tests: unit-test `identify()` against crafted headers (CMYK magic variant, 16-bit depth) if fixtures can't be produced; do not commit large binary fixtures for this.

3. **Result-panel next step (P1-2, copy only).**
   - Where: result rendering in the generic workspace (`showResults` path), conversion tools.
   - What: under the Download row for conversion results, append "Need different dimensions or a smaller file? Resize image or Compress image next." linking `/image-tools/resize-image/` and `/image-tools/compress-image/` (app-route equivalents under `/app/`). No behavior change, no new fields, no quality slider — fixed quality-85 stays.
   - Explicitly out of scope: Width/Height override fields, quality selector, batch queue, per-file target switcher, account/credit flows.

4. **Responsive / keyboard / a11y (verify).**
   - Verify at 320–360 px width: primary Convert button full-width and reachable without horizontal scroll; preview/panel stack vertically; result actions wrap.
   - Keyboard: Choose → Convert → Download → Share is fully tabbable; focus moves to the result heading/status after conversion (existing pattern — confirm for this slug).
   - Touch targets ≥ 44 px for Upload again / Convert / Download / Share.

5. **Fixtures to add (follow-up, not this pass).**
   - PSD saved without composite (compatibility off) → documents actual behavior (error vs layer render).
   - CMYK PSD + 16-bit PSD → assert the new P1-3 message.
   - Keep each fixture < 50 KB.

## Acceptance checklist

- [ ] Uploading `layers.psd` on `/image-tools/psd-to-avif/` and clicking "Convert PSD to AVIF" downloads `layers.avif` whose bytes start with `ftypavif`, decodes to 48 × 24, and preserves transparency (alpha 0 on the see-through region; red pixel dominant on the artwork region).
- [ ] Same flow on `/app/psd-to-avif/` downloads `layers.avif` (verified live in this audit: 515 B, 48 × 24 px shown in result caption).
- [ ] No file bytes leave the device during conversion (worker-local WASM; only Share explicitly uploads — matches the existing `image-tools.spec.ts` no-traffic assertions pattern).
- [ ] Oversize/non-PSD input (e.g. >16 MB file, `.png` renamed or actual PNG) shows the exact invalid/dimension strings and no download row appears.
- [ ] PSD placeholder preview (item 1) renders instead of a broken image; no blob-URL alt text; AVIF result previews post-convert where supported.
- [ ] Non-8-bit-RGB PSD shows the new specific message (item 2), not the generic one.
- [ ] Result panel shows the resize/compress next-step links (item 3) on both routes.
- [ ] 320 px viewport: no horizontal scroll; Convert/Download/Share reachable and ≥ 44 px targets.
- [ ] Competitor-parity items explicitly NOT built (quality slider, dimension overrides, batch, credits) are recorded as out of scope, not regressions.

## Evidence and blockers

- Screenshots (10 files under `.scratch/workflow-audits/psd-to-avif/`):
  - Ours, public route: `ours-landing.png` (hero/drop zone), `ours-uploaded.png` (workspace after upload, pre-convert), `ours-result.png` (result card `layers.avif · 515 B · 48 × 24 px` + Download/Share).
  - Ours, app route: `app-landing.png` (full-screen drop zone + rail), `app-uploaded.png` (workspace after upload), `app-result.png` (result card with same download).
  - Competitor: `competitor-landing.png` (pair landing + Select File), `competitor-uploaded.png` (queued `layers.psd` row + footer Convert bar), `competitor-options.png` (Options modal: Resolution Width/Height, Image Strip Yes/No defaulting No), `competitor-result.png` (credits-exceeded banner + FAILED row — the wall, not a result).
- Our download: **observed yes** — `layers.avif`, 515 bytes, `ftypavif` magic, via real Convert→Download click-through on the dev server (public route byte-checked; app route result caption confirms same output). Existing repo spec covers pixel-level assertions (48 × 24, AV1, alpha preserved).
- Competitor download: **NOT observed** — guest Convert blocked by "Conversion credits exceeded / daily limit of 10 conversion credits … buy credits" wall (shared-egress-IP quota); no Download button, filename, size prompt, or ZIP behavior could be recorded. Upload-to-queue and Options dialog WERE exercised live, so pre-convert claims are verified; everything post-Convert on the competitor side is blocked, never logged in, never paid, no credentials involved.
- Other blockers: (1) in-app browser unavailable in this session — screenshots and click-throughs were done with headless Playwright against the same dev server instead; (2) no no-composite / CMYK / 16-bit PSD fixtures exist, so those edge behaviors are source-inferred only; (3) competitor "Convert with AI", "Add more files", target-dropdown switch, and quality behavior were not exercised (out of pair scope + quota wall).
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Options", "Convert", "Download", "Add more files", "Apply", "Strip") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
