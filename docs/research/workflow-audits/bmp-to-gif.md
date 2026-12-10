# Workflow audit — bmp-to-gif (Convert BMP to GIF)

- Slug: `bmp-to-gif`
- Category: image (conversion pair, BMP → GIF)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/bmp-to-gif/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/bmp-to-gif/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/bmp-to-gif` (verified 200, no redirect; JSON props confirm `"inputFormat":"bmp","outputFormat":"gif"`, `"operation":"convert"`)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.bmp` (48×24, 24-bit RGB uncompressed, 3,510 bytes — verified via PIL + BMP header: signature `BM`, bpp 24, compression 0; mode RGB, no alpha despite filename)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + raw HTML) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/bmp-to-gif`):
   - Header: logo link, `Tools`, `API` nav dropdown buttons, `Pricing` link, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "BMP to GIF Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `BMP` input card (`aria-label="Input format: BMP. Click to change."`), a middle `to` operation/swap button (`aria-label="Operation: convert"`, observed `disabled` in pre-upload HTML), `GIF` output card (`aria-label="Output format: GIF. Click to change."`).
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, hidden `<input type="file" multiple>`. Cloud-upload icon button with `aria-label="Select file"`.
   - Format explainer cards: `BMP – Windows Bitmap` (device-independent bitmap, header holds bitmap info, color/gray models, color table) and `GIF – Graphics Interchange Format` (animated images, 256 colors, lossless technique, small animations, LZW compression, web publishing), each with `BMP Converter` / `GIF Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, and the format cards expose a change-format popover, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources for other audits (~25 free conversions/day, ~1 GB free cap) are UNVERIFIED for this converter and not asserted here.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `BMP` | format-picker button (`aria-label="Input format: BMP. Click to change."`) | BMP | Not clicked; static pre-upload |
