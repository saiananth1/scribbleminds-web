# Workflow audit — Convert PSD to JPG (`psd-to-jpg`)

- **Slug:** `psd-to-jpg`
- **Category:** Image conversion pairs (PSD → JPG)
- **Scribbleminds public route:** `/image-tools/psd-to-jpg/`
- **Scribbleminds app route:** `/app/psd-to-jpg/`
- **Competitor:** CloudConvert — PSD to JPG
- **Competitor URL actually used:** https://cloudconvert.com/psd-to-jpg (page loads normally, HTTP 200; content fetched 2026-12-10). Fallback catalog https://cloudconvert.com/image-converter and https://cloudconvert.com/psd-converter also fetched to confirm the PSD → JPG direction exists. Interactive upload/convert/download steps below are NOT hands-on verified — see Blockers.
- **Fixture:** `tests/fixtures/image-tools/layers.psd` (908 bytes; `file` reports "Adobe Photoshop Image, 48 x 24, RGBA, 4x 8-bit channels"; header check: `8BPS` magic, version 1, depth 8, color mode 3 = 8-bit RGB — satisfies the `identify()` gate in `src/tools/image/image-codecs.ts`)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Convert/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus workspace source (`src/tools/image/image-tool.ts`, `conversion-marketing.ts`, `formats.ts`, `image-codecs.ts`, `process-image.ts`, `src/tools/definitions/psd-to-jpg/*`). Competitor workspace internals were audited from live landing-page content only (fetched 2026-12-10).

## Competitor workflow, step by step (CloudConvert PSD to JPG)

Paraphrased; short labels only. Steps 2–6 reconstructed from landing copy + catalog structure, NOT from a live conversion — treat as unverified.

1. **Landing / upload screen** — Headed "PSD to JPG Converter" with intro line stating files convert online across common formats and that settings can adjust resolution, quality, and file size. Central picker: "Select your file to convert" button plus "or drop your file here" drop zone. Format pickers show source "PSD" and target "JPG". Short format blurbs: PSD described as an Adobe Photoshop bitmap that can hold layers, vector/raster content, text, and several color modes with potentially large layered payloads; JPG described as a lossy photo format with high compression ratios suited to web publishing at small sizes with good visual quality. Link out to a general PSD converter page (lists PSD→AVIF/BMP/EPS/GIF/ICO/JPG/ODD/PDF/PNG/PS/TIFF/WEBP).
2. **Configure screen** — Landing copy implies per-conversion settings (resolution, quality, file size), but the actual settings panel for PSD → JPG (field names, defaults, ranges) was **not observed** (blocked: no interactive session).
3. **Processing state** — Transient convert/progress indicator presumed; exact labels and behaviour **not observed** (blocked).
4. **Result screen** — Presumed file-ready screen with download action(s); exact layout, preview, and continue actions **not observed** (blocked).
5. **Download behaviour** — Filename pattern, file size, single-vs-ZIP behaviour, and any share/print/continue actions **not observed** (blocked: no file was converted or downloaded). Whether a guest download succeeds free without signup/payment was **not observed** — record as blocked, do not assume.
6. **Reset / add-more / start-over** — Whether additional files can be added mid-session or the job restarted without reload **not observed** (blocked).
7. **Errors and limits** — No explicit free-tier caps, per-file size caps, conversion-minute quotas, signup/login gates, or watermark behaviour were captured from the fetched landing content. Guest quotas or paywall triggers after Convert were **not observed** (blocked).

## Control inventory (competitor — from published landing content; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| PSD → JPG format pickers | selectors | PSD source, JPG target | Change conversion direction | Directions enumerated on `/psd-converter` (includes PSD→JPG) |
| Select File | button | — | Opens file picker | Formats not enumerated on the fetched page beyond PSD input |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Same |
| Settings (resolution / quality / file size) | options panel (implied by intro copy) | Unknown | Adjust output before/during conversion | Not observed — blocked |
| Convert / start | primary action (presumed) | — | Begins server conversion | Not observed — blocked |
| Download | button (presumed) | — | Saves converted JPG | Not observed — blocked |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through `image-tool.ts` (`conversionDefinition('psd','jpg')`), `formats.ts`, `image-codecs.ts`, `process-image.ts`, and the served `BrowserWorkflow` markup (not hands-on clicked — no browser attached).

