# Workflow audit — tga-to-gif (Convert TGA to GIF)

- Slug: `tga-to-gif`
- Category: image (conversion pair, TGA → GIF)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/tga-to-gif/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/tga-to-gif/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/tga-to-gif` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched, 200)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.tga` (48×24, 32-bit uncompressed true-color + footer, 4,652 bytes)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + text) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/tga-to-gif`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links.
   - H1: "TGA to GIF Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `TGA` input card, a middle `to` indicator, `GIF` output card.
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button.
   - Format explainer cards: `TGA – Truevision Graphics Adapter` (paraphrased: TARGA raster format by Truevision; uncompressed and compressed images, 8–32 bits per pixel; used in game development, graphics, and image processing for alpha-channel and lossless-compression support) plus `TGA Converter` link; `GIF – Graphics Interchange Format` (paraphrased: supports animated images, 256 colors, lossless compression, can contain text, small animation sizes, common in web publishing via LZW compression of low-color images) plus `GIF Converter` link.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. The catalog page (`/image-converter`) lists TGA among supported inputs with dedicated per-pair converters.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `TGA` | format-picker button | TGA | Not clicked; static pre-upload |
| `to` | format separator / swap | — | No action observed |
| Output card `GIF` | format-picker button | GIF | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| `TGA Converter` / `GIF Converter` | links | — | Not followed during this audit |

Post-upload controls (per-file settings, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/tools/image/image-tool.ts` + `conversion-marketing.ts` + `formats.ts`)

- Hidden file input: `accept=".tga,.tpic,image/x-tga"`, single file (`maxFiles: 1`).
- `Choose TGA` button (`data-choose`, `disabled` until JS ready).
- Hint text: `TGA (.tga, .tpic) · 1 file · 16 MB per file`; drop hint "Choose TGA or drag files here".
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage + meta line (`data-generic-preview` / `data-converter-preview`, `data-generic-meta`).
- Panel title `Convert TGA to GIF`, processing note "This tool processes files on your device.", limitation bullets: TGA input note ("Reads uncompressed 24-bit and 32-bit Targa images. Alpha in 32-bit files is preserved."), GIF output note ("GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels."), plus `limitsNote` ("Images can have up to 4,096 pixels on either side and 12.5 megapixels.") and `colorNote` (8-bit sRGB, metadata removed). Since TGA is not an animated input, no frame/animation bullets apply.
- `Convert TGA to GIF` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading): per-output download control labeled `Download image` (generic conversion download string), success text `Your image is ready to download.`, plus Share-privately expiring-link flow common to the app shell; app route also shows sign-in prompt for sharing.
- Marketing sections below the workspace: how-it-works (legacy Targa → modern formats; uncompressed 24/32-bit decode), transparency/color fidelity (1-bit GIF transparency, 256-color banding, RLE unsupported), encoding/file-size (palette quantization; animation timing kept only for animated WebP inputs), privacy/metadata removal, sibling formats (TGA to JPG/PNG, Crop, Images to PDF), cross-platform + optional private sharing, numbered how-to (choose/drag → review notes → Convert → download/Share), and FAQs (semi-transparency, RLE/color-mapped support, banding, limits, privacy, free on all platforms).
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no palette-size/dithering inputs, no resize/dimension inputs, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `imageProcessor` in `process-image.ts`, success returns one Blob (`image/gif` via ImageMagick WASM `MagickFormat.Gif`) with filename `<source-basename>.gif` (extension stripped case-insensitively, path/unsafe chars replaced, fallback `image`; no edit suffix for conversions). Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor

- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size.

### Ours (verified in `formats.ts` / `image-tool.ts` / `image-codecs.ts` / `conversion-marketing.ts`)

