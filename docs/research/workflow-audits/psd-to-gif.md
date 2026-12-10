# Workflow audit — psd-to-gif (Convert PSD to GIF)

- Slug: `psd-to-gif`
- Category: image (conversion pair, PSD → GIF)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/psd-to-gif/` (verified 200 on 2026-12-10 via curl, 279,067 B)
- Scribbleminds app route: `http://127.0.0.1:4321/app/psd-to-gif/` (verified 200 on 2026-12-10 via curl, 156,646 B)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/psd-to-gif` (verified 200 via webfetch, no redirect; generic fallback `https://cloudconvert.com/image-converter` not needed)
- Fixture: `tests/fixtures/image-tools/layers.psd` (908 bytes, `8BPS` signature, version 1, 4 channels, 48 wide × 24 high, 8-bit, mode 3 = RGB)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/psd-to-gif`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links.
   - H1: "PSD to GIF Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WEBP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `PSD` input indicator, a middle `to` indicator, `GIF` output indicator.
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button.
   - Format explainer cards: `PSD – Adobe Photoshop bitmap` and `GIF – Graphics Interchange Format`, each with a 2–3 sentence description (Photoshop proprietary file with layers/vectors/raster/text, Gray/CMYK/RGB support, large layered data / 256-color animation-capable format with lossless LZW-style compression, low-size web animation use, text support) plus `PSD Converter` / `GIF Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Public secondary source (third-party 2026 roundup found via search in a sibling audit) describes CloudConvert generally as ~25 free conversions/day, ~1 GB free file cap, queued free conversions, paid tiers from ~$8–10/mo — recorded here as UNVERIFIED context only, not as observed converter behaviour.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input indicator `PSD` | format-picker element | PSD | Not clicked; static pre-upload |
| Operation indicator `to` | static text | — | No action |
| Output indicator `GIF` | format-picker element | GIF | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| `PSD Converter` / `GIF Converter` | links | — | Not followed during this audit |

