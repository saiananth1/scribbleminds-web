# Workflow audit — png-to-jpg (Convert PNG to JPG)

- Slug: `png-to-jpg`
- Category: image (conversion pair, PNG → JPG)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/png-to-jpg/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/png-to-jpg/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/png-to-jpg` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` also fetched)
- Fixture: `tests/fixtures/red-and-transparent.png` (48×24, 8-bit/color RGBA, 109 bytes, still — no `acTL` chunk)
- Access state: guest (no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via `webfetch` (markdown + raw HTML) on 2026-12-10. Copy below is paraphrased; only short control labels are quoted. Post-upload steps were NOT reachable without the in-app browser (see Blockers).

1. Landing / upload screen (`/png-to-jpg`):
   - Header: logo link, `Tools`, `API`, `Pricing` nav, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "PNG to JPG Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `PNG` input card ("Input format: PNG. Click to change."), a middle `to` operation/swap button (observed `disabled`, `aria-label="Operation: convert"` in pre-upload HTML), `JPG` output card ("Output format: JPG. Click to change.").
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, hidden `<input type="file" multiple>`. Cloud-upload icon button with `aria-label="Select file"`.
   - Format explainer cards: `PNG – Portable Network Graphic` and `JPG – Joint Photographic Experts Group`, each with a 2–3 sentence description (lossless two-stage compression / RGB-only use for PNG; ~10:1–20:1 lossy compression for JPG; web-publishing use) plus `PNG Converter` / `JPG Converter` links.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Configure screen: BLOCKED — not observed. The landing promises controls for resolution, quality, and file size, and the format cards expose a change-format popover, but no file was uploaded (no browser), so option names, defaults, and validation were not verified. Not documented beyond this.
3. Processing state: BLOCKED — not observed.
4. Result screen: BLOCKED — not observed.
5. Download behaviour: NOT OBSERVED (no). No file was uploaded, no Convert or Download was clicked, no filename/format prompts, credit wall, or sign-in wall was reached. Nothing is claimed about guest free-conversion counts, filenames, ZIP vs single, or Share/Print/Continue actions.
6. Reset / add-more / start-over: BLOCKED — not observed.
7. Error and limit behaviour: not observed on the converter itself. Public secondary source (third-party 2026 roundup found via search) describes CloudConvert generally as ~25 free conversions/day, ~1 GB free file cap, queued free conversions, paid tiers from ~$8–10/mo — recorded here as UNVERIFIED context only, not as observed converter behaviour.

## Control inventory

### Competitor (landing only; all else blocked)

| Control | Type | Default / state | What happens (observed) |
| --- | --- | --- | --- |
| `Tools` | nav dropdown button | closed | Not clicked (fetch-only); opens nav per markup |
| `API` | nav dropdown button | closed | Not clicked; opens nav per markup |
| `Pricing` | link | — | Not followed from converter; separate page |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `PNG` | format-picker button (`aria-label="Input format: PNG. Click to change."`) | PNG | Not clicked; static pre-upload |
| Operation swap `to` | button (`aria-label="Operation: convert"`) | disabled in pre-upload HTML | No action; disabled state observed in markup |
| Output card `JPG` | format-picker button (`aria-label="Output format: JPG. Click to change."`) | JPG | Not clicked; static pre-upload |
| `Select File` | primary button | — | Opens file picker in a live browser; NOT clicked (no browser) |
| `Select file source` chevron | dropdown button | closed | Presumably cloud sources; NOT clicked |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | NOT tested |
| Hidden `input[type=file][multiple]` | file input | — | NOT used |
| `PNG Converter` / `JPG Converter` | links | — | Not followed during this audit |
| Dark-mode toggle, mobile menu | buttons | — | Not used |

Post-upload controls (per-file settings gear, quality/resize/strip-metadata options, Convert button, progress, Download, add-more) are EXPECTED from the CloudConvert pattern but were not reached; omitted from inventory rather than invented.

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition)

