# Workflow audit — Convert DNG to AVIF (`dng-to-avif`)

- **Slug:** `dng-to-avif`
- **Category:** Image conversion pairs (DNG → AVIF)
- **Scribbleminds public route:** `/image-tools/dng-to-avif/`
- **Scribbleminds app route:** `/app/dng-to-avif/`
- **Competitor:** CloudConvert — DNG to AVIF
- **Competitor URL actually used:** https://cloudconvert.com/dng-to-avif (page loads normally, HTTP 200; no 404/redirect, so no fallback to the image-converter hub was needed. Interactive steps below are reconstructed from the page's own published landing content, not from a live upload session — see Blockers)
- **Fixture:** `tests/fixtures/image-tools/bayer.dng` (12,691 bytes, little-endian TIFF container, 96×64, 16-bit, no compression per `file`; synthetic Bayer-mosaic DNG — satisfies the RAW-input requirement, so no generated input was needed)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus the tool source (`src/tools/definitions/dng-to-avif/definition.ts`, `processor.ts`, `src/tools/image/image-tool.ts`, `image-codecs.ts`, `process-image.ts`, `conversion-marketing.ts`, `formats.ts`). Competitor internals were audited from the live landing page content (fetched 2026-12-10).

## Competitor workflow, step by step (CloudConvert DNG to AVIF)

Landing content as published on the competitor page itself (paraphrased, short labels only):

1. **Landing / upload screen** — Hero headed "DNG to AVIF Converter" with a direction selector showing "DNG to AVIF" and a "Select your file to convert / or drop your file here" drop zone with a "Select File" button plus a source-picker chevron. Intro line: online image conversion across many formats (names PNG, JPG, GIF, WEBP, HEIC as examples) with options to manage resolution, quality, and file size.
2. **Format explainer panels** — A "DNG" panel describes the input as a universal container for untouched raw camera sensor data (also called digital negatives), kept at maximum detail so later adjustments (e.g. white balance, grading) stay possible; links onward to a general DNG converter hub. An "AVIF" panel describes the output as a modern AV1-video-codec-based image format built for high compression efficiency with strong visual quality, used mainly for fast web/mobile delivery with lower bandwidth; links onward to a general AVIF converter hub.
3. **Configure screen** — The landing intro states there are options to control resolution, quality, and file size, implying a settings/options step before conversion. Exact control names, defaults, and whether they appear per-file or globally were **not observed** (blocked: no interactive session; see Evidence and blockers).
4. **Processing state** — No processing indicator text was captured from the fetched landing content; transient convert progress was **not observed** (blocked).
5. **Result screen** — Not observed hands-on. No result-list, preview, or continue-action claims are made here beyond the generic converter framing.
6. **Download behaviour** — Download was **not observed** (blocked: no interactive session, no free-tier download attempted). Exact download filename pattern, file size, single-vs-ZIP packaging, and any size prompts are unverified — treat as blocked, not as requirements. No paywall or login-wall claim is made here; the page rendered for a guest with Sign in / Sign up links in chrome, but no gated step was exercised.
7. **Reset / add-more / start-over** — No explicit start-over, add-more-files, or queue controls were captured from the fetched landing content (blocked).
8. **Errors and limits** — No explicit per-tool file-size caps, pixel quotas, login walls, or paywall triggers are stated on the fetched landing content (blocked). Site chrome advertises Tools, API, Pricing, Sign in, and Sign up, but no gated step was exercised.

## Control inventory (competitor — from published landing content; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| DNG → AVIF direction selector | format switcher | DNG in, AVIF out | Selects this conversion direction | — |
| Select File | button | — | Opens file picker for the source file | Not observed hands-on |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed hands-on |
| File-source chevron (next to Select File) | dropdown trigger | Unverified | Offers alternate sources (exact items unverified) | Not observed hands-on |
| Resolution / quality / file-size options (implied by intro copy) | settings panel | Unverified | Adjusts output per intro line | Not observed hands-on |
| DNG Converter (hub link) | link | — | Opens general DNG converter page | — |
| AVIF Converter (hub link) | link | — | Opens general AVIF converter page | — |
| Tools / API / Pricing / Sign in / Sign up | nav links | — | Site navigation / auth entry | Not exercised |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; behaviour below is traced through the definition/processor/image-pipeline source (not hands-on clicked — no browser attached).

