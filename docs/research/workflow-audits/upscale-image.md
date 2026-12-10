# Workflow audit — upscale-image (Upscale Image, image)

- Slug: `upscale-image`
- Category: image editing
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/upscale-image/
- Scribbleminds app route: http://127.0.0.1:4321/app/upscale-image/
- Competitor: CloudConvert — no dedicated 1:1 upscale page exists. Audit used https://cloudconvert.com/image-converter (generic image converter hub) and https://cloudconvert.com/png-converter (representative per-format converter). Documented URL used; no 1:1 equivalent found.
- Secondary reference (brief): iLoveIMG https://www.iloveimg.com/upscale-image (has a dedicated upscale page: 2x/4x multipliers, 6MP input note, Premium tag).
- Fixture used: tests/fixtures/image-tools/scene.png (120×80, photo-like); also tests/fixtures/red-and-transparent.png (48×24, transparency check).
- Access state: guest (no login) on both sides. No credentials used, nothing paid.
- Date of audit: 2026-12-10 (UTC).

## Competitor workflow, step by step (CloudConvert)

Landing (observed via fetched page content; interactive upload NOT performed — see Blockers):

1. Landing screen on `/image-converter`: header with logo, Tools / API / Pricing links, Sign in and Sign up buttons. Heading "Image Converter" with a one-line intro (online conversion of common formats such as PNG, JPG, GIF, WEBP, HEIC; options control resolution, quality and file size). Source/target format pickers shown as "ANY to ANY". A file dropzone reads "Select your file to convert / or drop your file here" with a "Select File" button. Below is a long grid of per-format converters (3FR, ARW, AVIF, BMP, CR2/CR3, DNG, EPS, GIF, HEIC, ICO, JPG, PNG, PSD, TGA, TIFF, WEBP, etc.).
2. Per-format page (observed on `/png-converter`): same upload dropzone pattern with "PNG to ANY" picker, a short format description, then two link groups — "Convert from PNG" (target list) and "Convert to PNG" (source list). No enlarge/upscale-specific settings, multipliers, or interpolation choices appear anywhere on these pages.
3. Configure screen: NOT verified interactively (browser unavailable). CloudConvert conversion jobs are known from the page copy to expose per-job options (resolution, quality, file size) behind an options control, but the exact controls, labels, resize method (fit/exact/percentage), and whether enlargement uses any AI/Upscale claim were not observed — treated as unverified, not as requirements.
4. Processing / result / download: NOT observed (blocked). Filename pattern, output format prompting, ZIP vs single behavior, Share/Print/Continue actions, and any sign-in, credit, or conversion-minute prompts were not reached. Nothing is claimed here beyond the landing structure above.

Secondary note — iLoveIMG `/upscale-image` (fetched page content only, no upload performed): heading "Upscale image" with a one-line resolution-increase subheading; upload dropzone (computer / Drive / Dropbox buttons, or drop files); an "Upscale options" panel carrying a Premium tag with a note limiting inputs to images smaller than 6MP; a "Size multiplier" choice offering 2x and 4x; an "Upscale" action button; transient states for uploading ("Uploading file…") and upscaling ("Upscaling images…"). Download/result behavior not observed. This confirms the 2x/4x multiplier pattern; Scribbleminds additionally offers 3x.

## Control inventory (competitor)

CloudConvert `/image-converter` + `/png-converter` (landing-level only; all paraphrased, short labels only):

- Format pickers ("ANY to ANY" / "PNG to ANY"): dropdown-style selectors, type: format select. Behavior unverified beyond navigation to per-format pages.
- "Select File" button + dropzone text ("or drop your file here"): type: file input + drag-drop target. Upload flow unverified (blocked).
- Per-format converter links (e.g. "PNG to JPG"): type: navigation links. They open dedicated conversion pages.
- No upscale factor control, no interpolation/AI-upscale toggle, no dimension readout, no Download button reached on the audited pages.

iLoveIMG `/upscale-image` (reference only):

- Upload dropzone + source buttons (computer / Drive / Dropbox), type: file inputs.
- "Size multiplier": 2x / 4x radio-style choice (Scribbleminds parity: 2×/3×/4×).
- "Upscale" button, type: primary action. Result/download unverified.

## Download behaviour (competitor)

Not observed. No file was uploaded to CloudConvert or iLoveIMG (no attached browser session; see Blockers), so filename, format, size/quality prompts, ZIP-vs-single, and any sign-in/credit wall are all unverified. Do not treat any of these as requirements.

## Errors / limits (competitor)