- Accept: `.tga` / `.tpic` / `image/x-tga` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`).
- `invalid` (generic image message): "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Triggered when `identify()` does not return `tga`: files under 30 bytes; unknown footer plus any of color-map present (`bytes[1] !== 0`), image type other than 2 (uncompressed true-color — so RLE type 10/11, color-mapped type 1/9, and others rejected), bit depth other than 24/32, zero or >4096 dimensions, or byte-length mismatch against `18 + idLength + w*h*(bits/8)` (±26-byte footer allowance). Footer `TRUEVISION-XFILE.` alone also identifies as TGA.
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (via `checkDimensions` in the WASM codec path; width/height > 4096 or area > 12.5 MP).
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." (GIF encode failure in worker).
- `timeout` (35 s worker cap) / `worker` (WASM start failure): standard messages, not TGA-specific.
- Edge case for this pair — TGA alpha + footer (fixture `tests/fixtures/image-tools/red-and-transparent.tga`, verified by byte inspection: 4,652 bytes; id-length 0; no color map; image type 2 = uncompressed true-color; 48×24; 32 bits/pixel; descriptor byte 32 = top-left origin + 8 alpha bits; trailing `TRUEVISION-XFILE.` footer + null): passes `identifyTga` via BOTH paths (footer match, and exact size match 18 + 0 + 48·24·4 = 4626 + 26 footer = 4652). Expected output is a 48×24 still GIF with the 32-bit alpha collapsed to 1-bit transparency (fully transparent vs fully opaque) and colors quantized to ≤256 entries. Live conversion was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display (e.g. RLE type-10 TGA → invalid error), oversize display, drag-and-drop vs picker equivalence; noted from strings/code, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert TGA to GIF`, dropzone (`Choose TGA`, `TGA (.tga, .tpic) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.tga`/`.tpic`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert TGA to GIF` enables.
3. Convert: click submit → WASM TGA decode (uncompressed 24/32-bit) → GIF palette quantization with 1-bit transparency at source dimensions → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file uncompressed-TGA→GIF path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is a fixed pipeline at source dimensions with fixed GIF quantization. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`); the CloudConvert pattern supports file queues (detail unverified, but single-file is a certain limitation on ours).
  3. RLE-compressed and color-mapped TGAs are rejected with the generic `invalid` message — the marketing FAQ explains the restriction, but the in-workflow error does not name RLE/color-map as the likely cause, so a user with a game-exported RLE TGA gets no actionable next step at the point of failure.
- P2 (polish):
  1. Result shows no before/after bytes + dimensions (e.g. "48×24 · 4.6 KB → ~X KB"); GIF outputs can be larger than expected for gradients, and success copy alone sets no size expectation.
  2. The 1-bit-transparency consequence (soft alpha edges snap to hard edges) is stated in bullets/FAQ but the workspace shows no reminder next to Convert; a one-line in-workflow note would pre-empt surprise on alpha fixtures like this one.
  3. Download control uses the generic `Download image` label rather than a format-specific `Download GIF`, unlike some sibling conversion pairs.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .tga,.tpic/image/x-tga`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; identify via footer `TRUEVISION-XFILE.` or header check (no color map, type 2, 24/32-bit, exact byte-size match); WASM decode → GIF (`MagickFormat.Gif`) at source dimensions with ≤256-color palette + 1-bit transparency → filename `<base>.gif` (fallback `image.gif`).
2. Preserve exact strings: action `Convert TGA to GIF`, success `Your image is ready to download.`, download `Download image`, and the shared `imageMessages` texts in `image-tool.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if an RLE hint is added, append it only to the TGA-invalid path ("If this is a run-length encoded or color-mapped TGA, re-save it as uncompressed 24/32-bit true-color and retry.") without changing the shared message key; if a palette/dither control is added, keep full-palette (256) as the default. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: 32-bit TGA with alpha → 1-bit transparency GIF at same dimensions (fixture: transparent pixels fully clear, red pixels fully opaque); 24-bit TGA → opaque GIF; RLE type-10 / color-mapped / 16-bit TGA → invalid error, no partial output; random bytes renamed `.tga` → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before decode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.tga`/`.tpic` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert TGA to GIF`; clicking produces one `.gif` named `<base>.gif` at identical width/height.
- [ ] Fixture `tests/fixtures/image-tools/red-and-transparent.tga` converts to a 48×24 GIF; transparent pixels render fully transparent, red pixels fully opaque; output MIME `image/gif`, palette ≤ 256 colors.
- [ ] RLE-compressed (type 10) TGA shows only the invalid error; no download row appears.
- [ ] Non-TGA bytes renamed `.tga` show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image` saves the single GIF; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.tga` — verified 48×24, 32-bit, image type 2 (uncompressed true-color), descriptor 32 (top-left, 8 alpha bits), `TRUEVISION-XFILE.` footer, 4,652 bytes = 18 + 48·24·4 + 26 (byte inspection via Python).
  - Route checks (audit-time): ours public HTML 200, ours app HTML 200; CloudConvert `/tga-to-gif` 200 (no redirect), `/image-converter` fetched listing TGA among inputs.
  - Source reads: `src/tools/definitions/tga-to-gif/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts` (notes/messages/`conversionDefinition`), `formats.ts` (accepts/limits), `image-codecs.ts` (`identifyTga` + GIF codec), `conversion-marketing.ts` (TGA decode summary, GIF encoding detail, FAQs); `src/components/BrowserWorkflow.astro` pattern via served HTML copy.
  - `.scratch/workflow-audits/tga-to-gif/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable in this subagent session, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live alpha/footer conversion: partially verified (fixture byte-inspected + both `identifyTga` paths traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
