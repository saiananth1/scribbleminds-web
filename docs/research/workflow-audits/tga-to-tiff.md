# Workflow audit — tga-to-tiff (Convert TGA to TIFF)

- Slug: `tga-to-tiff`
- Category: image (conversion pair, TGA → TIFF)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/tga-to-tiff/` (verified 200 on 2026-12-10 via curl, 278,449 B)
- Scribbleminds app route: `http://127.0.0.1:4321/app/tga-to-tiff/` (verified 200 on 2026-12-10 via curl, 156,525 B)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/tga-to-tiff` (verified 200, no redirect, 50,649 B raw HTML; generic fallback `https://cloudconvert.com/image-converter` also fetched 200)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.tga` (48×24, 32-bit uncompressed true-color type 2 + `TRUEVISION-XFILE.` footer, 4,652 bytes; top half opaque red alpha 255 ×576 px, bottom half fully transparent alpha 0 ×576 px)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown) + raw-HTML fetch on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/tga-to-tiff`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "TGA to TIFF Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WEBP and HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `TGA` input card ("Input format: TGA. Click to change."), a middle `to` operation button (`aria-label="Operation: convert"`), `TIFF` output card ("Output format: TIFF. Click to change.").
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, hidden `<input type="file" multiple>`. Cloud-upload icon button with `aria-label="Select file"`.
   - Format explainer cards: `TGA – Truevision Graphics Adapter` (paraphrased: TARGA raster format by Truevision; uncompressed and compressed images, 8–32 bits per pixel; used in game development, graphics, and image processing for alpha-channel and lossless-compression support) plus `TGA Converter` link; `TIFF – Tagged Image File Format` (paraphrased: container for graphic files supporting vector and bitmap images, lossy and lossless compression, layers; originally Aldus, later Adobe; header carries image info, suits high-color images) plus `TIFF Converter` link.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, and the format cards expose a change-format popover, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. The TGA explainer mentions compressed variants exist, but no per-converter limits, error copy, or free-tier numbers were observed on this page. Third-party roundups describe CloudConvert generally as ~25 free conversions/day with paid tiers — recorded here as UNVERIFIED context only, not as observed converter behaviour.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `TGA` | format-picker button (`aria-label="Input format: TGA. Click to change."`) | TGA | Not clicked; static pre-upload |
| Operation `to` | button (`aria-label="Operation: convert"`) | enabled in markup | No action; static pre-upload |
| Output card `TIFF` | format-picker button (`aria-label="Output format: TIFF. Click to change."`) | TIFF | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| `Select file source` chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file]` | file input (`multiple`) | — | NOT used |
| `TGA Converter` / `TIFF Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings gear, quality/resize/compression options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/tools/image/image-tool.ts` + `conversion-marketing.ts` + `formats.ts`)

- Hidden file input: `accept=".tga,.tpic,image/x-tga"`, single file.
- `Choose TGA` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `TGA (.tga, .tpic) · 1 file · 16 MB per file`; drop hint "Choose TGA or drag files here".
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage + meta line; panel title `Convert TGA to TIFF` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets (uncompressed 24/32-bit TGA only; Zip-compressed single-page TIFF output; alpha preserved; 4,096 px/side, 12.5 MP).
- `Convert TGA to TIFF` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`role="alert"`).
- Results ("Your result" heading, per-output Download control; copy `download: 'Download image'`, success `Your image is ready to download.`), plus Share-privately expiring-link flow; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no compression-choice control, no resize/dimension inputs, no batch toggle — fixed pipeline (Zip TIFF, source dimensions).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts` + `image-codecs.ts`, success returns one Blob (`image/tiff`) with filename `<source-basename>.tiff` (original extension stripped; fallback `image.tiff`). TIFF output is a single page with Zip (Deflate) compression (`CompressionMethod.Zip`), 8-bit sRGB, alpha preserved where present; image is stripped of metadata and any ICC profile is mapped toward sRGB. Download control label per tool copy is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers from secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `formats.ts` / `image-codecs.ts` / `image-tool.ts`)
- Accept: `.tga` / `.tpic` / `image/x-tga` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP total.
- TGA pre-identification (`identifyTga`): files < 30 bytes rejected; footer `TRUEVISION-XFILE.` match OR strict header check (no color map, image type 2 = uncompressed true-color, 24/32-bit, non-zero dims ≤ 4,096, exact byte-size match with optional 26-byte footer). RLE-compressed (type 10), color-mapped, or 16-bit TGA variants fail identification → `invalid` error path.
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (also enforced post-decode via `checkDimensions`).
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." (output re-identified as TIFF; mismatch throws).
- Edge case for this pair — TGA alpha + footer (fixture `red-and-transparent.tga`, verified 48×24, 32-bit, type 2, footer `TRUEVISION-XFILE.` present, 4,652 bytes = 18 header + 48·24·4 pixels + 26 footer; alpha bytes split 576×255 / 576×0): passes `identifyTga` via BOTH paths (footer match and exact size match). Expected output is a 48×24 single-page Zip TIFF with the transparent half preserved as alpha (TIFF `supportsAlpha: true`; no white flattening — that applies to JPG output only). Live conversion was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display (e.g. RLE TGA rejection copy), oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert TGA to TIFF`, dropzone (`Choose TGA`, `TGA (.tga, .tpic) · 1 file · 16 MB per file`), behaviour bullets (browser-local, exact dimensions, 8-bit alpha, Zip TIFF), how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.tga`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert TGA to TIFF` enables.
3. Convert: click submit → local TGA decode (uncompressed 24/32-bit) → 8-bit sRGB → single-page Zip TIFF encode → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + Download (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file uncompressed-TGA→TIFF path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable compression / resolution / quality options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed (Zip TIFF, source dimensions). Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only; competitor file input is `multiple` and its pattern supports file queues (queue detail unverified, but single-file is a certain limitation on ours).
  3. Narrow TGA support vs competitor implication — competitor's TGA explainer covers compressed variants; ours rejects RLE/color-mapped/16-bit TGA with only the generic `invalid` message. Users with game-pipeline RLE files get no "re-save as uncompressed true-color" hint in-workflow (that guidance exists only in the FAQ answer).
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 4.6 KB → ~X KB") to set Zip-TIFF size expectations; currently success copy only.
  2. The RLE-rejection error could name the cause ("RLE-compressed or color-mapped TGA is unsupported") instead of the generic invalid message; minor guidance gap.
  3. Invalid-type drag (e.g. `.png` renamed `.tga`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .tga,.tpic,image/x-tga`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; TGA identify (footer OR header+exact-size) → ImageMagick TGA decode (frame 1) → auto-orient → ICC→sRGB/strip → depth 8 → Zip-compressed single-page TIFF → re-identify output as TIFF → filename `<base>.tiff` (fallback `image.tiff`).
