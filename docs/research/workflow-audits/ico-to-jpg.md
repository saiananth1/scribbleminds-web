# Workflow audit — ico-to-jpg (Convert ICO to JPG)

- Slug: `ico-to-jpg`
- Category: image (conversion pair, ICO → JPG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/ico-to-jpg/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/ico-to-jpg/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/ico-to-jpg` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.ico` (single-image 32-bit icon container, 4,862 bytes; 1 entry: 48×24, 32 bpp — verified via struct parse, see Evidence)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/ico-to-jpg`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links.
   - H1: "ICO to JPG Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, and HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `ICO` input card, a middle `to` step, `JPG` output card.
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button.
   - Format explainer cards: `ICO – Icon` (icon container used by Windows operating systems, typically bitmap images, also used as website favicons, supports 24-bit color images) plus `ICO Converter` link; `JPG – Joint Photographic Experts Group` (lossy compression roughly 10:1–20:1, smaller files while keeping visual quality, widely used in web publishing) plus `JPG Converter` link.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. No limit numbers for this converter were verified; none are asserted here.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `ICO` | format-picker element | ICO | Not clicked; static pre-upload |
| `to` | conversion-direction step | — | Static pre-upload |
| Output card `JPG` | format-picker element | JPG | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| `ICO Converter` / `JPG Converter` | links | — | Not followed during this audit |

Post-upload controls (per-file settings, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".ico,image/x-icon,image/vnd.microsoft.icon"`, single file (`multiple="false"`).
- `Choose ICO` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `ICO (.ico) · 1 file · 16 MB per file`; drop hint "Choose ICO or drag files here".
- `Clear selection` (`data-clear`) and upload-again (`data-upload-again`) buttons.
- Post-upload workspace: preview stage + meta line; header reset-tool button (`data-app-reset`).
- Panel title `Convert ICO to JPG`, processing note "This tool processes files on your device.", limitation bullets (largest embedded icon image used; transparent pixels composited on white; JPG lossy; 4,096 px per side / 12.5 MP ceilings).
- `Convert ICO to JPG` submit (`data-run`, `disabled` until a valid file is staged).
- Status + error inline/summary elements.
- Results (`data-results`, success text `Your image is ready to download.`): per-output Download link labeled `Download image` (per `image-tool.ts` `download: 'Download image'`, `aria-label` includes filename), inline JPEG preview thumbnail, dimensions line, plus Share-privately expiring-link flow (recipient email + expiry) common to the app shell; app route also shows sign-in prompt for sharing.
- Below-workspace content: how-it-works steps, transparency/size/encoding/privacy/sharing sections, FAQ (transparency, icon size, size/sharpness, limits, privacy, platform support), related tools (ICO→PNG/WebP/AVIF, Crop, Images-to-PDF).
- No quality slider, no background-color picker, no size-variant picker, no resize/dimension inputs, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts` + `image-codecs.ts`, success returns one Blob (`image/jpeg`, verified by re-`identify` check) with filename `<source-basename>.jpg` (extension stripped case-insensitively; `/` `\` control-characters replaced, fallback `image`). Encoding is ImageMagick WASM: background white + `AlphaAction.Remove`, quality 92. Metadata (GPS, camera data, ICC profiles) is stripped via `strip()`; color mapped to 8-bit sRGB. Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor

- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. No numbers asserted for this converter.

### Ours (verified in `formats.ts` / `image-tool.ts` / `image-codecs.ts` / served HTML)

- Accept: `.ico` / `image/x-icon` / `image/vnd.microsoft.icon` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`); served HTML confirms `ICO (.ico) · 1 file · 16 MB per file`.
- Dimensions: 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`); `dimensions` error otherwise ("This image exceeds the dimension or frame limits…").
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (bad ICO signature — magic requires reserved `0`, type `1`, count `> 0` — or ImageMagick read failure; RLE/color-mapped ICO variants that the decoder rejects also land here).
- `dimensions`: oversize ICO (either embedded bitmap dims or canvas exceeding ceilings, incl. ImageMagick resource-limit failures mapped to `dimensions`).
- `encode`: "The requested image could not be encoded…" (output fails the `identify(bytes) === 'jpg'` verification); `timeout` after 35 s; `worker` if the WASM module fails to start.
- Pair edge case — multi-size / largest selection (this pair's assigned edge case; fixture is single-image so this is code-evidence only): fixture `red-and-transparent.ico` parses as reserved `0`, type `1`, count `1`, single entry 48×24 32 bpp with a 40-byte DIB (`28 00 00 00`) header — a plain single-image container, NOT a multi-size file. Tool copy (`image-tool.ts` input note, `conversion-marketing.ts` ICO profile) states the largest embedded entry is exported and smaller variants omitted; the worker reads with `frameCount: 1`. Which physical entry `frameCount: 1` resolves to inside a multi-entry container was NOT verified live (no browser, no multi-image fixture) — marked partially verified, code-stated only. TGA sibling note (same audit brief): uncompressed 24/32-bit TGA only, validated by `TRUEVISION-XFILE.` footer or exact header-size match; RLE/color-mapped/16-bit variants are rejected — relevant only as the shared engine's adjacent-format behaviour, not tested in this audit.
- Untested live (blocked): invalid-file message display, oversize display, drag-and-drop vs picker equivalence, actual largest-entry selection on a multi-size ICO; noted from strings/code, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert ICO to JPG`, dropzone (`Choose ICO`, `ICO (.ico) · 1 file · 16 MB per file`), limitation bullets, how-it-works + transparency/size/encoding/privacy/sharing sections + FAQ + related-tools below.
2. Stage: pick/drag one `.ico`; selection list shows file; `Clear selection` / upload-again available; preview + meta appear; `Convert ICO to JPG` enables.
3. Convert: click submit → WASM decode (largest embedded entry per copy) → 8-bit sRGB, white-flatten alpha → JPEG q92 encode → status/success announcement.
4. Result: `Your image is ready to download.` + `Download image` link (filename `<base>.jpg`) + optional private Share link with expiry; thumbnail preview + dimensions line. Reset via header reset or upload-again / `Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file ICO→JPG path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed at quality 92, source dimensions. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, input `multiple=false`); multi-icon favicon sets must be converted one file at a time.
  3. No size-variant visibility — multi-size ICOs silently export one entry; the workspace shows no "N sizes found, exporting largest (WxH)" confirmation next to Convert, so users cannot verify which entry was used without opening the result.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 4.9 KB → ~X KB") to set lossy/JPG-size expectations; currently success copy only.
  2. White-flattening is stated in bullets/FAQ but the workspace itself shows no swatch or "transparent → white" reminder next to Convert.
  3. Invalid-type drag (e.g. `.png` renamed `.ico`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .ico/image/x-icon/image/vnd.microsoft.icon`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; ICO signature check (reserved `0`, type `1`, count `> 0`) → WASM `readImages` with `frameCount: 1` → `autoOrient` → sRGB mapping → `strip()` → depth 8 → JPG output prep (white background, alpha removed, quality 92) → `identify === 'jpg'` verify → filename `<base>.jpg` (fallback `image.jpg`).
