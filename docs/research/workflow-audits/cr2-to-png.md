# Workflow audit — cr2-to-png (Convert CR2 to PNG, image)

- Slug: `cr2-to-png`
- Category: image (conversion pair, camera-RAW source group)
- Scribbleminds public route: `/image-tools/cr2-to-png/`
- Scribbleminds app route: `/app/cr2-to-png/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/cr2-to-png` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader). Fallback hub `https://cloudconvert.com/image-converter` and `https://cloudconvert.com/cr2-converter` also fetched for direction enumeration.
- Fixture used: `tests/fixtures/image-tools/canon-eos-20d.cr2` (full-size Canon RAW; 7,489,116 bytes ≈ 7.1 MiB; bytes 8–12 are `CR 02 00`, matching the `identify()` sniff in `src/tools/image/image-codecs.ts`, so the engine detects it as `cr2`)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.list` returned `connected: false`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from the fetched static page content (landing copy, listed formats, converter hub); interactive upload/configure/processing/download behaviour is marked unverified. Our-app steps come from the dev-server page copy (both routes returned content), source (`src/tools/image/image-tool.ts`, `image-codecs.ts`, `conversion-marketing.ts`, `formats.ts`), and the Playwright spec (`tests/image-tools.spec.ts`).

## Competitor workflow, step by step (CloudConvert CR2 → PNG)

Observed from the fetched static pages. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "CR2 to PNG Converter". Intro line states the service converts image files online and that options can control resolution, quality, and file size. Direction indicator shows CR2 → PNG. Primary action "Select File" plus hint text "or drop your file here". Two format explainer cards: CR2 described as an uncompressed, untouched Canon camera RAW ("digital negative") that preserves maximum sensor information for later adjustments such as white balance and grading, linking to the CR2 converter hub; PNG described as a lossless raster format using two-stage compression, RGB-only (no CMYK), suited to web images rather than print, linking to the PNG converter hub.
2. **Configure screen.** Not observed interactively. The only evidence is the landing line about options controlling resolution, quality, and file size — the actual settings UI (control types, defaults, ranges) is unverified.
3. **Processing state.** Not observed. No spinner/progress labels captured.
4. **Result screen.** Not observed. No result actions captured from the static page.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size prompts, ZIP-vs-single behaviour, and any conversion-minute/quota prompts are unknown. Nothing was uploaded and no Download action was executed.
6. **Reset / add-more / start-over.** Not observed.
7. **Errors and limits.** Not observed interactively. No per-file size, pixel-dimension, or free-tier quota numbers were captured from the fetched copy. The CR2 hub page (`/cr2-converter`) enumerates CloudConvert's CR2 target directions: AVIF, BMP, EPS, GIF, ICO, JPG, ODD, PDF, PNG, PS, PSD, TIFF, WEBP — a much wider target set than Scribbleminds publishes (CR2 → JPG, PNG only).

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means the control is named in page copy but was not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked). |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified). |
| Direction indicator (CR2 → PNG) | Display | Fixed pair on this URL | Communicates conversion direction (observed in copy). |
| Quality/resolution/file-size options | Settings (per intro line) | Unknown | Adjust output characteristics (unverified — settings UI never rendered in fetched copy). |
| CR2 explainer card + CR2 Converter link | Cross-link | `/cr2-converter` | Navigates to the CR2 hub with all 13 target directions (observed). |
| PNG explainer card + PNG Converter link | Cross-link | `/png-converter` | Navigates to the PNG hub (observed). |
| Site nav (Tools, API, Pricing, Sign in, Sign up) | Nav | — | Standard site navigation (observed; not used). |

## Our current workflow, step by step

Verified via dev-server page copy + source + existing Playwright coverage (no live click-through in this session).

1. **Landing (`/image-tools/cr2-to-png/`).** H1 "Convert CR2 to PNG". Hero drop zone: "Choose CR2" button plus "or drag files here"; format line "CR2 (.cr2) · 1 file · 16 MB per file". Subtitle: browser-local development of supported Bayer-mosaic CR2 into 8-bit sRGB PNG at full dimensions, no RAW upload. Trust bullets: 100% browser-local; Bayer demosaic with camera white balance; `.cr2` up to 16 MB / 4,096 px per side / 12.5 MP on desktop and mobile. Marketing sections cover how conversion works (WebAssembly demosaic, no Lightroom/Canon software), transparency/color fidelity (opaque output; no Picture Style curve so brightness/saturation can differ from camera preview), PNG encoding/size (lossless; output can exceed source bytes), privacy/metadata stripping, companion tools (CR2 to JPG, Edit photo, Images to PDF), and 6 FAQs (transparency, LCD-preview difference, PNG larger than CR2, size/pixel/frame limits, privacy/EXIF, free on all platforms). `<noscript>` handling per shared workflow shell (JS required).
2. **Upload.** Single-file input (`accept` includes `.cr2` + `image/x-canon-cr2`; `maxFiles: 1`, `maxFileBytes: 16 MiB`). The 7.1 MiB Canon fixture fits the byte ceiling. Non-CR2/unreadable input → exact string "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Detection is magic-byte based (`identify()` sniffs `CR 02 00` at offset 8; verified against the fixture in this audit via node).
3. **Configure.** No settings fields exist for this pair — `conversionDefinition('cr2','png')` passes no `fields`, so there is no quality slider, resize control, or output toggle. Correct by design (PNG is lossless; dimensions preserved), and a deliberate contrast with the competitor's advertised resolution/quality/file-size options. The only pre-convert note is the RAW behavior line: "Develops a supported full-size Bayer-mosaic Canon CR2. Dimensions, color and exposure can differ from your camera preview."
4. **Processing.** Standard browser-workflow busy state (controls disabled, live-region status). Engine: `readImages()` with `use-camera-wb` define → auto-orient → sRGB → strip metadata → depth 8; `encode()` writes lossless PNG. Over-limit pixels → "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." Encoder failure → "The requested image could not be encoded. …". Slow devices → timeout message. Worker failure → reload guidance.
5. **Result.** Success status "Your image is ready to download." plus a Downloads section: "Download image" link for the `.png` output (Playwright helper downloads it as `canon-eos-20d.png`) with human-readable size, and the optional "Share privately" flow (expiring recipient-verified link; upload happens only on explicit share). No save-to-cloud and no continue-in-another-tool actions. Existing Playwright test asserts the converted PNG is 3522 × 2348 (8.27 MP — inside the 4096 px / 12.5 MP ceilings), format `png`, with real tonal variance per channel (max−min > 150, stdev > 20), proving the Bayer data is genuinely developed rather than passing through a thumbnail.
6. **Reset / start-over.** Hero "Clear selection"-equivalent reset control (shared `BrowserWorkflow` shell) empties files/results/errors; `/app/` header reset does the same. Single-file tool: choosing a new file replaces the previous result.
7. **Errors and limits (exact strings).** Invalid: "This file could not be read as a supported image. …"; dimensions: "This image exceeds the dimension or frame limits. …"; encode/timeout/worker messages per `imageMessages`. Stated limits: 1 file, 16 MB per file, 4,096 px per side, 12.5 MP; supported full-size Bayer-mosaic CR2 only (verified Canon EOS 20D variant); metadata (GPS, serials, ICC) stripped; EXIF orientation applied via `autoOrient()`. All processing local — the image privacy spec asserts no file/derived-data network requests during conversion.
8. **Edge case checked in this audit (static, no browser).** Fixture magic bytes `CR 02 00` at offset 8 → `identify()` returns `cr2` (executed node check, passed), and 3522 × 2348 < 4096 px/side with 8.27 MP < 12.5 MP, so the fixture clears both validation gates — consistent with the green Playwright conversion test. The negative path (e.g. a renamed `.png` → invalid message; an over-12.5-MP RAW → dimensions message) follows the shared `imageMessages` strings but was not live-clicked in this session.

## Gap analysis

P0 (missing or broken vs the competitor flow):
- P0-1 No output-tuning options. CloudConvert advertises resolution/quality/file-size controls; we expose none (by design for lossless PNG, but users wanting a smaller PNG have no in-flow path — they must discover Compress/Resize via marketing copy). If scope stays option-free, keep it; otherwise this is the largest functional gap.
- P0-2 Narrow CR2 target set (JPG, PNG) vs competitor's 13 directions (AVIF, BMP, EPS, GIF, ICO, ODD, PDF, PS, PSD, TIFF, WEBP…). Only add directions after fixture-level engine verification each (per `tool-sources.md`); do not list unverified targets in-page.

P1 (usability):
- P1-1 No pre-convert pixel readout. Users learn output dimensions only after downloading. Show sniffed dimensions ("3522 × 2348 · 8.3 MP") in the selection summary before conversion, reusing the existing `ping()` pass.
- P1-2 Result is a dead end for follow-up work. Add "Next steps" links (Edit photo, Compress image, Images to PDF — all already mentioned in marketing copy) as one-click actions under the download row instead of copy-only pointers.
- P1-3 No byte-size expectation. PNG output routinely exceeds the CR2 source; the FAQ explains why, but the result row could restate "lossless — larger than source is normal" inline to pre-empt surprise.

P2 (polish):
- P2-1 Fixed download filename pattern (`canon-eos-20d.png` in tests) is fine; no rename affordance — low priority.
- P2-2 Unsupported CR2 variants (e.g. non-Bayer/odd layouts) surface only as the generic invalid/encode message; a RAW-specific hint ("only full-size Bayer-mosaic CR2 verified") in the error path would reduce confusion, but error strings are test-pinned — docs-only change if pursued.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Pre-convert dimension readout (P1-1).**
   - Where: shared browser image workflow selection summary, conversion-mode branch (both routes).
   - What: after the existing `ping()` validation, render "`<name>` · `<w>` × `<h>` px · `<mp>` MP" under the file row. Reuse `validateFrames`/`checkDimensions` values already computed; on ping failure show nothing extra (validation error is authoritative).
   - States: while sniffing, show "Reading image…"; encrypted/unsupported → no readout, error message only.
   - Edge cases: multi-MP rounding to one decimal; files replaced before sniff resolves must not write stale readouts (guard with the existing generation counter pattern).
   - A11y: announce through the existing `data-status` live region only.

2. **Result "Next steps" links (P1-2).**
   - Where: `showResults` for single-file conversions, both routes.
   - What: under the Download row render "Next steps:" followed by links "Edit photo", "Compress image", "Images to PDF" (app route → `/app/…`, public route → `/image-tools/…` / `/pdf-tools/images-to-pdf/`). Original wording: "Tweak exposure, shrink the file, or build a PDF from the converted image."
   - Edge cases: plain navigation (no blob handoff — note in code comments); keep Share button behaviour unchanged.

3. **Inline size-expectation note (P1-3).**
   - Where: result caption next to the PNG size.
   - What: append "Lossless PNG is often larger than the source CR2 — this is expected." Only for `to === 'png'` conversions. No layout change beyond the caption string.

4. **Scope guard (P0-2, docs-only).**
   - Do NOT add CR2→AVIF/WebP/GIF/TIFF/etc. in this pass. Each needs fixture verification + engine work. Keep the in-page "sibling formats" pointer limited to the verified CR2→JPG link.

5. **Responsive / keyboard / a11y (verify, already mostly present).**
   - Verify: Choose CR2 reachable and ≥ 44 px targets at 360 px width; drag-and-drop is enhancement-only (button is the accessible path); status/error regions keep `role="status"`/`role="alert"`.
   - Touch: preview image `object-fit: contain`, max-height 420 px — confirm no horizontal scroll at 320–360 px widths.

6. **Edge cases to cover in tests.**
   - Valid Canon CR2 → PNG downloads 3522 × 2348, `png` format (already covered — keep).
   - Renamed non-RAW (e.g. `.png` bytes named `.cr2`) → exact invalid-file message, no download row.
   - Over-limit RAW dimensions → exact dimensions message.
   - Replace file post-result → stale download clears.
   - Share flow uploads only after explicit Share click (privacy assertion pattern).

## Acceptance checklist

- [ ] Choosing `canon-eos-20d.cr2` and clicking "Convert CR2 to PNG" downloads a `.png` that reads as 3522 × 2348 PNG with genuine tonal variance (existing Playwright test — must stay green).
- [ ] "Choose CR2" accepts `.cr2` only (single file, 16 MB cap); a non-CR2 file shows exactly "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
- [ ] Files exceeding 4,096 px per side or 12.5 MP show exactly "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
- [ ] No settings fields render for this pair; the RAW behavior note about Bayer demosaic and preview differences is visible pre-convert.
- [ ] Result row shows "Download image" (`.png`) with human-readable size; success status reads exactly "Your image is ready to download."
- [ ] No file bytes leave the device during conversion (no file-traffic requests; cf. existing privacy spec assertion).
- [ ] Metadata (GPS, camera details, ICC) is stripped from the output.
- [ ] Pre-convert dimension readout + Next-steps links render per spec items 1–2 when implemented.

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.list` → `connected: false`), so landing/upload/configure/processing/result screens could not be captured. Directory `.scratch/workflow-audits/cr2-to-png/` created; empty. Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** No file was uploaded to CloudConvert and no Convert/Download action was executed; filename, format, size prompts, ZIP behaviour, processing duration for the 7.1 MB RAW, and any login/paywall/quota gates are unknown. The resolution/quality/file-size options named in CloudConvert's intro line were never rendered in the fetched static copy, so their controls, defaults, and ranges are unverified.
- Blockers: (1) in-app browser unavailable — full click-through (upload, Convert, Download) blocked on both sites; (2) CloudConvert converter is a JS app unreachable to the fetch reader — post-upload controls, processing UI, quotas, and paywalls unverified; never logged in, never paid, no credentials involved. Note the 7.1 MiB fixture also exceeds the agent-browser uploader's 5 MiB per-transfer cap, so even with a browser attached the fixture upload would need chunking or a smaller sample plus this static evidence.
- Our-app evidence instead: dev-server page copy (both routes returned content), source files read (`image-tool.ts` incl. `conversionDefinition`/`imageMessages`, `image-codecs.ts` demosaic path, `conversion-marketing.ts` CR2/PNG profiles, `formats.ts` limits), Playwright spec (`tests/image-tools.spec.ts` CR2→JPG/PNG test asserting 3522 × 2348 output), and an executed node check confirming the fixture's `CR 02 00` magic bytes route to `cr2` in `identify()` and its dimensions sit inside all ceilings.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Select your file to convert") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
