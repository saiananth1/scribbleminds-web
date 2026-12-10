# Workflow audit — tga-to-png (Convert TGA to PNG)

- Slug: `tga-to-png`
- Category: image (conversion pair, TGA → PNG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/tga-to-png/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/tga-to-png/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/tga-to-png` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` not needed)
- Fixture file used: `tests/fixtures/image-tools/red-and-transparent.tga` (48×24, 32-bit uncompressed + footer, 4,652 bytes; PIL: mode RGBA, pixel (0,0) = red opaque; trailing footer `TRUEVISION-XFILE.` verified by byte scan)
- Access state: guest (no login, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + raw HTML) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/tga-to-png`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "TGA to PNG Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can control resolution, quality, and file size.
   - Format selector row: `TGA` input card ("Input format: TGA. Click to change."), middle `to` operation/swap button (observed `disabled`, `aria-label="Operation: convert"` in pre-upload HTML), `PNG` output card ("Output format: PNG. Click to change.").
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, cloud-upload icon button with `aria-label="Select file"`, hidden `<input type="file" multiple>`.
   - Format explainer cards: `TGA – Truevision Graphics Adapter` and `PNG – Portable Network Graphic`, each with a 2–3 sentence description (TGA/TARGA raster format, 8–32-bit, uncompressed + compressed, alpha support, game/video use; PNG lossless two-stage compression, RGB-only web use) plus `TGA Converter` / `PNG Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, and the format cards expose a change-format popover, but no file was uploaded (no browser), so TGA→PNG option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources (e.g. ~25 conversions/day) are UNVERIFIED for this converter and not asserted here.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `TGA` | format-picker button (`aria-label="Input format: TGA. Click to change."`) | TGA | Not clicked; static pre-upload |
