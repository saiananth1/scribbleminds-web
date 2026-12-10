# Workflow audit — tiff-to-jpg (Convert TIFF to JPG, image)

- Slug: `tiff-to-jpg`
- Category: image (conversion pair TIFF → JPG)
- Scribbleminds public route: `/image-tools/tiff-to-jpg/`
- Scribbleminds app route: `/app/tiff-to-jpg/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/tiff-to-jpg` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader). Fallback `https://cloudconvert.com/image-converter` also fetched to confirm catalog listing.
- Fixture used: `tests/fixtures/image-tools/rgba.tiff` (verified via sharp: TIFF, 48×24, 4 channels, uchar, 1 page) and `tests/fixtures/image-tools/two-pages.tiff` (verified via sharp: TIFF, 12×8, 3 channels, uchar, 2 pages; first-page note applies)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.open` returned `[browser.not_attached]`), so no live upload, click-through, or screenshots were possible on either site. Competitor steps below come from fetched static page content (landing copy, format descriptions); interactive workspace/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200), source code (`src/components/BrowserWorkflow.astro`, `src/tools/browser-workflow.ts`, `src/tools/tool-workspace.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/image-codecs.ts`, `src/tools/image/image-worker.ts`, `src/tools/image/formats.ts`, `src/tools/image/conversion-marketing.ts`, `src/tools/definitions/tiff-to-jpg/`), the public-page copy extracted from served HTML, and the Playwright spec (`tests/image-tools.spec.ts`).

## Competitor workflow, step by step (CloudConvert TIFF to JPG)

Observed from fetched static content only. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "TIFF to JPG Converter". Intro sentence paraphrased: online image conversion supporting common formats (PNG, JPG, GIF, WEBP, HEIC named), with options to control resolution, quality, and file size. Central uploader: "Select File" button plus "or drop your file here" hint. A format-direction indicator shows "TIFF to JPG". Below the uploader are two format explainer cards: a "TIFF – Tagged Image File Format" card (paraphrased: container for graphic files, supports vector and bitmap, lossy and lossless compression, layered content, originally Aldus/later Adobe, header carries image info, suits high-color images) linking to a TIFF converter hub, and a "JPG – Joint Photographic Experts Group" card (paraphrased: lossy ~10:1–20:1 compression that trims size while keeping visual quality, widely used in web publishing) linking to a JPG converter hub.
2. **Configure screen.** Not observed interactively. The landing intro advertises options for resolution, quality, and file size, but no option names, defaults, ranges, or widgets were captured by the fetch reader (the converter workspace is a JS app). Whether TIFF→JPG exposes page selection, quality slider, resize inputs, or metadata toggles is unverified.
3. **Processing state.** Not observed. No spinner, progress, or status labels captured.
4. **Result screen.** Not observed interactively. No result actions, preview, or follow-up paths captured.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size caption, single-vs-ZIP behaviour, and any Share/Print/Continue actions are unknown. No Download click was executed.
6. **Reset / add-more / start-over.** Not observed. Whether the flow supports adding more files, converting again, or batch conversion is unverified.
7. **Errors and limits.** Not observed interactively. No per-file size, pixel, page-count, bit-depth, or quota text was captured from the fetched copy for this pair. No paywall, login wall, or free-tier gating was observed (no upload attempted).

## Competitor control inventory

Static-page evidence only; "unverified" means named in copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked). |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped file (unverified). |
| Direction indicator "TIFF to JPG" | Display | Fixed TIFF → JPG | Communicates conversion direction (observed in copy). |
| "TIFF Converter" link | Cross-link | — | Navigates to TIFF converter hub (observed as link; destination not followed). |
| "JPG Converter" link | Cross-link | — | Navigates to JPG converter hub (observed as link; destination not followed). |
| Resolution / quality / file-size options | Workspace controls (per intro sentence) | — | Adjust output (unverified — no control names, defaults, or ranges captured). |
| Convert action | Primary action | — | Starts conversion (unverified — label not captured). |
| Download | Result action | — | Saves output (unverified). |
| Header: Tools, API, Pricing, Sign in, Sign up | Nav | — | Site navigation (observed; not used). |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage.

1. **Landing (`/image-tools/tiff-to-jpg/`).** H1 "Convert TIFF to JPG". Hero drop zone with "Choose TIFF" button (initially `disabled` until JS hydrates, then enabled) and hidden file input `accept=".tif,.tiff,image/tiff"` (`multiple="false"`). Drag hint "or drop … here" and formats line naming TIFF (`.tif, .tiff`) with the 16 MB ceiling. "Clear selection" hidden until a file exists. Below: "How TIFF to JPG Conversion Works" section (transparency/color/pixel-fidelity, encoding/file-size/quality, private on-device processing/metadata removal, companion editing + sibling formats, works-everywhere + optional sharing), 4-step how-to (1: choose or drag TIFF up to 16 MB / 4,096 px per side / 12.5 MP; 2: review format notes — first page of 8-bit RGB/RGBA, EXIF applied; 3: click Convert to run local 8-bit sRGB encoding; 4: save `.jpg` via download or Share privately expiring link to one recipient email), FAQ accordions (transparent regions → white; multi-page/16-bit/CMYK limits; JPG quality-92 size/sharpness; size/pixel limits; no-upload/metadata removal; free on all devices with pointer to TIFF→PNG), guides links, and related-tools tiles (TIFF→PNG/WebP/AVIF). `<noscript>` note: "Enable JavaScript to use this tool."
2. **Upload.** "Choose TIFF" opens a single-file picker; drag-and-drop onto the zone works the same (`selectFiles` in `browser-workflow.ts`). Immediate validation: wrong extension/MIME → wrong-type error naming the file and accepted formats; empty file → empty-file error; over 16 MB → per-file-too-large error with human-readable ceiling. Single-file group (`minFiles 1, maxFiles 1`); total-bytes check also applies. On success the selection list shows "`<name>` · `<size>`", "Clear selection" appears, and the generic workspace opens (preview stage + meta + "Upload again"). Status announces selection count. In `/app/` the same shell runs under the app layout with left rail / slim header / "Reset tool" header button.
3. **Configure screen.** This pair has **no output option fields** (`conversionDefinition('tiff','jpg')` passes no `fields`, no `imagePreview`). The workspace panel shows: `<h2>` title "Convert TIFF to JPG", `<h3>` action row "Convert TIFF to JPG", the processing note "This tool processes files on your device.", and the static limitations list: (a) "Exports the first page of an 8-bit RGB or RGBA TIFF. EXIF orientation is applied." (b) "JPG is lossy. Transparent pixels are composited on white." (c) "Images can have up to 4,096 pixels on either side and 12.5 megapixels." (d) "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed." There are no quality sliders, resize inputs, page pickers, or background-color choices. Primary button "Convert TIFF to JPG" (`data-run`, `type="submit"`) is disabled until a file is queued; "Upload again" re-opens the picker; header "Reset tool" (app) / "Clear selection" empties state.
4. **Processing.** Clicking Convert sets busy state (controls fieldset disabled, `aria-busy`, status "Processing…"). Engine: browser WASM worker (`image-worker.ts` + `image-codecs.ts`, ImageMagick): `identify()` must return `tiff` (PhotometricInterpretation RGB check; non-RGB TIFF rejected as invalid); `readImages` with `frameCount: 1` reads first page only; `depth > 8` rejected; dimensions checked against 4,096 px/side and 12.5 MP; `autoOrient()` applies EXIF; ICC profile mapped to 8-bit sRGB else forced sRGB; `strip()` removes metadata; `depth = 8`; `convert(images,'jpg')` → `prepareOutput`: background white, alpha removed, `quality = 92`. Timeout 35 s → timeout error; worker init failure → worker error. No byte traffic leaves the device (Playwright `image-tools.spec.ts` pattern asserts local-only conversion; share-session check only fires when Share is clicked).
5. **Result.** Status "Your image is ready to download." Results section lists one row: "`<base>.jpg` · `<size>` · `<W> × <H>`" with an inline `<img class="result-image">` preview (rendered for `image/jpeg` blobs on checkerboard background) and a "Download image" link (`aria-label` "Download image `<filename>`", `download` attribute, blob URL). Filename: source basename sanitized (`[/\\\x00-\x1f]` → `_`), extension replaced with `.jpg` (e.g. `rgba.tiff` → `rgba.jpg`, `two-pages.tiff` → `two-pages.jpg`); duplicates get `-2`, `-3` suffixes; no `-edit` suffix on conversions. A "Share privately `<filename>`" button appears when `canShareResult` passes (recipient-email expiring link; guest dialog offers sign-in; creating the link requires sign-in and hits the network only then). No save-to-cloud, no continue-in-another-tool links, no ZIP (single output).
6. **Reset / add-more / start-over.** "Clear selection" empties files, results, and errors and refocuses Choose. "Upload again" re-opens the picker for a replacement file (single-file flow — no multi-add). Header "Reset tool" (app route) does the same. Changing the file or any option clears results via `clearResult`. There is no one-click "convert again with same file" beyond pressing Convert again after clearing results; results persist until the selection changes.
7. **Errors and limits (exact strings from `image-tool.ts` `imageMessages` + shared `tool` copy).** Wrong type / empty / oversize at pick time (shared `wrongType`/`empty`/`fileTooLarge`); "Choose at least … " min-files guard on submit; "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (invalid — covers non-RGB TIFF, 16-bit/grayscale/CMYK TIFF, corrupt files); "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (dimensions); "The requested image could not be encoded. Try a smaller image or another output format." (encode); "Processing took too long on this device. Try a smaller image or fewer frames." (timeout); "The image processor could not be started. Reload the page or try a current browser." (worker). Stated ceilings: 16 MB per file, 4,096 px per side, 12.5 MP, 8-bit RGB/RGBA only, first page only, EXIF applied, metadata stripped, JPG quality 92 with white flattening.
8. **Pair edge case — transparency (tested on ours via existing spec, not live in this session).** `rgba.tiff` (48×24 RGBA) → JPG composites alpha on solid white `#FFFFFF` (`backgroundColor = White` + `alpha Remove`). Playwright matrix (`tests/image-tools.spec.ts` tiff→jpg case) asserts the transparent-corner pixel exports as `[255,255,255,255]` while a red pixel stays red-dominant. **Multi-page note:** `two-pages.tiff` (2 pages, 12×8) exports page 1 only at 12×8 with lead pixel `[10,190,40,255]` (asserted in the "exports the first TIFF page" test against `tiff-to-png`; same `frameCount: 1` path serves `tiff-to-jpg`). No animation path exists for this pair (TIFF input treated as still; `frameNote` not listed for conversions to JPG).