1. **Landing / upload screen (public + `/app/`)** — Hero "Convert DNG to AVIF". Workspace card: "Supported files and limits", "Source image" group, "Choose DNG or drag files here" drop zone, formats note "DNG (.dng) · 1 file · 16 MB per file". "Clear selection" button hidden until a file is chosen; "Upload again" replaces the file mid-session. File input accepts `.dng,image/x-adobe-dng`, single-file only. Primary action button "Convert DNG to AVIF".
2. **Upload validation** — Non-DNG content is detected by magic-byte sniffing (`identify()`: DNGVersion tag 50706 in IFD0; fixture verified to carry tag `0xC612` cnt 4) and rejected with "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize (>16 MB), over-dimension (>4,096 px per side or >12.5 MP), or over-long processing surfaces the dimension/timeout/worker/encode messages from `imageMessages`. No login, no quota, no server upload at any step.
3. **Configure screen** — None by design: conversion tools expose no quality/resize/option fields (`conversionDefinition('dng','avif')` passes no `fields`). Behaviour notes are shown instead of controls: Bayer-mosaic DNG is developed as an 8-bit image with possible color/exposure drift vs the camera preview; AVIF uses lossy compression and keeps transparency; caps are 4,096 px per side and 12.5 MP; exports are 8-bit sRGB with embedded metadata (location, camera details) removed.
4. **Processing state** — "This tool processes files on your device." Decode runs in a local WebAssembly worker: `use-camera-wb` is set for DNG, then ping/read, `autoOrient`, ICC→sRGB normalization, `strip()` (metadata removal), depth forced to 8. AVIF encode path is fixed `quality = 85` (`prepareOutput`), static single-frame. No progress-bar text was extracted beyond the standard processing note; abort is via navigation only.
5. **Result screen** — "Your image is ready to download." (single-file wording) with a "Download image" link. Filename pattern from `process-image.ts` is `<stem>.avif` (deduped `<stem>-2.avif`, … on collisions; e.g. `bayer.avif` for the fixture). No in-workspace pixel preview text was extracted beyond the shared image-preview component (max 420 px tall, checkerboard alpha backdrop); RAW-vs-preview tone difference is documented, not preview-compensated.
6. **Download behaviour** — Blob-URL download named `<input-stem>.avif`, MIME `image/avif`, encoded lossy AV1-based AVIF at quality 85, static single frame. No ZIP (single file), no size prompt, no rename field. Optional "Share privately" flow on the app route: "Share this result" dialog with recipient-email field and expiry choices, "Upload and create link", expiring one-recipient link; sign-in is checked before link creation.
7. **Reset / add-more / start-over** — No add-more (single input by design). "Clear selection" empties the file/result; "Upload again" reopens the picker to replace the file; any new selection clears the stale result. App-shell reset aborts the job.
8. **Errors and limits** — Hard caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px per side, 12.5 MP (`limitsNote`), 8-bit sRGB output (`colorNote`). Inline errors: unreadable/non-DNG input, over-limit dimensions, encode failure ("The requested image could not be encoded…"), timeout ("Processing took too long…"), worker failure ("The image processor could not start…"). No paywall or account gate.

