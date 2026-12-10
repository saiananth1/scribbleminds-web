# Workflow audit — png-to-webp (Convert PNG to WebP)

- Slug: `png-to-webp`
- Category: image (conversion pair, PNG → WebP)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/png-to-webp/` (verified 200 on 2026-12-10 via curl, 278,651 B)
- Scribbleminds app route: `http://127.0.0.1:4321/app/png-to-webp/` (verified 200 on 2026-12-10 via curl, 156,445 B)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/png-to-webp` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched)
- Fixture: `tests/fixtures/red-and-transparent.png` (48×24, RGBA 8-bit, 109 bytes, still — no `acTL` chunk, verified via PIL)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + text) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/png-to-webp`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "PNG to WEBP Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP and HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `PNG` input card, a middle `to` operation/swap control, `WEBP` output card (same pattern as the sibling `/png-to-jpg` page, whose pre-upload HTML exposes `aria-label="Input format: PNG. Click to change."` / `"Output format: JPG. Click to change."` and a disabled `aria-label="Operation: convert"`).
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a source-chevdropdown, hidden file input. Cloud-upload icon button.
   - Format explainer cards: `PNG – Portable Network Graphic` and `WEBP – WebP`, each with a 2–3 sentence description (lossless two-stage compression / RGB-only use for PNG; lossy-plus-lossless compression developed from acquired video-codec tech for WebP) plus `PNG Converter` / `WEBP Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Public secondary sources (third-party 2026 roundups found via search) describe CloudConvert generally as ~25 free conversions/day, ~1 GB free file cap, paid tiers from ~$8/mo — recorded here as UNVERIFIED context only, not as observed converter behaviour.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `PNG` | format-picker button | PNG | Not clicked; static pre-upload |
| Operation swap `to` | button | presumed disabled pre-upload (as on sibling pair) | No action observed |
| Output card `WEBP` | format-picker button | WEBP | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| Source chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file]` | file input | — | NOT used |
| `PNG Converter` / `WEBP Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings, quality/resize options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".png,image/png"`, single file (`multiple="false"`).
- `Choose PNG` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `PNG (.png) · 1 file · 16 MB per file`; drop hint "or drag files here" / "Choose PNG or drag files here".
- `Clear` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview`) + meta line (`data-generic-meta`).
- Panel title `Convert PNG to WebP` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets (still-PNG-only note; WebP keeps transparency with lossless compression; first-frame note for animated input; 4,096 px/side + 12.5 MP; 8-bit sRGB + metadata stripped).
- `Convert PNG to WebP` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, result heading, `data-result-list`): per-output Download link labeled `Download image <filename>` (definition `download: 'Download image'`, success `Your image is ready to download.`), plus Share-privately expiring-link flow (recipient email + expiry presets) common to the app shell.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no resize/dimension inputs, no lossy/lossless toggle, no batch toggle — fixed lossless pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `process-image.ts`, success returns one Blob with extension `webp` and filename `<source-basename>.webp` (suffix stripped case-insensitively; sanitised; fallback `image.webp`; deduped with `-2`, `-3`…). Encoding is the shared magick-WASM worker (`from: 'png', to: 'webp'`), described in page copy as lossless WebP with full alpha at original display dimensions. The Playwright helper expects the result link `Download image red-and-transparent.webp` and asserts the output's bytes 8–12 read `WEBP`. Download is a direct browser download to disk; no prompts besides the optional private Share link.

## Errors / limits

### Competitor

- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `formats.ts` / `image-tool.ts` / `process-image.ts` / spec)