## Gap analysis

P0 (missing/broken vs the competitor flow):
- P0-1 No output controls vs advertised competitor options. CloudConvert's landing copy promises controls for resolution, quality, and file size; our TIFF→JPG panel exposes zero fields (fixed full-dimension export, fixed quality 92, white flattening). If scope stays fixed-quality, the how-to/FAQ already discloses it — but a user arriving from CloudConvert expecting a quality slider or resize input will find no equivalent. Closest in-app workaround (Compress/Resize image afterwards) is mentioned only in passing on sibling pages, not as a result continue link here.
- P0-2 Multi-page TIFF silently truncated to page 1. We disclose it in limitations/FAQ ("first page … Extra pages … are omitted"), which is better than silent failure — but the workspace shows no page count ("2 pages detected, exporting page 1") and offers no page picker. A user converting a scanned multi-page TIFF expects either all pages or a choice; today pages 2+ are dropped without a pre-convert warning in the workspace itself.

P1 (usability):
- P1-1 No pre-convert transparency warning in the workspace. The white-flattening fact lives in the static limitations list, but after picking an RGBA TIFF the preview panel does not restate "transparent areas will become white". First-time users only discover it post-download.
- P1-2 Result is a dead end for follow-up work. No "Compress this JPG", "Resize", or "TIFF→PNG instead (keeps transparency)" links under the download row. The public page links sibling converters editorially, but the result panel itself has Download + Share only.
- P1-3 Single-file only with no batch path. CloudConvert funnels batch/queue flows; we accept exactly one TIFF per run (`multiple="false"`). Repeated converts require re-picking each file. If single-file is by design, the formats line should say "one file per run" explicitly.