Post-upload controls (per-file settings gear, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".psd,image/vnd.adobe.photoshop"`, single file.
- `Choose PSD` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `PSD (.psd) · 1 file · 16 MB per file`; drop hint "Choose PSD or drag files here" (per shared workflow pattern).
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview` / `data-converter-preview`) + meta line (`data-generic-meta`).
- Panel title `Convert PSD to GIF` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets (saved-composite-of-8-bit-RGB note; 256-color palette + 1-bit transparency note; 4,096 px / 12.5 MP note; 8-bit sRGB + metadata-removed note).
- `Convert PSD to GIF` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download control labeled `Download image` (shared conversion definition; success `Your image is ready to download.`), plus Share-privately expiring-link flow common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no palette-color/dither selector, no resize/dimension inputs, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts` + `image-codecs.ts`, success returns one Blob (`image/gif`, verified by re-identifying output bytes as GIF) with filename `<source-basename>.gif` (extension stripped, path separators/control chars sanitized; fallback `image.gif`). Single-frame pipeline: `frameCount: 1` read of the PSD composite, `autoOrient`, ICC→sRGB normalize, `strip()` metadata, `depth = 8`, ImageMagick `Gif` encode at source display dimensions. Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `formats.ts` / `image-codecs.ts` / `image-worker.ts` / `image-tool.ts`)
- Accept: `.psd` / `image/vnd.adobe.photoshop` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`).
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Triggered when bytes fail `identify`: not `8BPS` version 1, or header depth ≠ 8, or color mode ≠ 3 (RGB) — so 16-bit, 32-bit, CMYK, Lab, and grayscale PSDs are rejected here — or when the Magick read of the composite fails.
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (composite wider than 4,096 px/side or above 12.5 MP, or resource-limit failure classified as dimensions).
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." (GIF encode/verify failure).
- `worker` / `timeout`: processor could not start / 35 s device timeout.
- Pair edge case — composite/layers (fixture `layers.psd`, 908 bytes, 48×24, 8-bit RGB mode 3, verified via struct parse: channels=4, h=24, w=48, depth=8, mode=3): passes `identify` by code path; expected output is a 48×24 single-frame GIF of the saved composite at original display dimensions, palette-quantized to ≤ 256 colors with 1-bit transparency, layers discarded, metadata stripped. Live conversion was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- "RAW look" edge: NOT APPLICABLE to this pair (no Bayer demosaic on the PSD path; closest analog is the ICC→sRGB normalization plus palette quantization, which can shift saturated colors and band gradients — documented in FAQ copy, not in an in-workflow warning).
- Untested live (blocked): invalid-file message display, oversize display, drag-and-drop vs picker equivalence, composite-missing PSD (saved without Maximize Compatibility → read fails → generic `invalid` error, which does not name the Maximize Compatibility fix; that guidance lives only in FAQ/marketing copy); noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert PSD to GIF`, "Enable JavaScript…" note, dropzone (`Choose PSD`, `PSD (.psd) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.psd`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert PSD to GIF` enables.
3. Convert: click submit → local `identify` (8BPS/v1/depth-8/mode-3) → Magick single-frame composite read → sRGB normalize + strip → GIF encode → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file 8-bit-RGB-composite PSD→GIF path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is a fixed pipeline (source dimensions, default GIF palette encoding). Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`fileCount = 1`); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. Composite-missing guidance lives only in FAQ/marketing ("Ensure your PSD was saved with Maximize Compatibility enabled") — the runtime `invalid` error message is generic and does not name the fix, so a user with a no-composite PSD gets no actionable next step in-workflow.
  4. No in-workflow palette/alpha consequence note next to Convert — GIF's ≤ 256 colors and fully-transparent-or-opaque pixels (banding on gradients/photos, hard edges on soft shadows) are stated in bullets/FAQ but the workspace itself shows no "check gradients/transparency" reminder at convert time.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 908 B → ~X KB") to set palette-output size expectations; currently success copy only.
  2. Generic error strings never name the PSD ("supported image", "dimension or frame limits"); restating the `.psd` / 8-bit-RGB-composite requirement near the error would help.
  3. Invalid-type drag (e.g. `.jpg` renamed `.psd`) relies on picker `accept` + post-read error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .psd/image/vnd.adobe.photoshop`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; `identify` requires `8BPS` + version 1 + header depth 8 + mode 3 (RGB), else `invalid`; Magick read with `format: Psd, frameCount: 1` (saved composite only); `ping` + `read` both validated; `autoOrient`; ICC→sRGB transform else force sRGB; `resetPage`; `strip()`; `depth = 8`; encode `MagickFormat.Gif` at source width/height; re-`identify` output as GIF or throw `encode`; filename `<sanitized-base>.gif` (fallback `image.gif`).
2. Preserve exact strings: action `Convert PSD to GIF`, success `Your image is ready to download.`, download `Download image`, limitation bullets (composite / 256-color + 1-bit transparency / 4,096 px + 12.5 MP / 8-bit sRGB metadata-removed), and the shared processor messages in `image-tool.ts`. Do not reword errors without a copy review. Do not paste CloudConvert explainer prose into the page.
3. Optional P1 additions (only if asked; default is no change): if a palette/dither control is added, keep full-palette default and label it as today's fixed behaviour during transition; if a Maximize-Compatibility hint is added to the `invalid` path, keep the existing message string and append a separate hint line rather than rewriting it. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: layered PSD with saved composite → flat single-frame GIF, same dimensions, layers discarded; PSD saved without composite → `invalid` error, no partial output; 16-bit/CMYK/grayscale PSD → `invalid` error; `.jpg`/random bytes renamed `.psd` → `invalid` error; 0-byte file → `invalid` error; oversize dims/bytes → `dimensions` error before heavy decode; encode failure → `encode` error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.psd` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP, 8-bit RGB) enables `Convert PSD to GIF`; clicking produces one `.gif` named `<base>.gif` at identical width/height.
- [ ] Fixture `layers.psd` converts to a 48×24 GIF; output MIME `image/gif`; layers flattened to the saved composite.
- [ ] PSD saved without a composite, and 16-bit/CMYK PSDs, show only the invalid error; no download row appears.
- [ ] Non-PSD bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image` saves the single GIF; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/layers.psd` — verified 908 bytes, `8BPS` v1, channels=4, 48×24, depth=8, mode=3 (RGB) via byte/struct parse.
  - `/tmp` fetches (audit-time only): ours public HTML (279,067 B, 200), ours app HTML (156,646 B, 200); CloudConvert `/psd-to-gif` markdown fetched 200.
  - Source reads: `src/tools/definitions/psd-to-gif/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts` (messages, `conversionDefinition`, composite + palette notes), `formats.ts` (accepts, 16 MB / 4,096 px / 12.5 MP limits), `image-codecs.ts` (PSD identify gate, single-frame composite read, sRGB/strip/depth-8, GIF encode+verify), `image-worker.ts` (worker flow, error classification); `src/tools/image/conversion-marketing.ts` (PSD composite + Maximize Compatibility FAQ, GIF palette profile); `src/components/BrowserWorkflow.astro` (controls, via served HTML).
  - `.scratch/workflow-audits/psd-to-gif/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` (`tabs.list`: "No browser is attached to this session") — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live composite conversion: partially verified (fixture inspected + code path traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