**Edge case probed (code-traced, not hands-on): RAW look / dimensions (the assigned pair edge case).** The fixture is a 96×64 Bayer-mosaic DNG. The pipeline demosaics raw sensor values with camera white balance directly to 8-bit sRGB rather than rendering the vendor-tuned embedded preview, so brightness/dynamic-range drift versus a phone/camera viewer is expected and is already disclosed in the limits copy and FAQ ("tones may look flatter or brighter than the preview — tweak them quickly in Edit photo"). Dimensions are preserved one-to-one (no resize option on this tool); over-limit RAWs fail with the dimensions message and the how-to points at Resize/Compress as the remedy. DNG carries no alpha channel, so the AVIF exports opaque despite AVIF's alpha support — also already disclosed in the FAQ ("exports with an opaque frame … use Remove image background"). No composite/layers concept applies to DNG (unlike PSD); unsupported non-Bayer DNG variants fall through to the generic invalid-file error.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload of `bayer.dng`, Convert click, result render, Download (`bayer.avif`), and Share-link creation were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Unsupported DNG variants fail generically** — non-Bayer or vendor-specific DNGs that the WASM decoder rejects surface the generic invalid-file message with no "Bayer-mosaic only" hint, even though the limits copy promises only Bayer-mosaic support. Users with a rejected phone/camera DNG cannot tell whether the file is corrupt or simply out of scope.

### P1 (usability)

1. **No output tuning vs competitor's implied options** — CloudConvert's intro promises resolution/quality/file-size controls; ours encodes fixed AVIF quality 85 with no control. A fixed default is defensible, but users wanting a smaller file or a different quality/size trade-off must discover Compress/Resize afterwards. Consider an inline "Need a smaller file? Compress image" hint on the result (currently only in marketing/FAQ copy).
2. **RAW-look surprise has no in-workspace mitigation** — the tone-drift warning lives in small limits text and FAQs; the workspace itself offers no before/after hint or one-click "Open in Edit photo" action at the moment drift is visible. A result-adjacent deep link would shorten the fix loop.
3. **Result filename is fixed-pattern** — always `<stem>.avif` with silent `-2` dedup and no rename option; repeated conversions of the same DNG collide.

### P2 (polish)

1. **Transparency boilerplate is confusing for an opaque source** — marketing correctly states the AVIF opens opaquely, but the shared AVIF output profile ("keeps full alpha transparency", "ultra-compact web delivery … with full alpha transparency") and Compress/Resize cross-links imply an alpha workflow that never applies to DNG input. Keep the FAQ, but avoid suggesting alpha as a DNG→AVIF benefit elsewhere.
2. **No dimension readout on the result** — output keeps source display size, but the result row shows only the download link; echoing "96 × 64 · AVIF quality 85" would confirm the one-to-one mapping for RAW shooters checking fidelity.
3. **Share dialog lives far from the result** — the private-link flow requires sign-in in a new tab and email verification; the workspace gives no inline indication until the dialog is opened that sign-in will be required.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts except the optional private Share link.

### Screens and states

1. **Empty state (no file)** — keep hero, drop zone "Choose DNG or drag files here", formats note "DNG (.dng) · 1 file · 16 MB per file", hidden-until-chosen "Clear selection". **Do now:** no change.
2. **File chosen (pre-convert)** — keep behaviour notes verbatim (Bayer-mosaic note, AVIF lossy note, 4,096 px / 12.5 MP note, 8-bit sRGB + metadata-stripped note). **Do now:** no change.
3. **Processing** — keep "This tool processes files on your device." status; controls disabled while the worker runs. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" (`<stem>.avif`, dedup `-2`). **Do now:** append a secondary hint line under the download row: "Need a smaller file? Compress the AVIF. Colors look off? Open in Edit photo." (link to Compress image; link to Edit photo). Both are plain links; no new encoding options on this tool.
5. **Error states** — keep all current `imageMessages` verbatim. **Do now:** add one targeted rejection: when `identify()` returns a TIFF that is neither DNG (no DNGVersion tag) nor RGB TIFF, or when the WASM decoder throws on a DNG read, show "This DNG uses an unsupported layout. This tool develops Bayer-mosaic DNG files only." (replacing the generic message for that case only).
6. **Share (app route)** — keep dialog, email field, expiry options, and sign-in check exactly as today. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Result hint line: "Need a smaller file? Compress the AVIF. Colors look off? Open in Edit photo."
- Unsupported-layout error: "This DNG uses an unsupported layout. This tool develops Bayer-mosaic DNG files only."
- No new marketing headlines; keep the existing how-to 4 steps and six FAQs verbatim.