P2 (polish):
- P2-1 Filename is derived (`<base>.jpg`) with no rename affordance; repeated exports of the same base across runs collide in Downloads (in-run dedupe `-2` exists, cross-run does not).
- P2-2 No output size estimate or before/after size comparison (TIFF→JPG usually shrinks; showing "`48 KB` → `~9 KB`" would confirm the quality-92 value proposition).
- P2-3 No save-to-cloud or copy-link-for-anyone path; Share is recipient-email + sign-in by design — keep, but result copy already states it plainly ("Share privately … to one recipient email"), so no change needed beyond keeping it accurate.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use. All paths are relative to the repo root.

1. **Pre-convert first-page + transparency notice (P0-2, P1-1).**
   - Where: generic workspace panel for this slug. Cleanest hook: `src/tools/tool-workspace.ts` `showGenericWorkspace` (workspace-meta block) or a slug-scoped note injected from `src/tools/definitions/tiff-to-jpg/definition.ts` limitations — prefer rendering a dynamic line in the panel, not editing shared error strings.
   - What: after a TIFF is selected and before Convert is pressed, show a note line under the limitations list: "Detected: `<name>` — `<W>` × `<H>` px · `<N>` page(s). Page 1 will be exported; transparent areas become white in JPG." W/H/N come from a lightweight `ping` (reuse `images.ping` semantics or the existing preview path — do not run the full encode twice). If page count cannot be determined pre-convert, fall back to the static sentence "Only the first page is exported; transparent areas become white in JPG."
   - States: while probing, show "Reading image info…"; on probe failure show nothing extra (static limitations already cover it; Convert-time validation stays authoritative).
   - Edge cases: `two-pages.tiff` → "2 pages … Page 1 will be exported"; single-page RGB (no alpha) → omit the transparency clause and show "Page 1 of 1 will be exported."; 16-bit/CMYK TIFF → leave to Convert-time invalid error, do not pre-empt with a different string.
   - A11y: plain text in the existing panel (no new live region); the existing `data-status` announcements stay the only live updates.

