# Workflow audit — gif-to-png (Convert GIF to PNG)

- Slug: `gif-to-png`
- Category: image (conversion pair, GIF → PNG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/gif-to-png/` (verified 200 on 2026-12-10 via curl, 279,181 B)
- Scribbleminds app route: `http://127.0.0.1:4321/app/gif-to-png/` (verified 200 on 2026-12-10 via curl, 156,844 B)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/gif-to-png` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched)
- Fixture: `tests/fixtures/image-tools/rgba.gif` (48×24, palette `P` mode, 1 frame, transparency index present, 155 bytes) + animation note via `tests/fixtures/image-tools/motion.gif` (48×24, palette `P` mode, 3 frames, animated, 397 bytes)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + raw HTML) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/gif-to-png`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "GIF to PNG Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP and HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `GIF` input card ("Input format: GIF. Click to change."), a middle `to` operation/swap button (observed `disabled`, `aria-label="Operation: convert"` in pre-upload HTML), `PNG` output card ("Output format: PNG. Click to change.").
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, hidden `<input type="file" multiple>`. Cloud-upload icon button with `aria-label="Select file"`.
   - Format explainer cards: `GIF – Graphics Interchange Format` and `PNG – Portable Network Graphic`, each with a 2–3 sentence description (GIF: animated, up to 256 colors, lossless technique, small animation, web publishing, LZW; PNG: lossless raster format, two-stage compression, web images rather than print, RGB-only) plus `GIF Converter` / `PNG Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, and the format cards expose a change-format popover, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Public secondary sources describe CloudConvert generally as ~25 free conversions/day, ~1 GB free file cap, queued free conversions, paid tiers from ~$8–10/mo — recorded here as UNVERIFIED context only, not as observed converter behaviour.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `GIF` | format-picker button (`aria-label="Input format: GIF. Click to change."`) | GIF | Not clicked; static pre-upload |