2. Preserve exact strings: action `Convert TGA to TIFF`, success `Your image is ready to download.`, download `Download image`, input note `Reads uncompressed 24-bit and 32-bit Targa images. Alpha in 32-bit files is preserved.`, output note `TIFF keeps transparency in a single losslessly compressed page.`, and the processor messages in `image-tool.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a specific RLE-rejection message is added, word it "This TGA uses run-length encoding or a color map. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again."; if a compression choice is added, keep Zip as the default. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: 32-bit TGA with alpha + footer → alpha preserved in TIFF at identical dimensions, no white flattening; 24-bit opaque TGA → opaque TIFF; RLE/color-mapped/16-bit TGA → invalid error, no partial output; random bytes renamed `.tga` → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before decode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.tga` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert TGA to TIFF`; clicking produces one `.tiff` named `<base>.tiff` at identical width/height.
- [ ] Fixture `red-and-transparent.tga` converts to a 48×24 single-page Zip TIFF; transparent pixels remain transparent (alpha preserved, no white composite); output MIME `image/tiff`.
- [ ] RLE-compressed TGA shows only the invalid error; no download row appears.
- [ ] Non-TGA bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] Download saves the single TIFF; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.tga` — verified 48×24, 32-bit, image type 2 (uncompressed true-color), descriptor `0x20`, footer `TRUEVISION-XFILE.` present, 4,652 bytes (18 + 4,608 + 26 exact match); alpha bytes 576×`0xFF` / 576×`0x00` (byte scan + struct parse).
  - `.scratch/workflow-audits/tga-to-tiff/` — contains `ours-public-html.html` (278,449 B, 200), `ours-app-html.html` (156,525 B, 200), `competitor-landing-html.html` (50,649 B, 200); no screenshots (none could be captured).
  - Source reads: `src/tools/definitions/tga-to-tiff/definition.ts`, `processor.ts` (both delegate to shared `conversionDefinition('tga','tiff')` / `imageProcessor({from:'tga',to:'tiff'})`); `src/tools/image/image-tool.ts`, `image-codecs.ts` (`identifyTga`, Zip TIFF encode), `formats.ts`, `conversion-marketing.ts` (tga input profile + tiff output profile); `src/components/BrowserWorkflow.astro` (controls).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable to this subagent session, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live alpha/footer conversion: partially verified (fixture inspected + both `identifyTga` paths traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