2. **Result continue links (P1-2).**
   - Where: `renderResults` in `src/tools/browser-workflow.ts`, gated to this slug (or all TIFF→JPG-like still conversions if trivially reusable — keep the gating to `config.slug === 'tiff-to-jpg'` in this pass).
   - What: under the download row render "Next steps:" followed by two links: "Compress this JPG" → `/app/compress-image/` (or `/image-tools/compress-image/` when the current page base is `/image-tools/`) and "Keep transparency instead (TIFF to PNG)" → the sibling route for the current base. Original wording: "Need a smaller file or a transparent background? Compress this JPG or convert to PNG instead."
   - Edge cases: plain navigation links (no blob handoff — note in code comment that the user re-picks the downloaded JPG); keep Share button behaviour unchanged; links must match the current route base (public vs app).

3. **Single-file scope label (P1-3, docs-only).**
   - Where: `src/tools/definitions/tiff-to-jpg/definition.ts` limitations + hero formats line (`BrowserWorkflow.astro` `groupLimits` rendering).
   - What: append limitation "One TIFF file per conversion — run again for additional files." Do not change `maxFiles`, accept list, or error strings (tests assert them).

4. **Responsive / keyboard / a11y (verify, already mostly present).**
   - Verify at 360 px width: "Choose TIFF", "Convert TIFF to JPG", "Upload again", "Clear selection", Download link, and Share button are reachable by Tab in logical order, meet ≥ 44 px targets, and show visible focus. Keep `role="status"` on status, `role="alert"` on error, `aria-invalid` on the Choose button when the group errors, and `aria-label="Download image <filename>"` on the download link. The drop zone remains enhancement-only (Choose button is the accessible path).
   - Touch: drop zone ≥ 44 px; result `<img>` preview is decorative-plus (`alt` from `imagePreview.resultAlt`) — keep.