- Hidden file input: `accept=".png,image/png"`, single file (`multiple="false"`).
- `Choose PNG` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `PNG (.png) · 1 file · 20 MB per file`; drop hint "Choose PNG or drag files here".
- `Clear selection` (`data-clear`) and `Upload again` (`data-upload-again`) buttons.
- Preview stage (`data-generic-preview` / `data-converter-preview`) + meta line (`data-generic-meta`).
- Panel title `Convert PNG to JPG` (`data-generic-title`), processing note "This tool processes files on your device.", limitation bullets (transparent→white; lossy JPG; still PNG ≤ 16 MP / 8,192 px per side).
- `Convert PNG to JPG` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download link/button labeled `Download JPG` (per definition `download: 'Download JPG'`, success `Your JPG is ready to download.`), plus Share-privately expiring-link flow (recipient email + 24 h–3 mo expiry) common to the app shell; app route also shows sign-in prompt for sharing.
- Header/app chrome: reset-tool button, rail/nav links, Sign in (not used in audit).
- No quality slider, no background-color picker, no resize/dimension inputs, no batch toggle — fixed pipeline (see processor).

## Download behaviour

- Competitor: NOT OBSERVED. No download attempted (browser unavailable). Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue, and any credit/sign-in wall: all BLOCKED / unverified.
- Ours (code + copy; live click BLOCKED, no browser): per `processor.ts`, success returns one Blob (`image/jpeg`) with filename `<source-basename>.jpg` (`.png` suffix stripped case-insensitively; fallback `image.jpg`). Encoding is `canvas.toBlob(..., 'image/jpeg', 0.92)` with SOI (`FF D8 FF`) / EOI (`FF D9`) validation. Metadata (GPS, camera data, ICC) is stripped by re-encoding; transparency is flattened onto `#fff`. Download control label is `Download JPG`; success text `Your JPG is ready to download.`

## Errors / limits

### Competitor
- Not observed (upload-gated). Only verified statement: landing advertises adjustable resolution/quality/file size. Free-tier numbers found in secondary sources are UNVERIFIED for this converter and not asserted here.

### Ours (verified in `definition.ts` / `processor.ts` / `limits.ts`)
- Accept: `.png` / `image/png` only, 1 file, 20 MB per file (`maxFileBytes = 20 MiB`), 8,192 px per side, 16 MP total (`maxDimension = 8192`, `maxPixels = 16_000_000`).
- `invalid`: "This file could not be read as a PNG. Choose a valid PNG image and try again." (bad signature, missing IHDR, zero dims, missing IDAT/IEND, bitmap decode mismatch).
- `animation`: "This PNG is animated. Export a still PNG with your image editor and try again." (triggered by `acTL` chunk anywhere before IEND).
- `dimensions`: "This image exceeds 16 megapixels or 8,192 pixels on one side. Resize it and try again."
- `encode`: "Your browser could not create a JPG. Try a smaller PNG or retry in another browser." (no 2d context, `toBlob` null/wrong type, SOI/EOI check fail).
- Edge case relevant to this pair — transparency (fixture `red-and-transparent.png`, 48×24 RGBA, still, 109 bytes, verified via PIL: mode RGBA, has alpha, no `acTL`): passes inspection by code path; expected output is a 48×24 JPG with transparent pixels composited on solid white at quality 92. Live conversion was NOT executed (no browser), so pixel output is asserted from code, not from a run — marked partially verified.
- Untested live (blocked): invalid-file message display, APNG rejection display, oversize display, drag-and-drop vs picker equivalence; noted from strings, not from clicks.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert PNG to JPG`, "Enable JavaScript…" note, dropzone (`Choose PNG`, `PNG (.png) · 1 file · 20 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below.
2. Stage: pick/drag one `.png`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert PNG to JPG` enables.
3. Convert: click submit → local decode/inspect → white-fill canvas → JPEG q92 encode → status/success announcement.
4. Result: "Your result" + `Your JPG is ready to download.` + `Download JPG` (+ optional private Share link with expiry). Reset via header reset or `Upload again`/`Clear selection`.

## Gap analysis

- P0 (missing/broken): none found in copy/code for the single-file still-PNG→JPG path. Live click-through is unverified (browser blocker), so this is a code-evidence claim, not a run claim.
- P1 (usability vs competitor promise):
  1. No adjustable quality / resolution / target-size options — competitor landing explicitly promises resolution/quality/file-size controls; ours is fixed at quality 92, source dimensions. Users needing smaller files must discover `Compress image` / `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, hidden input `multiple=false`); competitor pattern supports file queues (unverified in detail, but single-file is a certain limitation on ours).
  3. Background choice is fixed white with no preview note in-workflow — the flattening is stated in bullets/FAQ but the workspace itself shows no swatch or "transparent → white" reminder next to Convert.