- CloudConvert pages fetched show no explicit upscale limits (there is no upscale tool). General conversion limits/credits pages were not audited.
- iLoveIMG upscale page states (paraphrased) that inputs must be smaller than 6MP and marks the options panel Premium. Enforcement, error text, and guest-vs-account behavior were not observed.

## Our current workflow (Scribbleminds, verified)

Verified with headless Playwright against the local dev server (guest, no login), plus page-source inspection and the repo test suite (`tests/image-tools.spec.ts`). All steps below were actually executed.

Landing (public page, `/image-tools/upscale-image/`):

- H1 "Upscale image", one-line description (enlarge to 2×/3×/4×), "Supported files and limits" section, "Source image" group with a "Choose image" file button (accepts JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA; 16 MB cap), "Output options" group with a single "Enlargement" select (options 2×/3×/4×, default 2×), primary button "Upscale image", empty "Your result" area, related-tool links (Resize / Crop / Compress Image, PNG to JPG), HowTo section, FAQ section, and a share-result dialog (email recipient + expiry select + private link).
- The `/app/upscale-image/` route renders the same workflow inside the app shell (left rail, slim header, Documents/Account links). Screenshot captured; functional flow identical.

Configure (after choosing `scene.png`):

- File row shows the filename with "Clear selection" and "Upload again" actions. Original preview image appears (accessible name "Preview of the original image"). The Enlargement select remains editable. Screenshot captured.

Processing:

- Clicking "Upscale image" runs local Lanczos resampling (ImageMagick WASM worker). Small fixtures complete in ~1–2 s with no navigation and no upload traffic. No distinct progress state was observed at this size; the result appears in place.

Result:

- A "Download image" link appears. Verified downloads: `scene.png` (120×80) at 2× → `scene-upscale.png`, 240×160 PNG, 3,322 bytes, delivered via blob URL (no filename prompt, no ZIP, single file). Repo test coverage confirms 48×24 `red-and-transparent.png` at 3× → `red-and-transparent-upscale.png`, 144×72, with transparent pixels preserved. Filename pattern is `<basename>-upscale.png`; output is always lossless 8-bit sRGB PNG with EXIF/location metadata stripped and EXIF orientation applied. GIF/WebP use the first displayed frame; TIFF uses the first page.
- Re-running with a different factor (4× probed: 120×80 → 480×320) works in place. Single-file only — no add-more/batch on this tool (batch belongs to Bulk Resize Images). "Clear selection"/"Upload again" resets the flow.

Errors / limits (verified):

- Oversize output probe: 1100×1100 input at 4× (= 4400×4400, over the 4096 px side cap) → inline alert "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." and no download link. Output must fit within 4096 px per side and 12.5 MP total (so practical input ceilings are ≈2048 px/side for 2×, ≈1365 px for 3×, ≈1024 px for 4×). 16 MB input cap; unreadable files surface a "could not be read"-style alert with retry (shared workflow pattern, covered by spec tests for sibling tools).

## Gap analysis

P0 (missing/broken): none found. Upload → configure → upscale → download works for the primary fixture, transparency is preserved, and over-limit inputs are rejected with a clear message.

P1 (usability):

1. No pre-run output-size readout. Users pick 2×/3×/4× blind; the resulting pixel dimensions (e.g. "will export at 240 × 160 px") and proximity to the 4096 px / 12.5 MP caps are only discoverable by running the tool or reading the FAQ.
2. No proactive over-limit warning. An input that can only succeed at 2× still lets the user select 4× and fail on run; the select could hint which factors fit the current file.
3. Success feedback is minimal (link appears, dimensions not stated in text). Users comparing against portal pixel requirements must inspect the file themselves.

P2 (polish):

4. Filename does not include the factor (`scene-upscale.png` for 2×/3×/4×). Optional: `scene-upscale-2x.png`. Note: current tests assert the existing pattern, so a rename would need test updates — treat as optional.
5. No before/after dimension labels or side-by-side zoom on the result; fine at this scope, consider only if cheap via the shared preview component.
6. Competitor parity is a non-issue: CloudConvert has no 1:1 upscale page, and against iLoveIMG the tool already matches (2×/4×) plus adds 3× without an account or Premium gate.

## Intern implementation spec

Scope: small enhancement only — the core tool is complete and must keep working exactly as tested. Do not change the Lanczos engine, PNG output, filename pattern (unless P2-4 is explicitly adopted with test updates), or the 4096 px / 12.5 MP / 16 MB limits.