| Operation swap `to` | button (`aria-label="Operation: convert"`) | disabled in pre-upload HTML | No action; disabled state observed in markup |
| Output card `GIF` | format-picker button (`aria-label="Output format: GIF. Click to change."`) | GIF | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| `Select file source` chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file][multiple]` | file input | — | NOT used |
| `BMP Converter` / `GIF Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings gear, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/tools/image/image-tool.ts` + `formats.ts` + `conversion-marketing.ts` + `BrowserWorkflow.astro`)

- Hidden file input: `accept=".bmp,image/bmp,image/x-bmp"`, single file.
- `Choose BMP` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `BMP (.bmp) · 1 file · 16 MB per file`; drop hint "Choose or drag BMP files here" pattern (per shared workflow; how-to step: "Choose or drag your BMP (.bmp) file into the workspace above (up to 16 MB, 4,096 px per side and 12.5 MP)").
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview` / converter preview) + meta line (`data-generic-meta`).
- Panel title `Convert BMP to GIF` (`data-run` submit, `disabled` until a valid file is staged).
- Processing note: "This tool processes files on your device."
- Limitation bullets (served HTML, exact):
  1. "Reads uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps. Alpha in 32-bit BMPs is preserved."
  2. "GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels."
  3. "Images can have up to 4,096 pixels on either side and 12.5 megapixels."
  4. "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed."
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download link/button labeled `Download image` (shared `conversionDefinition` copy: `download: 'Download image'`), success text `Your image is ready to download.`; plus Share-privately expiring-link flow common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no palette/dither/color-count control, no resize/dimension inputs, no background-color picker, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts` + `image-codecs.ts`, success returns one Blob (`image/gif`) with filename `<source-basename>.gif` (extension stripped via `/\.[^.]+$/`, path separators/control chars sanitized, fallback `image.gif`; duplicate names get `-2`, `-3` suffixes; no `-gif` edit suffix since this is a conversion not an edit). Output is verified by re-identifying encoded bytes (`identify(bytes) === 'gif'`, else `encode` error). GIF encode path uses ImageMagick WASM `MagickFormat.Gif` with no explicit quality/palette setting in `prepareOutput` (only JPG/AVIF/WebP/TIFF get settings), so palette quantization is the codec default (up to 256 colors, 1-bit transparency). Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers from secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `formats.ts` / `image-tool.ts` / `image-codecs.ts` / `process-image.ts`)
- Accept: `.bmp` / `image/bmp` / `image/x-bmp` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`).
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (bad `BM` signature, short file, Magick read failure, 16-bit/grayscale/CMYK-style rejection path, non-BMP bytes).
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (width/height/per-side or area ceiling via `checkDimensions`, ping+read double validation).
- `sequence`: "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported." (not reachable for BMP input; BMP is still-only).
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." (Magick write failure or `identify(bytes) !== 'gif'`).
- `timeout`: 35 s worker timeout ("Processing took too long on this device…"); `worker`: processor failed to start.
- Edge case for this pair — palette + transparency (fixture `red-and-transparent.bmp`, 48×24 RGB 24-bit, 3,510 bytes, verified PIL mode RGB, bpp 24, compression 0, no alpha): passes `identify` (`BM` + length > 54) and dimension checks by code path; expected output is a 48×24 opaque GIF (`<base>.gif`) with the red/transparent-checker pixels quantized into the ≤256-color palette — no alpha to snap since the fixture is 24-bit. The complementary 32-bit-alpha BMP case (semi-transparent edges → 1-bit snap, per marketing copy) is documented in copy/FAQ but no 32-bit BMP fixture exists in the repo; live conversion of either case was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display, oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert BMP to GIF`, "Enable JavaScript…" note, dropzone (`Choose BMP`, `BMP (.bmp) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.bmp`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert BMP to GIF` enables.
3. Convert: click submit → local Magick WASM decode (BMP) → sRGB normalize + strip metadata → GIF encode → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file still-BMP→GIF path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable resolution / quality / file-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed (source dimensions, codec-default GIF palette). Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, 16 MB total); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. Palette/quality tradeoff is invisible in-workflow — GIF's 256-color quantization and banding risk (photos/gradients) is stated in bullets/FAQ but the workspace itself shows no pre-convert reminder next to Convert; a 24-bit photo-like BMP may surprise users with banding.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 3.5 KB → ~X KB GIF") to set palette-size expectations; currently success copy only.
  2. No 32-bit-alpha BMP fixture in repo — the 1-bit transparency snap path (semi-transparent → hard-edged) cannot be regression-tested with the current fixture set; consider adding a small 32-bit BMP fixture.
  3. Invalid-type drag (e.g. `.jpg` renamed `.bmp`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .bmp/image/bmp/image/x-bmp`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; Magick WASM `Bmp` decode → sRGB normalize + `strip()` metadata → `Gif` encode → `identify(bytes) === 'gif'` check → filename `<base>.gif` (sanitized, fallback `image.gif`, `-2` dedupe).
2. Preserve exact strings: action `Convert BMP to GIF`, success `Your image is ready to download.`, download `Download image`, and the four limitation bullets + five how-to/FAQ wordings in served HTML. Preserve the shared processor messages (`invalid`, `dimensions`, `sequence`, `encode`, `timeout`, `worker`) from `image-tool.ts` — do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a palette/colors control is added, default to codec-adaptive ≤256 and label it "GIF colors (auto ≤256 today)" during transition; if a resize control is added, default to source dimensions. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: 24-bit opaque BMP (fixture) → opaque GIF same dimensions, palette-quantized; 32-bit BMP with alpha → 1-bit snap (semi-transparent becomes fully clear or fully solid, hard edges); non-BMP/random bytes → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before encode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.bmp` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert BMP to GIF`; clicking produces one `.gif` named `<base>.gif` at identical width/height.
- [ ] Fixture `red-and-transparent.bmp` converts to a 48×24 opaque GIF; output MIME `image/gif`, re-identifiable as GIF.
- [ ] 32-bit BMP with alpha (if fixture added) exports with 1-bit transparency snap and ≤256 colors; no semi-transparent pixels in output.
- [ ] Non-BMP bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image` saves the single GIF; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.bmp` — verified 48×24 RGB, 24-bit uncompressed, 3,510 bytes (PIL mode RGB + BMP header bpp 24, compression 0).
  - Fetches (audit-time only): ours public HTML (200, ~279 KB) + app HTML (200); CloudConvert `/bmp-to-gif` HTML+markdown fetched 200 with `"inputFormat":"bmp","outputFormat":"gif"` JSON props.
  - Source reads: `src/tools/definitions/bmp-to-gif/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts` (`conversionDefinition`), `formats.ts` (accepts/limits), `image-codecs.ts` (identify/read/encode/GIF path), `process-image.ts` (worker/filename); `src/tools/image/conversion-marketing.ts` (BMP/GIF profiles, limits 16 MB / 4,096 px / 12.5 MP); `src/components/BrowserWorkflow.astro` (controls).
  - `.scratch/workflow-audits/bmp-to-gif/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/configure/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency/palette edge case: partially verified (fixture inspected + code path traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