### Responsive

- ≤640 px: workspace stacks drop zone above notes; Convert and Download stay ≥44 px targets; preview image already caps at 420 px tall and full-width frame — keep, verify no horizontal overflow at 360 px with a 4,096 px-wide DNG (canvas scales, never overflows).

### Keyboard / accessibility

- Drop zone remains keyboard-operable via the Choose control; status and error live regions unchanged (`role="status"`, `role="alert"`).
- New result hint links are plain anchors in tab order after "Download image"; no focus theft on result render (keep current focus behaviour).
- Unsupported-layout error uses the same alert region as other validation errors.

### Edge cases

- `bayer.dng` (96×64 Bayer): converts to opaque `bayer.avif` at identical dimensions, lossy AV1 quality 85, static single frame; tones may differ from the embedded preview by design.
- Non-Bayer/vendor DNG: new targeted error (see above); no partial result left behind.
- Non-DNG dropped with `.dng` extension (e.g. renamed TIFF/JPG): generic invalid-file message (unchanged — magic-byte sniffing governs).
- 16 MB / 4,096 px / 12.5 MP ceilings: dimensions message + how-to pointer to Resize/Compress (unchanged).
- Re-convert after result: replaces the download row; dedup suffix only applies to browser-side filename collisions, never to re-encoding.
- Metadata: GPS/camera/ICC stripped on every export (unchanged); Share upload is the only network egress and requires explicit user action.

## Acceptance checklist

- [ ] Drop `tests/fixtures/image-tools/bayer.dng`, click Convert, result shows "Your image is ready to download." with a working `bayer.avif` download that opens at 96×64.
- [ ] Downloaded `.avif` decodes as a static single-frame AVIF (quality-85 lossy path) and is opaque (no alpha), matching the disclosed DNG behaviour.
- [ ] Renamed non-DNG (e.g. JPG renamed to `.dng`) shows the generic invalid-file error, no result row.
- [ ] Unsupported-layout DNG (if a second fixture exists) shows the new Bayer-only error, no partial result.
- [ ] Over-limit DNG (>16 MB or >4,096 px side or >12.5 MP) shows the dimensions message.
- [ ] Result hint links ("Compress the AVIF", "Open in Edit photo") navigate correctly and do not disturb the download row.
- [ ] 360 px viewport: no horizontal overflow; Convert/Download targets ≥44 px.
- [ ] Keyboard-only run (choose → Convert → Download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`connected: false` on `tabs.list`), so interactive screenshots (landing, upload, options, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/dng-to-avif/` was created and is empty.
- **Competitor download observed: no.** Convert/configure/Download steps for CloudConvert are reconstructed from its published landing copy (direction selector, Select File / drop zone, format blurbs, options tagline), not from a live upload. Exact option names, processing UI, guest quotas, paywalls, download filename, and result behaviour are unverified — treat them as blocked, not as requirements.
- **Our download observed: no (hands-on).** Convert → `<stem>.avif` output is verified in source (`process-image.ts` filename pattern, `image-codecs.ts` AVIF quality-85 path, `image-tool.ts` success/download strings) and both routes serve HTTP 200, but no file was uploaded, converted, or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/bayer.dng` (12,691 bytes, LE TIFF, 96×64, 16-bit per `file`; DNGVersion tag `0xC612` confirmed present via header parse) — meets the RAW-input rule; no generated input needed.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control incl. Convert/Download, capture filename + byte size, screenshot each state) from a browser-attached session, save captures to `.scratch/workflow-audits/dng-to-avif/`, and amend this file's blocked claims.

## Screenshots

(none — blocked, see above)

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