2. Preserve exact strings: action `Convert ICO to JPG`, success `Your image is ready to download.`, download `Download image`, input note `Reads the largest embedded image of a Windows icon. Multi-size icon files export a single still frame.`, output note `JPG is lossy. Transparent pixels are composited on white.`, and the eight processor messages in `image-tool.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a variant-confirmation line is added, show it post-staging as "Largest icon WxH will be exported (N sizes in file)" using already-decoded dimensions — do not add a size picker without a new spec; if a quality control is added, default `92`, range 50–100. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary receives focus on failure; result thumbnail gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: transparent ICO → white composite same dimensions; multi-size ICO → single largest entry exported, smaller variants omitted (verify against a generated multi-entry fixture when a browser is available); non-ICO bytes / renamed `.png` → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before encode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.ico` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert ICO to JPG`; clicking produces one `.jpg` named `<base>.jpg` at the exported entry's width/height.
- [ ] Fixture `red-and-transparent.ico` converts to a 48×24 JPEG; transparent pixels render white; output MIME `image/jpeg`.
- [ ] A multi-entry ICO exports the single largest embedded image; smaller variants are omitted (needs multi-size fixture + live run — currently unverified).
- [ ] Non-ICO bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image` saves the single JPEG; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.ico` — parsed via struct: 4,862 bytes, reserved `0`, type `1`, count `1`, entry 48×24 32 bpp, DIB header `28000000`; single-image container (multi-size path not exercisable with this fixture).
  - `tests/fixtures/image-tools/red-and-transparent.tga` — 4,652 bytes, 48×24 32-bit, `TRUEVISION-XFILE.` footer present (sibling-format reference for the assigned edge-case pair).
  - Fetches (audit-time only): ours public HTML + app HTML (both 200); CloudConvert `/ico-to-jpg` markdown (200, no redirect), `/image-converter` catalog (200), `/jpg-converter` (200).
  - Source reads: `src/tools/definitions/ico-to-jpg/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts`, `process-image.ts`, `image-codecs.ts`, `image-worker.ts`, `formats.ts`, `conversion-marketing.ts` (ICO profile + JPG output profile); `src/components/BrowserWorkflow.astro`, `src/tools/browser-workflow.ts` (result rendering), `src/tools/tool-workspace.ts` + `converter-workspace.ts` (reset/upload-again).
  - `.scratch/workflow-audits/ico-to-jpg/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live ICO conversion (incl. largest-entry selection on a multi-size file): partially verified (fixture inspected + code path traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
