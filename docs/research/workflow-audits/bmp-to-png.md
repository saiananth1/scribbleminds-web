# Workflow audit — bmp-to-png (Convert BMP to PNG, image)

- Slug: `bmp-to-png`
- Category: image (conversion pair, BMP → PNG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/bmp-to-png/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/bmp-to-png/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/bmp-to-png` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.bmp` (48×24, 24-bit RGB, 3,510 bytes, still — `BM` magic, `file` reports "48 x 24 x 24"; despite the name the assigned fixture is opaque)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/bmp-to-png`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links.
   - H1: "BMP to PNG Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `BMP` input card, a middle `to` operation indicator, `PNG` output card.
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button.
   - Format explainer cards: `BMP – Windows Bitmap` and `PNG – Portable Network Graphic`, each with a short description (BMP: device-independent bitmap with header + color table, color/gray support; PNG: lossless two-stage compression, RGB-only, web use rather than print) plus `BMP Converter` / `PNG Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources for other pairs are UNVERIFIED for this converter and not asserted here.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only) |
| `API` | nav dropdown button | closed | Not clicked |
| `Pricing` | link | — | Not followed from converter |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `BMP` | format-picker button | BMP | Not clicked; static pre-upload |
| Operation `to` | indicator | — | Static separator in fetched copy |
| Output card `PNG` | format-picker button | PNG | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| `BMP Converter` / `PNG Converter` | links | — | Not followed during this audit |