- P2 (polish):
  1. Result could show before/after bytes + dimensions (e.g. "48×24 · 109 B → ~X KB") to set lossy/JPG-size expectations; currently success copy only.
  2. APNG error tells users to export a still but does not link a sibling still-frame path; minor guidance gap.
  3. Invalid-type drag (e.g. `.jpg` renamed `.png`) relies on picker `accept` + post-decode error; a pre-decode extension/MIME hint restatement near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. Keep the single-file browser-local pipeline exactly: `accept .png/image/png`, 1 file, 20 MB, 8,192 px/side, 16 MP; PNG signature → IHDR dims → `acTL` reject → IDAT/IEND require → `createImageBitmap` → `alpha:false` canvas → white `#FFFFFF` fill → `drawImage` at source size → JPEG `0.92` → SOI/EOI check → filename `<base>.jpg` (fallback `image.jpg`).
2. Preserve exact strings: action `Convert PNG to JPG`, success `Your JPG is ready to download.`, download `Download JPG`, and the four processor messages in `definition.ts`. Do not reword errors without a copy review.
3. Optional P1 additions (only if asked; default is no change): if a quality control is added, default `92`, range 50–100, and label it "JPG quality (fixed at 92 today)" during transition; if background choice is added, default white and keep white as the only AAA-safe default. Do not add batch support in this pair without a new spec.
4. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary focus, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
5. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview canvas gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
6. Edge cases: transparent PNG → white composite same dimensions; APNG (`acTL`) → animation error, no partial output; `.jpg`/random bytes renamed `.png` → invalid error; 0-byte file → invalid error; oversize dims/bytes → dimensions error before decode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.png` (≤ 20 MB, ≤ 8,192 px/side, ≤ 16 MP) enables `Convert PNG to JPG`; clicking produces one `.jpg` named `<base>.jpg` at identical width/height.
- [ ] Fixture `red-and-transparent.png` converts to a 48×24 JPEG; transparent pixels render white; output MIME `image/jpeg`.
- [ ] APNG file shows only the animation error; no download row appears.
- [ ] Non-PNG bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download JPG` saves the single JPEG; success text reads `Your JPG is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Evidence (no screenshots — browser unavailable, see blocker):
  - `tests/fixtures/red-and-transparent.png` — verified 48×24 RGBA, alpha present, no `acTL`, 109 bytes (PIL + byte scan).
  - `/tmp` fetches (audit-time only): ours public HTML (277,660 B, 200), ours app HTML (155,160 B, 200); CloudConvert `/png-to-jpg` HTML+markdown fetched 200.
  - Source reads: `src/tools/definitions/png-to-jpg/definition.ts`, `processor.ts`, `limits.ts`; `src/components/BrowserWorkflow.astro` (controls); `src/tools/image/conversion-marketing.ts` (limits/feature copy).
  - `.scratch/workflow-audits/png-to-jpg/` — created; contains no screenshots (none could be captured).
- Blockers:
  1. `[browser.not_attached]` — in-app browser unavailable, so NO screenshots, NO live upload/Convert/Download on either site, NO competitor post-upload/processing/result/download observation, and NO live edge-case run on ours. All dynamic claims above are code/copy evidence, explicitly marked.
  2. Competitor download: NO (not observed; guest landing only; no paywall/login wall reached or claimed).
  3. Competitor configure/processing/result/errors/limits: BLOCKED (fetch-only audit; details not invented).
  4. Live transparency conversion: partially verified (fixture inspected + code path traced; pixels not rendered without a browser).