| Operation swap `to` | button (`aria-label="Operation: convert"`) | disabled in pre-upload HTML | No action; disabled state observed in markup |
| Output card `PNG` | format-picker button (`aria-label="Output format: PNG. Click to change."`) | PNG | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| `Select file source` chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file][multiple]` | file input | — | NOT used |
| `GIF Converter` / `PNG Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings gear, quality/resize/strip-metadata options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".gif,image/gif"`, single file (`multiple` absent / false).
- `Choose GIF` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `GIF (.gif) · 1 file · 16 MB per file`; drop hint "Choose GIF or drag files here" / "or drag files here".
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview`) + meta line (`data-generic-meta`, shows filename + bytes).
- Panel title `Convert GIF to PNG` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets: still + animated GIF accepted; PNG keeps transparency with lossless compression; animated input exports first displayed frame; ≤ 4,096 px per side and 12.5 MP; animations ≤ 48 frames and 12 M pixels across full-size frames; 8-bit sRGB export with metadata removed.
- `Convert GIF to PNG` submit (`data-run`, `disabled` until a valid file is staged). No per-output options: no quality slider, no resize/dimension inputs, no frame picker, no background picker, no batch toggle — fixed pipeline.
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download link labeled `Download image <basename>.png` (per definition `download: 'Download image'`, success `Your image is ready to download.`), plus Share-privately expiring-link flow (recipient email + expiry) common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- Marketing sections below workspace (public route only): how-it-works, transparency/color fidelity, encoding/file-size, privacy/metadata-removal, companion tools, FAQ (transparency intact; animation not kept; PNG-larger-than-GIF; limits; privacy/free-on-all-platforms), related tools.

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts` + `image-codecs.ts`, success returns one Blob (`image/png`) with filename `<source-basename>.png` (extension stripped, unsafe path chars replaced, fallback `image.png`). `convert()` takes only `images[0]` when target is PNG, so animated GIF exports the first displayed frame after `coalesce()`; frame disposal deltas resolved before encode. Encoding is lossless PNG at 8-bit depth, sRGB-normalized, `strip()` removes GPS/ICC/metadata; full alpha preserved (no white flatten — unlike JPG). Download control label is `Download image`; success text `Your image is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `image-tool.ts` / `formats.ts` / `process-image.ts` / `image-codecs.ts`)
- Accept: `.gif` / `image/gif` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`), animations ≤ 48 frames and 12 M pixels across all full-size frames (`maxFrames = 48`, `maxAnimationPixels = 12_000_000`).
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (bad GIF signature, truncated frames, non-GIF bytes renamed `.gif`, 0-byte file).
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (oversize side/MP, > 48 frames, > 12 M animation pixels).
- `encode`: "The requested image could not be encoded. Try a smaller image or another output format." (PNG `identify` mismatch after write).
- `timeout` / `worker`: "Processing took too long…" (35 s) / "The image processor could not start…" (WASM load failure).
- Edge case relevant to this pair — transparency (fixture `rgba.gif`, 48×24 palette, 1 frame, transparency index, 155 bytes, verified via PIL + `file`): passes by code path; expected output is a 48×24 lossless PNG with alpha preserved at identical dimensions. Live conversion was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- Edge case relevant to this pair — animation (fixture `motion.gif`, 48×24 palette, 3 frames, animated, 397 bytes, verified via PIL): by `convert()` only the first coalesced frame is PNG-encoded; loop count and per-frame delays are dropped with no frame-picker. The limitation bullets + FAQ disclose "first displayed frame only" and point animation users to GIF→WebP. Live animation run NOT executed (no browser) — code-path claim only.
- Untested live (blocked): invalid-file display, oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert GIF to PNG`, dropzone (`Choose GIF`, `GIF (.gif) · 1 file · 16 MB per file`), limitation bullets, how-it-works + transparency/encoding/privacy + FAQ + related-tools sections below (public only).
2. Stage: pick/drag one `.gif`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert GIF to PNG` enables.
3. Convert: click submit → local WASM decode → `ping`/`read` → frame/dimension validation → `coalesce()` if multi-frame → sRGB normalize + `strip()` → first-frame lossless PNG encode → `identify` verify → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image <base>.png` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file GIF→PNG path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed lossless at source dimensions. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, hidden input single); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. No frame choice for animated GIFs — multi-frame input silently keeps frame 1 with only bullet/FAQ disclosure; no in-workspace "animation → still (frame 1)" reminder next to Convert and no link to GIF→WebP for motion preservation at the moment of loss.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 155 B → ~X KB") to set PNG-larger-than-GIF expectations; currently success copy only.
  2. 256-color → true-color nuance is unstated in-workspace; users may expect byte savings that lossless PNG expansion does not give (covered in FAQ, not next to Convert).
  3. Invalid-type drag (e.g. `.png` renamed `.gif`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .gif/image/gif`, 1 file, 16 MB, 4,096 px/side, 12.5 MP, ≤ 48 frames and ≤ 12 M animation pixels; WASM `ping` → `validateFrames` → `read` → `coalesce()` when multi-frame → `autoOrient` → sRGB normalize → `strip()` → `depth = 8` → `convert()` encodes only frame index 0 as PNG → `identify === 'png'` check → filename `<base>.png` (fallback `image.png`).
2. Preserve exact strings: action `Convert GIF to PNG`, success `Your image is ready to download.`, download `Download image`, and the processor messages in `image-tool.ts` (`invalid`, `dimensions`, `encode`, `timeout`, `worker`, `settings`). Preserve limitation bullets (GIF still+animated; PNG lossless + transparency; first-frame-only; 4,096 px / 12.5 MP; 48 frames / 12 M px; 8-bit sRGB + metadata removed). Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a frame control is added, default frame 1, range 1–N ≤ 48, label "Frame to export (1 today)"; if quality/size controls are added, keep lossless PNG default and route lossy needs to Compress/Resize siblings. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview image gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: transparent GIF → same-dimension RGBA PNG with alpha intact; animated GIF (e.g. 3-frame `motion.gif`) → still PNG of first displayed frame only, no loop/timing, no extra outputs; non-GIF bytes renamed `.gif` → invalid error; 0-byte file → invalid error; oversize dims/bytes/frames → dimensions error before encode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.gif` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP, ≤ 48 frames) enables `Convert GIF to PNG`; clicking produces one `.png` named `<base>.png` at identical width/height.
- [ ] Fixture `rgba.gif` converts to a 48×24 PNG; alpha channel present; output MIME `image/png`; lossless (no palette reduction to ≤ 256 forced on output).
- [ ] Animated `motion.gif` (3 frames) converts to a still 48×24 PNG of frame 1 only; no animation, loop, or timing in output.
- [ ] Non-GIF bytes show only the invalid error; oversize/over-frame file shows only the dimensions error; no download row appears on error.
- [ ] `Download image <base>.png` saves the single PNG; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/rgba.gif` — verified 48×24 palette, 1 frame, transparency index, 155 bytes (`file` + PIL).
  - `tests/fixtures/image-tools/motion.gif` — verified 48×24 palette, 3 frames, animated, 397 bytes (`file` + PIL).
  - `curl` checks: ours public HTML 200 (279,181 B), ours app HTML 200 (156,844 B); CloudConvert `/gif-to-png` + `/image-converter` fetched 200 via `webfetch`.
  - Source reads: `src/tools/definitions/gif-to-png/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts` (limits/instructions/messages), `formats.ts` (16 MB / 4,096 px / 12.5 MP / 48 frames / 12 M px), `image-codecs.ts` (`coalesce`, first-frame-only `convert`, sRGB + `strip`, PNG verify), `process-image.ts` (filename + worker + timeout), `conversion-marketing.ts` (GIF input + PNG output profiles, first-frame FAQ), `src/components/BrowserWorkflow.astro` (controls).
  - `.scratch/workflow-audits/gif-to-png/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency/animation conversion: partially verified (fixtures inspected + code path traced; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