Post-upload controls (per-file settings gear, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".bmp,image/bmp,image/x-bmp"`, single file (`multiple="false"`).
- `Choose BMP` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `BMP (.bmp) · 1 file · 16 MB per file`; drop hint "or drag files here".
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview`) + meta line (`data-generic-meta`).
- Panel title `Convert BMP to PNG` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets (see below).
- `Convert BMP to PNG` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download link/button labeled `Download image` (generic conversion copy; success `Your image is ready to download.`), plus Share-privately expiring-link flow common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no background-color picker, no resize/dimension inputs, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts`, single output Blob (`image/png`) with filename `<source-basename>.png` (extension stripped case-insensitively, path separators sanitized, fallback `image.png`; duplicate `-2` suffixing). For the fixture the expected name is `red-and-transparent.png`. Encoding is ImageMagick WASM `Bmp → Png` (`prepareOutput` has no PNG-specific quality/compression branch; PNG writes lossless), `verifyOutput` requires `identify(bytes) === 'png'`. Metadata (GPS, camera data, ICC) is stripped (`strip()`), pixels forced to 8-bit sRGB (`depth = 8`, ICC → sRGB profile or `colorSpace = sRGB`). Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises resolution/quality/file-size controls. Free-tier numbers are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `formats.ts` / `image-codecs.ts` / `image-worker.ts` / `image-tool.ts`)
- Accept: `.bmp` / `image/bmp` / `image/x-bmp` only, 1 file, 16 MB per file (`maxFileBytes = 16 MiB`), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`).
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Triggered when `identify()` does not return `bmp` (needs `BM` magic + length > 54; PNG/JPG/GIF/WebP signatures are checked first, so a mislabeled file fails the `from` match) or when Magick read fails for a non-decodable bitmap.
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." Triggered by `checkDimensions` / `validateFrames` (>4,096 px side, >12.5 MP) or Magick resource-limit errors classified as dimensions.
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." Triggered when read succeeds but PNG write/verify fails.
- `worker` / `timeout`: processor could not start / 35 s timeout (standard shell messages).
- BMP-specific notes shown as limits (not errors): "Reads uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps. Alpha in 32-bit BMPs is preserved." + "PNG keeps transparency and uses lossless compression." + "Images can have up to 4,096 pixels on either side and 12.5 megapixels." + "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed."
- Edge case relevant to this pair — transparency naming (ONE pair edge case tested, static + PIL, no live browser run): `red-and-transparent.bmp` is 48×24 RGB (PIL mode `RGB`, `file` 24-bit, 3,510 bytes), left half red / right half white, alpha channel uniformly 255. It passes `identify` (`BM`, >54 bytes) and `checkDimensions` (48×24 ≪ limits) by code path; expected output is a 48×24 opaque PNG with identical pixels (PIL BMP→PNG simulation yields 48×24, 125 bytes in the analogue; ours will be a Magick lossless PNG of the same dimensions, opaque). The repo Playwright matrix marks this fixture `alpha: false` for BMP, consistent with the finding. A true 32-bit BMP with alpha would take the same path with alpha preserved per the limits note, but no such fixture exists in the repo. Live conversion was NOT executed (no browser), so pixel output is asserted from code + Playwright expectation, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display, oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert BMP to PNG`, "Enable JavaScript…" note, dropzone (`Choose BMP`, `BMP (.bmp) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.bmp`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert BMP to PNG` enables.
3. Convert: click submit → local decode in WASM worker (`identify` → `readImages` → `convert(images, 'png')`) → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file BMP→PNG path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed at source dimensions, lossless PNG. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, hidden input `multiple=false`); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. Transparency expectation gap: fixture name says "transparent" but the BMP is 24-bit opaque; users with 24-bit BMPs get opaque PNGs with no workspace reminder (flattening only matters for JPG, but the FAQ promise "transparency stays intact" only holds for 32-bit sources — the workspace itself states the 24/32-bit rule, yet the staged view shows no bit-depth readout).
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 3.4 KB → ~X KB") to set PNG-size expectations (FAQ admits PNG can be larger than BMP); currently success copy only.
  2. Invalid-type drag (e.g. `.jpg` renamed `.bmp`) relies on picker `accept` + post-decode `invalid` error; no pre-decode extension/MIME hint restatement near the error.
  3. No sibling-format shortcut in the result (BMP→JPG/WebP/AVIF exist as separate tools; result offers Share only, no "Also convert to JPG" link).

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .bmp/image/bmp/image/x-bmp`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; `BM` magic + length > 54 → `bmp`; `checkDimensions` → Magick `Bmp` read (single frame) → `autoOrient` → ICC→sRGB / `colorSpace = sRGB` → `strip()` → `depth = 8` → `Png` write → `identify === 'png'` verify → filename `<base>.png` (fallback `image.png`).
2. Preserve exact strings: action `Convert BMP to PNG`, success `Your image is ready to download.`, download `Download image`, and the four processor messages in `image-tool.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a quality/size control is added for PNG, default to lossless source dimensions and label it clearly; do not add batch support in this pair without a new spec. Do not add background-choice UI (PNG keeps alpha; nothing to choose).
4. States to keep/build: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: 24-bit BMP → opaque PNG same dimensions; 32-bit BMP with alpha → alpha preserved same dimensions; `.jpg`/random bytes renamed `.bmp` → invalid error, no partial output; 0-byte file → invalid; oversize dims/bytes → dimensions error before decode; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.bmp` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert BMP to PNG`; clicking produces one `.png` named `<base>.png` at identical width/height.
- [ ] Fixture `red-and-transparent.bmp` converts to a 48×24 opaque PNG; output MIME `image/png`; red/white regions match source (Playwright red-pixel assertion passes).
- [ ] 32-bit BMP with alpha (when fixture available) converts with alpha intact; 24-bit BMP converts opaque.
- [ ] Non-BMP bytes (e.g. JPG renamed `.bmp`) show only the invalid error; no download row appears.
- [ ] Oversize file (dims or bytes) shows only the dimensions error.
- [ ] `Download image` saves the single PNG; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.bmp` — verified 48×24 RGB, opaque (PIL mode `RGB`, alpha extrema (255,255), 3,510 bytes, `BM` magic; PIL BMP→PNG analogue 48×24).
  - `/tmp` fetches (audit-time only): ours public HTML (278,572 B, 200), ours app HTML (156,497 B, 200); CloudConvert `/bmp-to-png` markdown fetched 200; `/image-converter` markdown fetched 200.
  - Source reads: `src/tools/definitions/bmp-to-png/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts` (`conversionDefinition`, `imageMessages`, limits notes), `formats.ts` (BMP accepts, 16 MiB / 4,096 px / 12.5 MP), `image-codecs.ts` (`identify` BM branch, `readImages`, `convert`), `image-worker.ts` (from-match, error classification), `src/components/BrowserWorkflow.astro` (controls); `tests/image-tools.spec.ts` BMP matrix entry (`bmp: ['BMP','red-and-transparent.bmp',false]`, 48×24 expectation).
  - `.scratch/workflow-audits/bmp-to-png/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency conversion: partially verified (fixture inspected + code path traced + Playwright expectation cited; pixels not rendered without a browser). True 32-bit transparent BMP has no repo fixture.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