5. **Edge cases to cover in tests (extend `tests/image-tools.spec.ts`, do not weaken existing asserts).**
   - `rgba.tiff` → `rgba.jpg`: `sharp` metadata `format === 'jpeg'` (spec maps jpg→`jpeg`), 48×24, transparent-corner pixel equals `[255,255,255,255]` (already asserted in the matrix — keep).
   - `two-pages.tiff` → `two-pages.jpg`: 12×8, lead pixel green-dominant (mirror the existing `tiff-to-png` first-page assert but for `.jpg`; account for JPEG lossy drift — assert green channel dominant rather than exact `[10,190,40,255]`).
   - Invalid TIFF (e.g. 16-bit or CMYK sample, or renamed `.png` → `.tiff`): Convert shows exactly "This file could not be read as a supported image. Choose a valid file in one of the listed formats." and no download link appears.
   - Oversize (> 16 MB) TIFF at pick time → per-file-too-large error and Convert stays disabled; wrong extension (`.png` picked on this tool) → wrong-type error naming accepted formats.

## Acceptance checklist

- [ ] Opening `/image-tools/tiff-to-jpg/` and `/app/tiff-to-jpg/` shows "Choose TIFF" (accepts `.tif, .tiff`), the 16 MB / 4,096 px / 12.5 MP ceilings, and the first-page + white-flattening notes.
- [ ] Picking `rgba.tiff` then clicking "Convert TIFF to JPG" downloads `rgba.jpg` (48×24, real JPEG magic bytes) whose transparent corner is white `[255,255,255,255]` and whose red area stays red-dominant.
- [ ] Picking `two-pages.tiff` downloads `two-pages.jpg` at 12×8 (page 1 only, green-dominant lead pixel); the workspace states only page 1 is exported.
- [ ] Picking a non-TIFF (e.g. `.png`) or empty file shows the wrong-type/empty error; picking a > 16 MB file shows the too-large error; Convert stays disabled until a valid file is queued.
- [ ] Converting a 16-bit/grayscale/CMYK TIFF (or corrupt file) shows exactly the invalid-file message and no download row appears.
- [ ] Result row shows "Download image" with `aria-label` "Download image `<filename>`", human-readable size, `W × H` dimensions, inline JPEG preview, and (when eligible) the Share-privately button; guest Share dialog offers sign-in and no file bytes leave the device except on explicit Share.
- [ ] "Clear selection" and "Upload again" (and app header "Reset tool") reset files/results/errors; changing the file clears stale results; status/error live regions announce correctly.
- [ ] No file bytes leave the device during pick/convert (no file-traffic requests; cf. existing local-only assertions); keyboard-only flow (Tab → Enter on Choose/Convert/Download) works at 360 px width.

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.open` → `[browser.not_attached]`), so landing/upload/configure/processing/result screens could not be captured. No screenshot files exist under `.scratch/workflow-audits/tiff-to-jpg/` (directory created; empty). Do not treat this audit as visually verified.
- Competitor download: **NOT observed (no).** No file was uploaded to CloudConvert and no Convert/Download action was executed; filename, format, size, ZIP behaviour, share/print/continue actions, and any login/paywall prompts are unknown. Option claims above (resolution/quality/file-size) come from the landing intro sentence only and are paraphrased; no option names, defaults, or ranges were captured.
- Our-app conversion: **not executed live in this session** (same browser blocker). Behavioural claims (quality 92, white flattening, first-page-only, filenames, error strings) come from source (`image-codecs.ts` `prepareOutput`/`readImages frameCount: 1`, `image-tool.ts` messages, `browser-workflow.ts` selection/validation/results) plus the Playwright matrix which asserts tiff→jpg transparency flattening and the `tiff-to-png` first-page assert on the shared code path. Fixture facts re-verified here via sharp: `rgba.tiff` 48×24/4ch/1pp, `two-pages.tiff` 12×8/3ch/2pp.
- Blockers: (1) in-app browser unavailable — full click-through (upload, Convert, Download) blocked on both sites; (2) CloudConvert converter workspace is a JS app unreachable to the fetch reader — post-upload controls, processing UI, quotas, and paywalls unverified; never logged in, never paid, no credentials involved.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "TIFF Converter", "JPG Converter") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
