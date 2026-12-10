# Workflow audit — dng-to-gif (Convert DNG to GIF, image)

- Slug: `dng-to-gif`
- Category: image (conversion pair, DNG → GIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/dng-to-gif/
- Scribbleminds app route: http://127.0.0.1:4321/app/dng-to-gif/
- Competitor: CloudConvert — https://cloudconvert.com/dng-to-gif (page exists; HTTP 200 via fetch reader; did NOT fall back to /image-converter)
- Fixture used: `tests/fixtures/image-tools/bayer.dng` (12,691 bytes; little-endian TIFF-based DNG, 23 IFD0 entries incl. DNGVersion tag `0xC612`; ImageWidth 96 × ImageLength 64, 16 bps, CFA photometric; copied to `.scratch/workflow-audits/dng-to-gif/input.dng` for this audit)
- Access state: guest (no login, no account, no payment on either side; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.list` → `connected: false`), so no live upload, click-through, Download, or screenshots were possible. Competitor steps below come from fetched static page content (markdown + raw HTML/JSON props); interactive workspace/download behaviour is marked unverified. Our-app steps come from dev-server HTTP 200 on both routes, rendered page text, and source (`src/tools/definitions/dng-to-gif/`, `src/tools/image/image-tool.ts`, `image-codecs.ts`, `process-image.ts`, `formats.ts`, `conversion-marketing.ts`).

## Competitor workflow, step by step (CloudConvert DNG to GIF)

Observed from fetched page; short control labels quoted, descriptive copy paraphrased. Nothing below was clicked.

### 1. Landing / upload screen
- Heading "DNG to GIF Converter". Intro copy says the service converts image files online, lists common supported formats (PNG, JPG, GIF, WEBP, HEIC among others), and notes that options can adjust resolution, quality, and file size.
- Converter widget at top: input card "DNG" with file-image icon, centre arrow control labelled as a convert operation, connector text "to", output card "GIF". Both format cards are popover buttons (aria-labels observed: "Input format: DNG. Click to change.", "Output format: GIF. Click to change.").
- Upload card: heading "Select your file to convert", sub-copy "or drop your file here.", primary "Select File" button plus a "Select file source" dropdown button, hidden multi-file `<input type="file">`.
- Format explainer cards: "DNG – Digital Negative Image File" with a paragraph describing it as a vendor-neutral container for untouched sensor RAW data (digital negatives) kept for later adjustments such as white balance and grading, plus a "DNG Converter" link; "GIF – Graphics Interchange Format" with a paragraph describing 256-color, LZW-compressed, animation-capable web images that can also carry text, plus a "GIF Converter" link.
- Header nav: Tools, API, Pricing, Sign in, Sign up. Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact Us.

### 2. Configure screen
- NOT observed. The fetched landing copy mentions options controlling resolution/quality/file size, but no option names, defaults, sliders, or settings panel were captured (post-upload JS workspace unreachable to the fetch reader). No DNG→GIF-specific settings (demosaic, white balance, resize, color count, dither) were verified.

### 3. Processing state
- Not observed (blocked). No spinner/progress labels captured from static fetch.

### 4. Result screen
- Not observed (blocked). No preview, file list, or post-result actions verified.

### Download behaviour
- NOT observed (blocked — no file uploaded, no Convert/Download clicked). Actual filename pattern, GIF size, single-vs-ZIP behaviour, and any free-tier gating/paywall prompts are unknown.

### Reset / add-more / start-over behaviour
- Not observed. The hidden file input carries a `multiple` attribute, but whether the DNG→GIF flow accepts batches or is single-file is unverified.

## Error and limit behaviour (competitor)
- Not observed. No per-file size, pixel-dimension, page/frame, or quota numbers were captured from the fetched copy. No error strings verified.

## Control inventory (competitor — from static fetch, not clicks)
| Control | Type | Default / options | Behaviour when used (observed or unverified) |
|---|---|---|---|
| Input format card "DNG" | popover button | DNG selected | UNVERIFIED (not clicked): expected to open format picker |
| Output format card "GIF" | popover button | GIF selected | UNVERIFIED: expected to open format picker |
| Operation arrow (convert) | button, `aria-label "Operation: convert"`, observed `disabled` in static HTML | — | UNVERIFIED: operation switcher, disabled pre-upload in snapshot |
| "Select your file to convert" + "or drop your file here." | dropzone copy | — | Communicates upload intake (observed in copy) |
| "Select File" | primary button | — | UNVERIFIED: expected to open file dialog (hidden input is `multiple`) |
| "Select file source" | dropdown button | — | UNVERIFIED: expected alternate sources (URL/cloud — not verified) |
| "DNG Converter" / "GIF Converter" | links | — | Navigate to sibling converters (observed hrefs) |
| Header: Tools, API, Pricing, Sign in, Sign up | links/buttons | — | Site nav (observed; not part of conversion flow) |

## Our current workflow (Scribbleminds)

Verified via dev-server HTML + source + fixture header read. Control behaviour is code- and page-text-derived, not click-verified.

### 1. Landing / upload (public route)
- Hero workspace: "Choose DNG" button + "or drag files here" text. Accepts `.dng` (`image/x-adobe-dng`), exactly 1 file, max 16 MB per file. "Clear selection" and "Upload again" controls appear after a file is chosen (labels observed in rendered page text).
- Limits listed up front: "Develops a supported Bayer-mosaic DNG as an 8-bit image. Color and exposure can differ from your camera preview." / "GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels." / "Images can have up to 4,096 pixels on either side and 12.5 megapixels." / "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed."
- Marketing body (original copy): Bayer-mosaic development in WebAssembly with camera white balance; 256-color adaptive GIF palette with 1-bit transparency; metadata stripped (GPS, serials, ICC); sibling links (DNG to JPG, DNG to PNG, Edit Photo, Images to PDF); 4-step how-to; 6 FAQs; related-tool tiles.

### 2. Configure / workspace (app route)
- Same single-file input. Primary action "Convert DNG to GIF". Note "This tool processes files on your device."
- No user-facing settings: no resize, quality, palette-size, dither, white-balance, or exposure controls. No image preview component (`conversionDefinition` passes no `imagePreview`; preview is `undefined` for this tool).

### 3. Processing
- Code path is fully local: `imageProcessor({ from: 'dng', to: 'gif' })` → WASM worker (`image-worker.ts`) → `readImages(bytes, 'dng')` with `use-camera-wb=true`, single-frame ping+read, `autoOrient`, sRGB transform (or assigned sRGB), `strip()` metadata, `depth = 8` → `encode`/`convert` to GIF. 35 s timeout, AbortSignal honoured, worker terminated on dispose.
- DNG detection: TIFF-based IFD0 must contain DNGVersion tag `50706` (`0xC612`); otherwise the file is treated as TIFF or rejected. Fixture satisfies this (tag present).
- Single still frame only: `frameCount: 1`, animated-input animation path does not apply (DNG is still-only).

### 4. Result
- Success text "Your image is ready to download." with "Download image" button (code: `download: 'Download image'`, `success: 'Your image is ready to download.'`).
- Output filename = input basename with `.gif` extension (sanitized, `imageProcessor` naming: strip extension, replace path separators/control chars, fallback `image`; duplicates get `-2`, `-3` suffixes; extension from `formats.gif`). Dimensions preserved at source display size (no resize step).
- "Share privately" action available after conversion (recipient-email-locked expiring link; sign-in required for sharing; network only on Share).
- Result also reports dimensions (`{ width, height }` from worker reply).

### Errors / limits (ours — code-verified strings in `imageMessages`)
- Unreadable/unsupported file → "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
- Over-dimension/frame breach → "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (ceilings: 4,096 px/side, 12.5 MP total)
- Encode failure → "The requested image could not be encoded. Try a smaller image or another output format."
- Timeout → "Processing took too long on this device. Try a smaller image or fewer frames."
- Worker start failure → "The image processor could not start. Reload the page or try a current browser."
- Fixture check: 96×64 (6,144 px) is ~0.05% of the 12.5 MP ceiling and 12,691 bytes is ~0.08% of 16 MB — well inside limits; expected to pass validation (engine run itself not performed — WASM needs a real browser).

### Edge case tested (one pair edge case, code/header-verified, no browser run)
- RAW-look + dimensions + palette-fit on `bayer.dng`: source is opaque Bayer-mosaic sensor data (CFA photometric `32803`, 16 bps) with no alpha, no layers/composite, no animation. Expected behaviour per code and FAQ copy: demosaic with camera white balance to 8-bit sRGB at full 96×64 display size (no padding/crop/resize), then quantize to ≤256-color GIF with 1-bit transparency; photographic gradients will band (FAQ says to prefer PNG/WebP for smooth gradients); brightness/contrast may differ from the embedded camera preview because proprietary tone curves are bypassed (FAQ calls this out explicitly). No white-background compositing applies (opaque input; the white-flatten step is JPG-only in `prepareOutput`).

## Gap analysis

### P0 (missing / broken)
1. P0-1 — No upload/convert/download click-through was possible in this session (no interactive browser), so our live workflow is code- and page-text-verified only. Before building on this audit, replay `input.dng` through the real UI and confirm the success message, downloaded filename (`input.gif`), GIF magic bytes, and 96×64 dimensions.
2. P0-2 — Competitor workspace/options/processing/result/download flow entirely unverified (same blocker: JS app unreachable to fetch reader). Do not treat any claimed CloudConvert settings, batch, quota, or paywall behaviour as a requirement.

### P1 (usability)
1. P1-1 — Zero conversion settings on either verified surface (competitor options unverified; ours has none by design). GIF banding on RAW photos is the top visual risk — consider an inline hint near Convert ("Photos may band at 256 colors — try DNG to PNG for smooth gradients") rather than new settings; FAQ already says this but it sits below the fold.
2. P1-2 — No pre-convert feedback: DNGValidity (Bayer-mosaic supported vs. unsupported variant), pixel dimensions, and palette-fit risk only surface at/after Convert. A file-chip line ("96 × 64 · 12.7 KB · Bayer DNG") would catch wrong-file drops early.
3. P1-3 — No preview before download (no `imagePreview` for conversion pairs). Users convert blind on RAW look; a first-frame thumbnail after processing (before download) would de-risk the RAW-tone surprise.

### P2 (polish)
1. P2-1 — Result is a dead end for follow-up work: no "Open in Edit photo / Resize / Compress" carry-over of the GIF blob. Sibling links exist in marketing copy but not as one-click post-result actions.
2. P2-2 — Competitor funnels multi-source intake (URL/cloud source dropdown suspected but unverified); ours is local-file-only by design — keep, but make sure the wrong-extension error names the accepted `.dng` explicitly.
3. P2-3 — Filename collisions resolve silently with `-2` suffixes; fine, but the result caption should show final size + dimensions so users can confirm the full-resolution claim.

## Intern implementation spec

Build/keep three screens with original wording (do not copy competitor text):

1. **Upload screen** — dropzone + "Choose DNG" button; accept `.dng` (+ `image/x-adobe-dng`), 1 file, 16 MB max. Show limits line: "DNG (.dng) · 1 file · 16 MB per file" plus the four limitation bullets verbatim from `image-tool.ts` (Bayer-mosaic note, 256-color/1-bit note, 4,096 px / 12.5 MP note, 8-bit sRGB + metadata-removed note). Invalid file (wrong extension, empty, oversize, non-Bayer/unsupported DNG) → inline error "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Keep "Clear selection" / "Upload again".
2. **Ready/convert screen** — file chip (name + size; add dimensions when cheap: "96 × 64") + primary button "Convert DNG to GIF". No settings (fixed: camera white balance, auto-orient, 8-bit sRGB, full display dimensions, strip metadata). Show note "This tool processes files on your device."
3. **Result screen** — success text "Your image is ready to download.", "Download image" button (filename `<input-basename>.gif`), dimensions caption ("96 × 64 · 8-bit GIF"), plus secondary "Share privately" (sign-in gated, recipient email + expiry + copy link). Keep "Convert another" / "Upload again" reset. Optional P1 improvement: result thumbnail + banding hint ("Smooth gradients may show bands at 256 colors — try DNG to PNG for photos.").
- **Responsive**: dropzone full-width ≤640 px; buttons ≥44 px targets; result actions stack vertically on mobile.
- **Keyboard/a11y**: dropzone focusable and Enter/Space-triggered; file input has accessible label; errors via `role="alert"`; focus moves to success heading on completion; all actions real `<button>`s with visible focus rings.
- **Edge cases**: empty file → invalid message; >16 MB → pick-time rejection; >4,096 px/side or >12.5 MP → dimensions message; non-DNG (e.g. renamed JPG) → sniff via `identify()` (DNGVersion tag check) → invalid message; unsupported Bayer variant/encode failure → encode message; download filename sanitized, fallback `image.gif`; RAW tone differs from camera preview → expected, covered by FAQ/limits copy (not an error).

## Acceptance checklist
- [ ] Fixture `input.dng` uploads, converts, and downloads `input.gif` (GIF89a magic, 96×64, ≤256 colors) with success text "Your image is ready to download."
- [ ] Wrong-extension/empty/oversize drops show the exact invalid/dimensions messages and are announced to screen readers.
- [ ] Over-limit image (>4,096 px/side or >12.5 MP) shows exactly "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
- [ ] Conversion runs with network disabled (fully local); only Share causes a network request.
- [ ] Keyboard-only flow (choose → convert → download) works with visible focus throughout.
- [ ] Mobile 360 px layout: no horizontal scroll, stacked result actions.
- [ ] No competitor copy, artwork, or assets used anywhere in UI or code.

## Evidence and blockers
- Fixture: `.scratch/workflow-audits/dng-to-gif/input.dng` (copied from `tests/fixtures/image-tools/bayer.dng`; verified 12,691 bytes, 23 IFD0 entries, DNGVersion tag present, 96×64, 16 bps CFA).
- Headless check: TIFF/DNG header parsed with Python struct (dimensions + DNGVersion confirmed); WASM engine run NOT performed (needs real browser worker).
- Screenshots: **0 taken — BLOCKED**: no interactive browser attached (`tabs.list` → `connected:false`), so landing/upload/configure/processing/result screenshots and upload clicks/downloads on both sites were impossible.
- Competitor download observed: **NO** (blocked, same reason). Control inventory and flow above come from static page fetch, not clicks; options/processing/result/error/limit behaviour is unverified.
- Our-workflow behaviour above is code- and page-text-derived, not click-verified; a follow-up pass with an attached browser should screenshot each state and perform the real download.
- Competitor text policy: page copy paraphrased throughout; only short control labels ("Select File", "DNG", "GIF", "DNG Converter") quoted verbatim.

## Screenshots
(none — blocked, see above)

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