1. **Landing / upload screen (public route)** — Title "Convert PSD to JPG", subtitle "Extract the saved 8-bit RGB composite of an Adobe PSD file into JPG directly in your browser—no Photoshop license needed, compositing transparent regions onto a solid white backdrop at original display dimensions." Drop zone with "Choose PSD" button and "or drag files here" hint; formats line "PSD (.psd) · 1 file · 16 MB per file". File input accepts `.psd, image/vnd.adobe.photoshop`, single-file only. "Clear selection" secondary button hidden until a file is chosen. Limit/behaviour notes: source note "Exports the saved composite of an 8-bit RGB PSD. Editable layers and layer effects are discarded.", output note "JPG is lossy. Transparent pixels are composited on white.", plus "Images can have up to 4,096 pixels on either side and 12.5 megapixels." and "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed." Marketing sections (how-conversion-works, transparency/color, encoding/file-size with quality-92 note, private processing, companion editing, works-everywhere), 6 FAQs, and related tools (PSD to PNG/WebP, Crop, Images to PDF) follow.
2. **Upload validation** — `identify()` in `image-codecs.ts` returns `psd` only when bytes start `8BPS`, version == 1, depth == 8, color mode == 3 (RGB). Anything else (CMYK, grayscale, 16/32-bit, PSB, compatibility-off files with no composite, non-PSD files) falls through to the generic `invalid` message: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize/dimension failures map to the `dimensions` message ("Try a smaller image…"). The generic message gives no PSD-specific recovery hint (does not mention re-saving as 8-bit RGB or enabling Maximize Compatibility, even though the marketing FAQ does).
3. **Configure screen** — None. No settings fields for this pair (no quality/resize controls): instructions are fixed — "Choose a PSD file.", "Select Convert PSD to JPG.", "Download the JPG image." The run button is a submit labelled "Convert PSD to JPG", disabled until a file is chosen.
4. **Processing state** — `imageProcessor` posts the file to the Magick-WASM worker (`image-worker.ts`); single-frame read (`frameCount: 1`, composite only), `autoOrient`, ICC→sRGB normalization, `strip()` metadata removal, depth forced to 8; JPG encodes via `prepareOutput`: background forced white, alpha removed, `quality = 92`. Abort via pagehide/dispose path; 35 s worker timeout maps to the `timeout` message; worker startup failure maps to the `worker` message.
5. **Result screen** — Success status "Your image is ready to download." Downloads list shows one row with a "Download image" link (blob URL + `download` attribute). Filename derives from the input stem with no conversion suffix: `<stem>.jpg` (deduped with `-2`, `-3` on collisions), per `process-image.ts`. A "Share this result" dialog exists with explicit opt-in upload behind sign-in, separate from the local download.
6. **Edge case (fixture, traced — not executed):** `tests/fixtures/image-tools/layers.psd` (908 B, 48 × 24, 8-bit RGB composite) passes the `identify()` gate, is far under the 16 MB / 4,096 px / 12.5 MP ceilings, and should decode to a 48 × 24 JPG with transparent regions flattened onto solid white (#FFFFFF) at original display dimensions; layers/smart objects/masks collapse to the flattened composite (by design). RAW-look concerns do not apply (not a camera-RAW pair); no EXIF orientation applies to PSD; output is opaque 8-bit sRGB with quality-92 lossy compression.
7. **Reset / add-more / start-over** — No add-more (single file; re-choosing replaces the file). "Clear selection" empties files/results. Any new conversion clears stale downloads via the workspace change path (standard `BrowserWorkflow` behaviour).
8. **App route (`/app/psd-to-jpg/`)** — Same converter workspace inside the app shell; marketing sections omitted. Same upload → Convert → Download/Share flow.
9. **Errors and limits** — Inline errors from `imageMessages`: `invalid` (non-PSD / unsupported PSD variant), `dimensions` (over 4,096 px/side or 12.5 MP), `encode` (JPG write/verify failure), `timeout` (35 s), `worker` (processor failed to start). Hard caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px/side, 12.5 MP. No account, watermark, or quota.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload of `layers.psd`, composite render, white-flatten check, Convert run, Download capture (filename/size), and Share-dialog flow were traced in source but never executed. A hands-on browser pass is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Unsupported PSD variants fail with a generic message** — CMYK, grayscale, 16/32-bit, and compatibility-off PSDs (no saved composite) all fall through `identify()` to "This file could not be read as a supported image…", with no hint to re-save as 8-bit RGB or enable Maximize Compatibility. The marketing FAQ already states the compatibility requirement, but the error path does not surface it, so users with valid Photoshop files hit a dead end. Fix: PSD-specific invalid message (see spec).

### P1 (usability)

1. **No conversion settings vs competitor's stated options** — competitor intro copy advertises resolution/quality/file-size controls; ours offers none (fixed quality 92, exact dimensions, white flatten, no resize/quality). Reasonable scope for a conversion pair, but users needing a smaller JPG must discover Compress/Resize afterwards via marketing links only. Consider a post-result hint line pointing at Compress Image when output is large.
2. **No pre-convert summary** — after choosing a PSD there is no readout of detected dimensions/mode (e.g. "48 × 24 · 8-bit RGB composite · transparency will flatten to white") before Convert, so users cannot tell whether their file is the supported variant until after the run fails. A lightweight pre-flight line would prevent wasted runs.
3. **White-flatten surprise is documented but not previewed** — the white-backdrop behaviour is stated in notes/FAQ, but a PSD with transparency gives no visual preview of what "composited onto white" looks like before download. A pre-convert warning line for alpha-containing composites would reduce rework (export PNG/WebP instead).

### P2 (polish)

1. **Share dialog discoverability** — Share is available but only surfaced on the result row; first-time users may not realise download stays local while Share uploads. Current dialog copy already explains this; no change proposed beyond keeping it verbatim.
2. **Marketing cross-links verified present** — PSD→PNG/WebP sibling links, Crop/Images-to-PDF workflow links, and Compress/Resize encoding links all render; related-slugs include resize/compress/remove-background/upscale/images-to-pdf. No action.
3. **Fixed quality-92 with no choice** — acceptable parity (competitor also applies its own default), and the FAQ already documents quality 92 — keep it visible near the Convert button, no new control.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts. Marketing/FAQ copy stays as-is except the new error string below.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose PSD" + "or drag files here" + "PSD (.psd) · 1 file · 16 MB per file" + limit notes. **Do now:** no change.
2. **File chosen (pre-convert)** — keep "Clear selection" reveal and enable "Convert PSD to JPG". **Do now:** add a one-line pre-flight status under the file row reusing the existing `role="status"` live region: on success `"<name> · {width} × {height} px · 8-bit RGB composite ready. Transparency will flatten to white."`; on unsupported variant `"<name> is not a supported PSD variant."` followed by the new error text (next item). Derive width/height/mode from the worker `ping` path already used in `readImages` (no new decoder).
3. **Processing** — keep current worker flow, `aria-busy` + disabled controls, existing `timeout`/`worker` messages. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + `<stem>.jpg` "Download image" link + Share dialog exactly as today. **Do now:** when the JPG blob is larger than the source PSD bytes, append the existing companion hint under the result row: "Need a smaller file? Try Compress Image." (link `/image-tools/compress-image/`), reusing the marketing link component — no new route.
5. **Error states** — keep all current `imageMessages` verbatim, plus one new PSD-specific message used ONLY when the file extension/MIME is `.psd`-like but `identify()` does not return `psd`. **Do now:** add message key `psdVariant`: "This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again." Route: in `process-image.ts`/`image-worker` error mapping, when `from === 'psd'` and reply error is `invalid`, surface `psdVariant` instead of the generic text.
6. **Share dialog** — keep copy and sign-in gating verbatim. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Pre-flight ready: "{name} · {width} × {height} px · 8-bit RGB composite ready. Transparency will flatten to white."
- Pre-flight unsupported: "{name} is not a supported PSD variant."
- New error (`psdVariant`): "This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again."
- Post-result hint: "Need a smaller file? Try Compress Image."

### Responsive

- ≤640 px: file row + pre-flight line stack above the Convert button; Convert stays ≥44 px touch target, full-width; Downloads row wraps without horizontal overflow at 360 px (already true — verify, no new layout).
- Pre-flight line uses `overflow-wrap: anywhere` for long filenames.

### Keyboard / accessibility

- "Choose PSD", "Clear selection", "Convert PSD to JPG", "Download image", and Share controls keep native button/link semantics; pre-flight and result announcements go through the existing `role="status"` region, errors through `role="alert"` — no new live regions.
- Pre-flight probe must not move focus; focus stays on the file input control after selection and moves to the result heading only on success (match existing workspace focus behaviour).
- New `psdVariant` error exposes `aria-describedby` on the file input like existing errors.

### Edge cases

- `layers.psd` (48 × 24, 8-bit RGB): pre-flight shows "layers.psd · 48 × 24 px · 8-bit RGB composite ready. Transparency will flatten to white."; Convert yields `layers.jpg` (48 × 24, opaque on white, quality 92).
- CMYK / grayscale / 16-bit / compatibility-off PSD: pre-flight unsupported line + `psdVariant` error; no partial result row left behind.
- Non-PSD file renamed `.psd`: same `psdVariant` path (extension suggests PSD but magic/depth/mode fail).
- Oversize PSD (>16 MB in, or composite >4,096 px/side or >12.5 MP): existing `invalid`/`dimensions` messages unchanged (not `psdVariant`).
- Re-convert after Clear: stale result cleared, pre-flight line removed, focus returns to "Choose PSD".
- JPG larger than source PSD: hint line appears; download still succeeds.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/layers.psd`, see pre-flight "layers.psd · 48 × 24 px · 8-bit RGB composite ready. Transparency will flatten to white.", click Convert, download `layers.jpg` that opens at 48 × 24 opaque on white.
- [ ] CMYK or 16-bit PSD shows the new `psdVariant` message ("Re-save it as an 8-bit RGB file with Maximize Compatibility enabled"), no result row rendered.
- [ ] Non-PSD file renamed to `.psd` shows the `psdVariant` message, not the generic invalid text.
- [ ] PSD over 16 MB or composite over 4,096 px/side still shows the existing size/dimension errors (unchanged).
- [ ] Transparent-PSD case exports with white (not black/transparent/checkerboard) background in the downloaded JPG.
- [ ] "Clear selection" resets to the empty state with focus on "Choose PSD"; re-upload works repeatedly.
- [ ] 360 px viewport: no horizontal overflow; Convert touch target ≥44 px.
- [ ] Keyboard-only run (upload → Convert → Download) completes with accurate status/error announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, options, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/psd-to-jpg/` contains substitute evidence only (see below).
- **Substitute evidence saved under `.scratch/workflow-audits/psd-to-jpg/`:**
  - `ours-public.html` — full SSR HTML of the public route (HTTP 200).
  - `ours-app.html` — full SSR HTML of the app route (HTTP 200).
  - `competitor-landing.html` — raw HTML of https://cloudconvert.com/psd-to-jpg (HTTP 200).
  - (This audit file is the written record; re-capture real screenshots when a browser is available.)
- **Competitor download observed: NO (blocked).** No file was uploaded to CloudConvert and no download was clicked — uploads require an interactive browser, which was unavailable. Competitor configure/result/download/error claims above come from CloudConvert's own landing content (tool page + `/image-converter` catalog + `/psd-converter` direction list), fetched 2026-12-10. Anything not stated there is marked "not observed". Whether the guest download is free without signup/payment is unverified.
- **Our download observed: no (hands-on).** `<stem>.jpg` output, quality-92 white-flatten encoding, and both routes serving HTTP 200 are verified in source plus live-route fetch, but no file was uploaded, converted, or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/layers.psd` (908 bytes, 48 × 24, `8BPS`/v1/depth-8/mode-3 header) — meets the supported-variant gate; no generated input needed.
- **Paraphrase note:** competitor wording above is paraphrased; only short control labels ("Select File", format names) are quoted.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control, Convert, Download capture with filename + size, screenshot each state) from a browser-attached session, save captures to `.scratch/workflow-audits/psd-to-jpg/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