- Accept: `.png` / `image/png` only, 1 file, 16 MB per file (`maxInputBytes = 16 MiB`), 4,096 px per side, 12.5 MP (`maxDimension = 4096`, `maxPixels = 12_500_000`).
- `invalid`: "This file could not be read as a supported image…" (bad bytes, wrong type — e.g. JPEG bytes renamed `wrong.png` in spec).
- `sequence`: "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported." (animated PNG rejected so frame sequences are never silently truncated; spec stages `motion-apng.png` and expects this alert).
- `dimensions`: "This image exceeds the dimension or frame limits…" (oversize PNG).
- `encode` / `timeout` / `worker` / `settings`: standard image-pipeline failures (encode fail, 35 s timeout, worker start fail).
- Edge case relevant to this pair — transparency (fixture `red-and-transparent.png`, 48×24 RGBA, still, 109 bytes, no `acTL`): passes the still-PNG path by code; expected output is a 48×24 lossless WebP with the transparent half still alpha 0 at original dimensions (Playwright asserts `createImageBitmap` renders 48×24 and pixel (40,12) alpha is 0, plus `WEBP` magic bytes). Live conversion was NOT executed in this audit (no browser), so pixel output is asserted from the committed spec, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display, APNG rejection display, oversize display, drag-and-drop vs picker equivalence; noted from strings/spec, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert PNG to WebP`, dropzone (`Choose PNG`, `PNG (.png) · 1 file · 16 MB per file`), limitation bullets, how-it-works + transparency/encoding/privacy sections + FAQ + related-tools below (public route).
2. Stage: pick/drag one `.png`; selection list shows file; `Clear` / `Upload again` available; preview + meta appear; `Convert PNG to WebP` enables.
3. Convert: click submit → local decode → lossless WebP encode in 8-bit sRGB, metadata stripped → status/success announcement.
4. Result: success text + `Download image <base>.webp` link (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file still-PNG→WebP path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed lossless at source dimensions. Users needing smaller files must discover `Compress Image` / `Resize Image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, hidden input `multiple=false`); the competitor pattern supports file queues (detail unverified, but single-file is a certain limitation on ours).
  3. No in-workflow transparency confirmation — the preservation of full alpha is stated in bullets/FAQ but the workspace shows no "transparency kept" reminder next to Convert; first-time users converting logos may hesitate.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 109 B → ~X KB lossless") to set size expectations; currently success copy only.
  2. APNG error tells users sequences are unsupported but does not point at an animated-capable sibling (e.g. GIF→WebP); minor guidance gap.
  3. Invalid-type drag (e.g. `.jpg` renamed `.png`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .png/image/png`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; still-PNG decode → lossless WebP encode at source width/height in 8-bit sRGB, alpha preserved, metadata stripped → filename `<base>.webp` (fallback `image.webp`, dedupe `-2`…).
2. Preserve exact strings: action `Convert PNG to WebP`, success `Your image is ready to download.`, download `Download image`, and the processor messages in `image-tool.ts` (`invalid`, `dimensions`, `sequence`, `encode`, `timeout`, `worker`). Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a quality control is ever added, keep lossless as the default and label it clearly; if batch is added, it needs a new spec (naming, 48 MB batch cap, per-file warnings). Do not add either in this pair without a ticket.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: transparent PNG → same-dimensions WebP with alpha intact; APNG (`acTL`) → sequence error, no partial output; `.jpg`/random bytes renamed `.png` → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before encode; encode failure → encode error; abort mid-convert → no result row. Strip GPS/camera/ICC metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.png` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert PNG to WebP`; clicking produces one `.webp` named `<base>.webp` at identical width/height.
- [ ] Fixture `red-and-transparent.png` converts to a 48×24 WebP; bytes 8–12 read `WEBP`; transparent pixels stay transparent (alpha 0 in the right half).
- [ ] APNG file shows only the sequence error; no download row appears.
- [ ] Non-PNG bytes (e.g. JPEG renamed `.png`) show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image red-and-transparent.webp` saves the single WebP; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/red-and-transparent.png` — 48×24 RGBA, alpha present, no `acTL`, 109 bytes (PIL + byte scan, 2026-12-10).
  - Audit-time fetches: ours public HTML (200, 278,651 B), ours app HTML (200, 156,445 B); CloudConvert `/png-to-webp` markdown+text fetched 200; `/image-converter` HTML fetched (confirms generic converter shell).
  - Source reads: `src/tools/definitions/png-to-webp/definition.ts`, `processor.ts`; `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`; `src/components/BrowserWorkflow.astro` (controls); `tests/image-tools.spec.ts` (PNG→WebP alpha test + APNG/mislabeled rejection test).
  - `.scratch/workflow-audits/png-to-webp/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy/spec evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency conversion: partially verified (fixture inspected + committed spec traces the 48×24 alpha-0 path; pixels not rendered without a browser).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