| Operation swap `to` | button (`aria-label="Operation: convert"`) | disabled in pre-upload HTML | No action; disabled state observed in markup |
| Output card `PNG` | format-picker button (`aria-label="Output format: PNG. Click to change."`) | PNG | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| `Select file source` chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file][multiple]` | file input | — | NOT used |
| `TGA Converter` / `PNG Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings gear, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/tools/definitions/tga-to-png/` + `src/tools/image/`)

- Hidden file input: `accept=".tga,.tpic,image/x-tga"`, single file (`minFiles 1`, `maxFiles 1`, `maxFileBytes 16777216`).
- `Choose TGA` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `TGA (.tga, .tpic) · 1 file · 16 MB per file`; drag hint nearby.
- `Clear selection` and `Upload again` buttons.
- Preview stage (`data-generic-workspace`, `data-generic-preview` / `data-converter-preview`) + meta line (`data-generic-meta`).
- Panel copy: title `Convert TGA to PNG`; description `Convert TGA to PNG on your device at the original display dimensions. PNG keeps transparency and uses lossless compression.`; processing note "This tool processes files on your device."; limitations bullets: `Reads uncompressed 24-bit and 32-bit Targa images. Alpha in 32-bit files is preserved.`, `PNG keeps transparency and uses lossless compression.`, `Images can have up to 4,096 pixels on either side and 12.5 megapixels.`, `Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed.`
- `Convert TGA to PNG` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `tabindex="-1"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output download control labeled `Download image` (generic `BrowserWorkflow` copy for this pair), success text `Your image is ready to download.`, plus Share-privately expiring-link flow common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no resize/dimension inputs, no RLE toggle, no batch toggle — fixed single-file pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts`, success returns one output with filename `<source-basename>.png` (extension stripped, unsafe chars replaced, fallback `image.png`) and reported `dimensions: {width, height}` at source display size. Download control label is `Download image`; success text `Your image is ready to download.` Encoding is lossless PNG via local WebAssembly codecs (`MagickFormat.Tga` decode → PNG encode); 8-bit sRGB, alpha preserved, metadata stripped.

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers from secondary sources are UNVERIFIED for this converter and not asserted.

### Ours (verified in `formats.ts` / `image-tool.ts` / `image-codecs.ts` / served HTML)
- Accept: `.tga` / `.tpic` / `image/x-tga` only, 1 file, 16 MiB per file (`maxInputBytes = 16*1024*1024`), 4,096 px per side (`maxDimension`), 12.5 MP total (`maxPixels`).
- `invalid`: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." (bad TGA signature/dims; RLE-compressed, color-mapped, or 16-bit variants rejected — FAQ states only uncompressed 24/32-bit true-color is read).
- `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." (>4,096 px side or >12.5 MP).
- `encode` / `worker` / `timeout` / `settings`: generic image-pipeline messages (encode failure, processor start failure, 35 s timeout).
- Edge case relevant to this pair — TGA alpha + footer (fixture `red-and-transparent.tga`, 48×24 RGBA, 4,652 bytes, footer `TRUEVISION-XFILE.` present, verified via PIL + byte scan): passes `identifyTga` by footer match (code also accepts raw pixel-length match without footer); expected output is a 48×24 PNG with 8-bit alpha preserved at identical dimensions. Marketing/FAQ confirms: "Alpha in 32-bit files is preserved" and "PNG supports full 8-bit alpha … remain transparent". Live conversion was NOT executed (no browser), so pixel output is asserted from code + fixture inspection, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display, RLE-reject display, oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow (Scribbleminds today)

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert TGA to PNG`, "Enable JavaScript…" note, dropzone (`Choose TGA`, `TGA (.tga, .tpic) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.tga`/`.tpic`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert TGA to PNG` enables.
3. Convert: click submit → local WASM decode/inspect (uncompressed 24/32-bit check, 8-bit sRGB normalize, metadata strip) → PNG encode → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image` (+ optional private Share link with expiry). Reset via header reset or `Upload again` / `Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file uncompressed-TGA→PNG path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable output options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed at source dimensions, lossless PNG. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. RLE / color-mapped / 16-bit TGA variants are rejected with the generic `invalid` message; the FAQ explains the restriction, but the workspace itself shows no pre-run hint ("uncompressed 24/32-bit only") next to Convert — users with game-pipeline RLE files only learn after failing.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 4.6 KB → ~X KB") to set lossless-PNG size expectations; currently success copy only.
  2. Download label is the generic `Download image` rather than `Download PNG`; harmless but less explicit than the pair-specific action label.
  3. Invalid-type drag (e.g. `.png` renamed `.tga`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .tga/.tpic/image/x-tga`, 1 file, 16 MiB, 4,096 px/side, 12.5 MP; WASM `Tga` decode (uncompressed 24/32-bit true-color; footer `TRUEVISION-XFILE.` or raw-length match) → 8-bit sRGB → lossless PNG encode with alpha preserved → filename `<base>.png` (fallback `image.png`).
2. Preserve exact strings: title `Convert TGA to PNG`, action `Convert TGA to PNG`, success `Your image is ready to download.`, download `Download image`, and the four limitation bullets + processor messages in `image-tool.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if an RLE hint is added, place it under the hint line as "Uncompressed 24-bit and 32-bit TGA only — RLE or 16-bit files need re-saving first." and keep the generic `invalid` error unchanged. If output options are added, keep source-dimensions lossless as the default. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert`/`tabindex=-1` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary takes focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: 32-bit TGA with alpha → PNG with alpha intact (checkerboard-visible, no white fill); 24-bit opaque TGA → opaque PNG same dimensions; RLE/color-mapped/16-bit TGA → `invalid` error, no partial output; `.png`/random bytes renamed `.tga` → `invalid` error; 0-byte file → `invalid` error; oversize dims/bytes → `dimensions` error before decode; encode failure → `encode` error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.tga`/`.tpic` (≤ 16 MiB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert TGA to PNG`; clicking produces one `.png` named `<base>.png` at identical width/height.
- [ ] Fixture `red-and-transparent.tga` converts to a 48×24 PNG; transparent pixels stay transparent (alpha channel present, no white flattening); output MIME `image/png`.
- [ ] RLE-compressed (or color-mapped / 16-bit) TGA shows only the `invalid` error; no download row appears.
- [ ] Non-TGA bytes show only the `invalid` error; oversize file shows only the `dimensions` error.
- [ ] `Download image` saves the single PNG; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/image-tools/red-and-transparent.tga` — verified 48×24 RGBA, 4,652 bytes, footer `TRUEVISION-XFILE.` present (PIL + byte scan).
  - `.scratch/workflow-audits/tga-to-png/` — contains `ours-public-html.html` (278,457 B, 200), `ours-app-html.html` (156,483 B, 200), `competitor-landing-html.html` (50,483 B, 200). No PNG screenshots could be captured.
  - Source reads: `src/tools/definitions/tga-to-png/definition.ts`, `processor.ts`, `src/tools/image/image-tool.ts` (input/output notes), `formats.ts` (accepts + limits), `image-codecs.ts` (`identifyTga` footer logic), `process-image.ts` (filename/dimensions flow); `src/tools/image/conversion-marketing.ts` (TGA profile: uncompressed 24/32-bit, alpha preserved, RLE unsupported).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download observed: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency conversion: partially verified (fixture inspected + code path traced; pixels not rendered without a browser).
- Paraphrase note: competitor wording above is paraphrased; only short control labels (`Select File`, `TGA`, `PNG`, `to`, `Tools`, `API`, `Pricing`, `Sign in`, `Sign up`, `TGA Converter`, `PNG Converter`, `Select file source`, `or drop your file here.`, `Operation: convert`, `Input format: TGA. Click to change.`, `Output format: PNG. Click to change.`) are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
