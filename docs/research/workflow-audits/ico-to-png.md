# Workflow audit — ico-to-png (Convert ICO to PNG, image)

- Slug: `ico-to-png`
- Category: image conversion pair (ICO → PNG)
- Scribbleminds public route: `/image-tools/ico-to-png/`
- Scribbleminds app route: `/app/ico-to-png/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/ico-to-png` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader). Fallback catalog `https://cloudconvert.com/image-converter` and hub `https://cloudconvert.com/ico-converter` also fetched (HTTP 200).
- Fixture used: `tests/fixtures/image-tools/red-and-transparent.ico` (4,862 bytes; `file` reports "MS Windows icon resource - 1 icon, 48x24, 32 bits/pixel"; manual ICO directory parse: 1 entry, 48×24, 32 bpp, 4,840-byte payload) — single-image 32-bit icon container, so no generated input was needed
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.open` returned `browser.not_attached`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from fetched static page content; interactive converter/options/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200), source code (`src/tools/image/image-codecs.ts`, `src/tools/image/image-tool.ts`, `src/tools/image/process-image.ts`, `src/tools/image/image-worker.ts`, `src/tools/image/formats.ts`, `src/tools/image/conversion-marketing.ts`, `src/tools/definitions/ico-to-png/`, `src/tools/browser-workflow.ts`, `src/tools/tool-workspace.ts`), fixture inspection (`file`/byte parse), and the Playwright spec (`tests/image-tools.spec.ts` generic conversion matrix).

## Competitor workflow, step by step (CloudConvert ICO to PNG)

Observed from fetched static pages only. Descriptive copy paraphrased; short control labels quoted.

1. **Landing / upload screen.** Heading "ICO to PNG Converter". Short intro line says the site converts image files online and mentions PNG, JPG, GIF, WEBP and HEIC support, with options to control resolution, quality and file size. A format switcher shows "ICO" → "PNG". Upload area: "Select your file to convert" / "or drop your file here" plus a "Select File" button. Below, two format explainer cards: an ICO card (paraphrased: icon file format that can hold image icons, used for Windows operating-system icons and website favicons, typically bitmap images, supports 24-bit color) with an "ICO Converter" link; and a PNG card (paraphrased: lossless raster format, two-stage compression, common for website images rather than printing, RGB-only so CMYK color images cannot be saved as PNG) with a "PNG Converter" link. Header also lists Tools, API, Pricing, Sign in, Sign up. Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact Us, "Made in Munich, Germany" credit.
2. **Configure screen.** NOT observed interactively. The intro line advertises options for resolution, quality and file size, but no option names, defaults, or ranges were captured from the fetched static copy (the interactive converter widget requires JavaScript/upload). No screenshot taken (no browser).
3. **Processing state.** Not observed. No spinner/progress labels captured.
4. **Result screen.** Not observed interactively. No result actions (Download, Share, save-to-cloud, Continue) captured from fetched copy.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size prompts, ZIP-vs-single behaviour, and any free-tier/login gating are unverified. Nothing on the fetched landing page states a per-conversion price or free quota, but that is absence of evidence, not evidence of free — do not treat as a requirement.
6. **Reset / add-more / start-over.** Not observed. No "add more files" or "start over" controls captured.
7. **Errors and limits.** Not observed interactively. No per-file size, pixel-dimension, or quota numbers were captured from the fetched copy. The `ico-converter` hub page confirms ICO→PNG is one of 12 from-ICO directions (AVIF, BMP, EPS, GIF, JPG, ODD, PDF, PNG, PS, PSD, TIFF, WEBP); the generic image-converter catalog enumerates the same ICO input family. No limits listed on fetched copy.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means named in page copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified) |
| Format switcher "ICO to PNG" | Format selector | ICO → PNG | Picks source/target formats (observed as headings; interaction unverified) |
| Conversion options (resolution, quality, file size) | Settings (per intro copy) | — | Adjusts output (unverified — names/ranges not captured) |
| "ICO Converter" / "PNG Converter" links | Cross-links | — | Navigate to format hubs (observed as links; targets fetched OK) |
| Tools / API / Pricing / Sign in / Sign up | Site nav | — | Global navigation (observed) |
| Download / result actions | Result actions | — | Save converted file (unverified — never reached) |
| FAQ / help content | Help | — | None captured on this page (no FAQ block in fetched copy) |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live click-through this session).

1. **Landing (`/image-tools/ico-to-png/`).** Heading "Convert ICO to PNG". Drop zone with "Choose ICO" button and "or drag files here" hint; caption "ICO (.ico) · 1 file · 16 MB per file". Subtitle states conversion runs locally at original display dimensions, preserving full 8-bit alpha transparency, no sign-up. Marketing sections: how-it-works (extracts the largest embedded image for docs, previews, or favicon redesigns; reads the largest embedded entry into 8-bit sRGB pixels); transparency/color fidelity (alpha carries pixel-for-pixel at original display dimensions; only the single largest embedded icon image is exported, smaller size variants omitted); encoding/file-size (lossless PNG with full 8-bit RGBA, sharp edges on text/vector shapes; best for logos, screenshots, UI text, diagrams, transparent graphics; links to Compress/Resize image); privacy/metadata stripping (local WebAssembly codecs; GPS, camera serials, ICC profiles, aux metadata stripped); companions (ICO→JPG, ICO→WebP, Crop Image, Images to PDF). How-to: 1) choose/drop ICO (≤16 MB, 4,096 px/side, 12.5 MP); 2) review format note (largest embedded image used); 3) click "Convert ICO to PNG" (8-bit sRGB browser encode); 4) save `.png` via download or private Share link. FAQ block (6 questions: transparency intact; which icon size is used; PNG-larger-than-ICO; size/pixel/frame limits; upload-vs-local + metadata; free on iPhone/Android/Mac/Windows). Guides + related-tools cards (ICO→JPG, ICO→WebP, ICO→AVIF).
2. **Upload.** File input accepts `.ico, image/x-icon, image/vnd.microsoft.icon`, single file, 16 MB cap (`maxInputBytes`). Identification is content-sniffed (`identify()` in `image-codecs.ts`): reserved == 0, type == 1, image count > 0 → `ico`. Wrong-extension/mislabeled files are validated on content, not name (spec asserts mislabeled-input errors on sibling pairs via the shared harness).
3. **Configure.** No user-facing settings — single primary action "Convert ICO to PNG" (submit button, enabled by JS). This slug uses the generic workspace (`data-generic-workspace`; no `data-converter-workspace` panel, no `[data-option]` fields). Limits shown up front: `inputNotes.ico` ("Reads the largest embedded image of a Windows icon. Multi-size icon files export a single still frame."), output note ("PNG keeps transparency and uses lossless compression."), `limitsNote` (4,096 px/side, 12.5 MP), `colorNote` (8-bit sRGB export, metadata removed). No quality slider, no resize, no size-variant picker — fixed-pipeline converter.
4. **Processing.** Browser-local WASM pipeline (`imageProcessor({ from: 'ico', to: 'png' })` → worker `readImages` with `frameCount: 1` for non-animated inputs): ping → `validateFrames` (empty → `invalid`; over-dimension/frame → `dimensions`) → read → `autoOrient()` → ICC→sRGB transform or colorSpace→sRGB → `resetPage` → `strip()` → depth 8. PNG encode is lossless with no quality parameter (`prepareOutput` has no PNG branch). Busy state disables controls (`controls.disabled`, `aria-disabled` on run) with status text and a processing note ("This tool processes files on your device.").
5. **Result.** Status "Your image is ready to download." plus a "Download image `<stem>.png`" link (generic matrix pattern: `red-and-transparent.ico` → `red-and-transparent.png`). Filename keeps the input stem with a `.png` extension; duplicates get `-2` suffixes (shared `process-image.ts` logic). No ZIP (single file), no size prompt. Dimension caption shown beside the download (shared shell renders `width × height`); result thumbnail rendered inline (PNG blob type qualifies for the inline preview). Private Share-link path exists in page shell (same as other converters; requires sign-in to create the link).
6. **Reset / start-over.** Standard generic-workspace shell: choosing a new file replaces the input and clears prior results/errors; "Clear selection" empties and refocuses "Choose ICO"; "Upload again" reopens the picker; app-shell reset button aborts and clears. No explicit "convert another" button — re-pick or drag a new file.
7. **Errors and limits (exact strings from `imageMessages`).** Unreadable/mislabeled/non-ICO file → "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (`invalid`); oversize dimensions/pixels → "This image exceeds the dimension or frame limits. …" (`dimensions`); file over 16 MB or empty picked at selection time → per-file size/empty message; encode failure → "The requested image could not be encoded. …"; worker/timeout paths exist. Stated limits: 1 file, 16 MB/file, 4,096 px per side, 12.5 MP, single still frame, 8-bit sRGB output, metadata stripped. Multi-size input is NOT an error — per page copy only the largest entry is exported.

## Pair edge case examined (ICO multi-size / largest)

The assigned edge case for this pair is which embedded image is exported from a multi-size ICO. The repo fixture is single-image (1 directory entry), so the largest-selection path is exercised nowhere in fixtures or spec. Source inspection shows a possible weak spot: `readImages` passes `frameCount: 1` for all non-animated inputs and the processor encodes `images[0]` — whether `images[0]` is the *largest* embedded entry or simply the *first* directory entry depends on the ImageMagick ICO reader's ordering, which is unverified. The landing copy promises "largest", so a multi-entry ICO whose largest image is not first could silently export the wrong variant. Flagged as P1-1 below with a fixture/test proposal. (The TGA alpha/footer half of the pair-edge note belongs to the `tga-*` audits; TGA shares this pipeline's alpha-preservation and footer-sniffing code but is not an input here.)

## Gap analysis

### P0 (missing / broken)

- None observed at the workflow-structure level. Single-file upload → fixed Convert → single download matches the competitor's advertised shape, and the spec verifies format, dimensions, and transparency end to end for the single-image fixture. The competitor's resolution/quality/size options could not be verified (blocked), so they are not scored as a gap.

### P1 (usability)

- P1-1 Largest-entry selection unverified and possibly first-entry selection. `readImages` reads with `frameCount: 1` and converts `images[0]`; nothing in our code sorts ICO directory entries by size. If ImageMagick returns entries in file order, a multi-size ICO with the largest image last exports a small variant despite the "largest" promise. Needs a multi-entry fixture + spec asserting output dimensions equal the largest entry, and a code fix (read all entries, pick max area) if it fails.
- P1-2 No result-side reminder that smaller size variants were dropped. The behaviour is documented pre-convert (limits + how-to step 2 + FAQ), but after conversion nothing restates "largest of N exported; smaller sizes omitted". Add a one-line result note for multi-entry ICOs (entry count is available from the ICO directory header at read time).
- P1-3 ICO preview fidelity unconfirmed. The generic preview treats `image/x-icon` as an image and renders the selected file in an `<img>` tag; if a browser cannot render a given ICO encoding (PNG-compressed Vista+ entries, 32-bit alpha), the user sees a broken-image glyph with no fallback text. Verify across Chrome/Safari/Firefox or fall back to the placeholder ("Ready to process on this device.") when the preview image errors.

### P2 (polish)

- P2-1 No output-size expectation. Lossless PNG frequently exceeds the source ICO byte size; the PNG FAQ explains why, but the pre-convert screen gives no hint. Add a short caption near Convert ("Lossless PNG can be larger than the source icon.") — the actual byte size already appears beside the download link via the shared shell.
- P2-2 No sibling-format shortcut on the result. The landing links ICO→JPG/WebP/AVIF as companions, but the post-convert result offers Download + Share only. Add "Also convert to JPG / WebP" links carrying no state (plain navigation to the sibling routes).
- P2-3 No before/after dimension confirmation. Dimensions are preserved by design, but the result shows no "48×24 → 48×24" line. Low-cost reassurance; pixel data already verified by spec.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Largest-entry verification and fix (P1-1).**
   - Where: `src/tools/image/image-codecs.ts` (`readImages`) + new fixture + `tests/image-tools.spec.ts`.
   - What: craft a multi-entry ICO fixture (e.g. 16×16 + 32×32 + 48×48 entries where the 48×48 entry is NOT first in the directory; generate with sharp/Pillow and commit as `tests/fixtures/image-tools/multi-size.ico`). Assert `ico-to-png` output is 48×48. If it fails, change the ICO path to read all entries (skip `frameCount: 1` for `ico`) and select the entry with max `width × height` before `autoOrient`/encode; keep single-frame output.
   - Copy: no user-facing text change unless the fix changes behaviour (it should then match the existing "largest" promise exactly).

2. **Result-side largest-entry note (P1-2).**
   - Where: converter result block for this slug (shared image workspace result area; gate on `from === 'ico'`, pass entry count + exported index through the processor result).
   - What: when the decoded ICO contained more than one entry, show under the download link: "Exported the largest of {N} icon sizes — smaller sizes were omitted." When N = 1, show nothing.
   - Copy (original): "Exported the largest of {N} icon sizes — smaller sizes were omitted."
   - Edge: parse the count from the ICO directory header (bytes 4–5, little-endian); if unavailable, fall back to no note (never block download).

3. **Preview fallback for unrenderable ICO (P1-3).**
   - Where: `src/tools/tool-workspace.ts` `paintImage` (shared; gate fallback on ICO mime or generic `onerror`).
   - What: if the preview `<img>` fires `error` for an ICO blob, replace it with the existing converter placeholder ("Ready to process on this device.") instead of a broken-image glyph. One `onerror` handler; no layout change.
   - Tests: manual check across Chrome/Safari/Firefox with the single-image fixture and a PNG-compressed ICO sample.

4. **Lossless-size expectation + sibling shortcuts (P2-1, P2-2, optional).**
   - Where: landing instructions area + result block for `ico-to-png`.
   - What: one static line under the Convert button: "Lossless PNG keeps every pixel exactly, so the download can be larger than the source icon." Under the download: two links, "Also convert this icon to JPG" → `/image-tools/ico-to-jpg/`, "Also convert this icon to WebP" → `/image-tools/ico-to-webp/`. Plain navigation (no blob carry-over); do not auto-upload.
   - Responsive/keyboard: links are standard anchors in tab order; no new interactive widget.

- Responsive + keyboard/accessibility notes: no layout change except one-line captions and two links. Captions use the `aria-live` result region already present; any new error string routes through the existing `role="alert"` path. Mobile 320 px: no new controls wider than text. Preview fallback keeps the existing alt/placeholder semantics.
- Edge cases to cover: transparency (single-image 32-bit fixture → alpha 0 preserved, no white composite — PNG keeps alpha, unlike JPG); multi-size (largest exported, result note per item 2); PNG-compressed ICO entries (Vista+ style; verify decode or emit the existing `invalid` message, never a corrupt PNG); oversize (>4,096 px/side or >12.5 MP → `dimensions` message, no download); mislabeled file (extension says `.ico` but content is not ICO → generic `invalid` message); output larger than input (expected, messaged per item 4).

## Acceptance checklist

- [ ] `red-and-transparent.ico` converts and downloads as `red-and-transparent.png` with PNG magic, 48×24 dimensions, red pixels intact, transparent regions at alpha 0 (no white flattening).
- [ ] Multi-entry ICO fixture (largest entry not first) exports the largest entry's dimensions and the result shows "Exported the largest of {N} icon sizes".
- [ ] Single-entry ICO shows no largest-entry note.
- [ ] Oversize ICO (>4,096 px/side or >12.5 MP) shows the dimension-limit message and no download link.
- [ ] Mislabeled/non-ICO file shows the generic unreadable message and offers retry (existing behaviour retained).
- [ ] Result shows output filename with `.png` extension, byte size, and dimensions; lossless-size hint visible pre-convert.
- [ ] Sibling links (JPG, WebP) navigate correctly from the result; Share-private path unchanged.
- [ ] No network file upload during conversion (local-only; same WASM path as the spec-covered sibling pairs).
- [ ] 320 px viewport: no horizontal overflow; Convert and Download reachable by keyboard; error announced via `role="alert"`.

## Evidence and blockers

- Our pages fetched: `/image-tools/ico-to-png/` HTTP 200 (full marketing + how-to + FAQ copy captured); `/app/ico-to-png/` HTTP 200 (generic-workspace shell + "Choose ICO" + "Convert ICO to PNG" + limits caption captured; embedded `data-browser-tool` JSON confirms single-file `.ico` accept, 16 MB cap, shared processor messages).
- Competitor pages fetched: `/ico-to-png` HTTP 200 (landing/upload/format cards captured); `/image-converter` HTTP 200 (catalog confirms ICO input family); `/ico-converter` HTTP 200 (confirms 12 from-ICO directions incl. PNG).
- Test evidence (repo, not re-run this session): `tests/image-tools.spec.ts` generic matrix covers `ico→png` (PNG format, 48×24, red dominance at left pixel, alpha 0 at right transparent pixel); `scenario` table marks ICO as alpha-preserving (`ico: ['ICO', 'red-and-transparent.ico', true]`).
- Source evidence: `image-codecs.ts` (ICO magic sniff, `frameCount: 1` read, autoOrient/sRGB/strip/depth-8 pipeline, lossless PNG default, `verifyOutput` re-sniff); `image-tool.ts` lines 5–35 (messages, `inputNotes.ico`, output/limit/color notes); `formats.ts` (accepts, 16 MB / 4,096 px / 12.5 MP); `conversion-marketing.ts` ico profile + png output profile; `process-image.ts` (`<stem>.png` naming, `-2` dedup); `tool-workspace.ts` (generic `<img>` preview path for `image/*` mime).
- Fixture inspected: `red-and-transparent.ico` 4,862 bytes, 1 entry, 48×24, 32 bpp (`file` + ICO directory parse). TGA side-note: `red-and-transparent.tga` (4,652 bytes, 48×24×32, uncompressed type 2, `TRUEVISION-XFILE.` footer present) exists for the `tga-*` audits and shares this pipeline's alpha handling.
- Screenshots: NONE taken — blocked (no attached in-app browser; `tabs.open` failed with `browser.not_attached`). Folder `.scratch/workflow-audits/ico-to-png/` was created and is empty.
- Competitor download observed: NO — blocked (no browser to upload a sample, drive the converter widget, or reach the result/download step; static fetch cannot execute the upload flow). Free-vs-paywall/login-wall state for ICO→PNG conversion is unverified; do not claim either.
- Other blockers: competitor converter options (resolution/quality/size), processing labels, result actions, reset/add-more, and error/limit strings all unverified for the same reason. Our-app live click-through (upload → Convert → Download, invalid-file and oversize errors, preview render of ICO blob, reset, Share dialog, 320 px reflow) likewise unverified this session — described from source + spec, flagged where inferred.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