1. Estimated output readout (P1-1). In the Output options group, under the Enlargement select, add a live muted hint line once a file is chosen, e.g. original wording: "Exports at about 240 × 160 px as PNG." Recompute on file change and on factor change. If no file is chosen yet, show the generic hint: "Output keeps the same aspect ratio at 2×, 3×, or 4× the original size." Values must be exact integers (round the source dimensions × factor). No new network or worker calls — compute from the already-loaded preview image size.
2. Over-limit guidance (P1-2). When the current file × selected factor would exceed 4096 px per side or 12.5 MP, show an inline note next to the select before run, e.g.: "Too large for 4× — the result would pass 4,096 px per side. Try 2× or crop the image first." Keep the existing post-run alert text unchanged. Disable nothing: validation stays server-of-record in the existing runner; this is a pre-hint only. Link "crop the image first" to `/image-tools/crop-image/`.
3. Result dimensions line (P1-3). Under the "Download image" link, append a muted line with the verified output, e.g.: "240 × 160 px · PNG · 3 KB". Derive from the actual exported blob (width/height from the produced image, byte length). Keep the link label "Download image" exactly (tests depend on it).
4. Responsive: the hint/result lines must wrap inside the existing settings grid at 320 px width with no horizontal scroll (follow the crop-tool 320 px test pattern). Reuse existing hint/error styles; no new CSS breakpoints.
5. Keyboard/accessibility: associate the estimate hint with the select via `aria-describedby`; keep the result dimensions as plain text (not a second link/button); preserve focus order Choose image → Enlargement → Upscale image → Download image; keep the alert as `role="alert"`. No auto-focus moves.
6. Edge cases to handle: no file yet (generic hint only); animated GIF/WebP input (estimate from the first displayed frame, matching export behavior); TIFF (first page); HEIC stills; EXIF-rotated inputs (estimate from post-orientation dimensions); oversize-for-all-factors input (hint names the largest fitting factor or states none fits and points to Crop); failed run keeps the previous good download link untouched; re-running after changing factor replaces the result row, never appends a second download link.

Out of scope: batch/multi-file upscale, custom pixel targets (belongs to Resize Image), quality/format choices (output stays PNG), AI/detail-generation claims (copy must keep stating interpolation only).

## Acceptance checklist

- [ ] Choosing `scene.png` (120×80) shows an estimate naming 240×160 at 2×, 360×240 at 3×, 480×320 at 4×.
- [ ] Selecting a factor that exceeds caps for the loaded file shows the pre-run too-large hint with a Crop link; running anyway still surfaces the existing alert and no download link.
- [ ] After a successful run the result row shows "Download image" plus a dimensions/size line matching the actual file (e.g. 240×160 PNG for the 2× scene probe).
- [ ] Transparency fixture (48×24) at 3× still downloads 144×72 with alpha intact (existing spec test passes unmodified).
- [ ] 320 px viewport: no horizontal scrollbar; estimate and result lines wrap; full choose → upscale → download flow works by keyboard alone.
- [ ] Screen reader: select announces the estimate via description; alert uses `role="alert"`; result dimensions are plain text.
- [ ] `tests/image-tools.spec.ts` upscale assertions pass without modification (unless the optional filename change is adopted, in which case tests are updated to match).

## Evidence and blockers

Screenshots (all ours; captured headless against the dev server):

- `.scratch/workflow-audits/upscale-image/ours-landing.png` — public page before upload
- `.scratch/workflow-audits/upscale-image/ours-configure.png` — file chosen, original preview visible
- `.scratch/workflow-audits/upscale-image/ours-result-2x.png` — result state, download link present
- `.scratch/workflow-audits/upscale-image/ours-result-after-download.png` — post-download state
- `.scratch/workflow-audits/upscale-image/ours-result-4x.png` — re-run at 4×
- `.scratch/workflow-audits/upscale-image/ours-result-transparency-3x.png` — transparency fixture at 3×
- `.scratch/workflow-audits/upscale-image/ours-app-landing.png` — `/app/` shell variant
- `.scratch/workflow-audits/upscale-image/ours-limit-error.png` — over-limit alert state (1100×1100 at 4×)

Download observations (ours): YES — `scene-upscale.png`, 240×160 PNG, 3,322 bytes, single-file blob download, no prompts. Competitor download observed: NO (blocked, see below).

Blockers:

1. In-app browser unavailable (`browser.not_attached` — no desktop app attached to this session), so no interactive competitor walkthrough, no competitor screenshots, and no guest/credit-wall observation were possible. Competitor landing structure comes from fetched page content only; all interactive competitor steps are marked unverified rather than invented.
2. CloudConvert has no 1:1 upscale/enlarge page (hub at `/image-converter` + per-format pages like `/png-converter` used instead). Resize-on-convert options and any login/credit gating on CloudConvert's side are therefore out of scope for this audit.
3. No credentials used, no uploads sent to any third party, nothing paid. iLoveIMG reference is landing-content only for the same reason.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
