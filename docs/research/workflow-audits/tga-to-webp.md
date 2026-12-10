# Workflow audit — Convert TGA to WebP

- Slug: `tga-to-webp`
- Category: image conversion pair (TGA → WebP)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/tga-to-webp/` (verified 200)
- Scribbleminds app route: `http://127.0.0.1:4321/app/tga-to-webp/` (verified 200)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/tga-to-webp` (verified 200, live landing page; no redirect needed)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.tga` — 48×24 px, 32-bit uncompressed true-color (type 2), 8 alpha bits, top-left origin, `TRUEVISION-XFILE.` footer present, 4652 bytes
- Access state: guest (no login); no credentials used
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Landing page (`/tga-to-webp`, observed via fetched HTML):

1. **Landing / upload screen.** Hero heading paraphrased as "TGA to WEBP Converter" with a one-line pitch (converts image files online; options control resolution, quality and file size). Centerpiece is an input→output picker pair: a format card showing `TGA` and one showing `WEBP`, each openable to change format, joined by a convert-direction indicator. Below is a dropzone card headed "Select your file to convert" with subtext "or drop your file here", a primary `Select File` button plus a source-dropdown chevron (alternate import sources), and a hidden multi-file input. Below the fold are two format-info cards (one describing TGA as the Truevision raster format used in game dev/graphics with alpha support; one describing WebP as Google's lossy/lossless format) linking to `/tga-converter` and `/webp-converter`.
2. **Configure screen.** Not verified — requires uploading a file in a real browser, which was blocked in this session (no browser attached). The landing copy states that options can control resolution, quality and file size, so a settings panel exists post-upload, but its exact fields for the TGA→WebP direction were not observed.
3. **Processing state.** Not verified (blocked, same reason).
4. **Result screen.** Not verified (blocked, same reason).
5. **Download behaviour.** Not verified — competitor download observed: **no**. Whether the converted file downloads for free without signup, or hits a conversion-minute / task quota wall, could not be established. No wall was encountered because no conversion was run.
6. **Reset / add-more / start-over.** Not verified (blocked).
7. **Error / limit behaviour.** Not verified. Public pricing/product knowledge (not observed here) suggests guest usage is metered, but per audit rules this is recorded as unverified, not as a finding.

## Control inventory

### Competitor (landing only — all labels observed in fetched HTML)

| Control | Type | Default / options | What happens (observed) |
| --- | --- | --- | --- |
| Input format card (`TGA`) | format picker button | TGA | Opens format catalogue (contents not observed beyond landing) |
| Output format card (`WEBP`) | format picker button | WEBP | Opens format catalogue (contents not observed beyond landing) |
| `Select File` | primary button | — | Opens file picker (not clicked — blocked) |
| Source chevron (next to Select File) | dropdown button | — | Alternate import sources (entries not observed) |
| Dropzone ("or drop your file here") | drag-and-drop target | — | Accepts dropped file (not exercised — blocked) |
| `TGA Converter` link | link | → `/tga-converter` | Not followed |
| `WEBP Converter` link | link | → `/webp-converter` | Not followed |

Post-upload controls (settings fields, Convert button, Download button, share/queue actions): **not inventoried — blocked, never observed, not invented.**

### Ours (from fetched public/app HTML + tool/workflow source)

| Control | Type | Default | Behaviour |
| --- | --- | --- | --- |
| `Choose TGA` | file button | — | Opens picker filtered to `.tga, .tpic, image/x-tga`; 1 file, 16 MB max |
| Drag-and-drop zone ("or drag files here") | drop target | — | Same single-file constraints; group error line under it |
| Selection list + clear button | list + secondary button | hidden until selection | Shows chosen filename; clear removes it |
| `Convert TGA to WebP` (submit) | primary button, disabled until valid file | — | Runs local WASM pipeline; status announced via `role="status"`; errors via `role="alert"` |
| `Upload again` | secondary button (post-upload workspace) | — | Returns to file selection |
| Result heading + `Download image` link | result list | filename `red-and-transparent.webp` (basename preserved, extension swapped, no suffix) | Direct blob download, no prompt |
| `Share privately` | dialog action | — | Creates expiring link locked to one verified recipient email |
| Limit/behaviour notes list | static text | — | Uncompressed 24/32-bit note, lossless-WebP note, 4096 px / 12.5 MP limits, metadata-stripped note |

No quality/resolution settings fields exist on this tool (`conversionDefinition` passes no `fields`) — conversion is one-click at original dimensions with fixed lossless WebP (method 3).

## Our current workflow

1. **Landing:** public page shows title, workspace dropzone (`Choose TGA`, drag hint, `TGA (.tga, .tpic) · 1 file · 16 MB per file`), how-to steps, format-behaviour notes, FAQ and sibling-tool links. App route shows the same workspace in the `/app/` shell.
2. **Upload:** choosing `red-and-transparent.tga` stages one file; image preview appears in the workspace with an `Upload again` action.
3. **Configure:** none — no options to set. Behaviour notes state: uncompressed 24/32-bit Targa decodes at full resolution into 8-bit sRGB; 32-bit alpha preserved; RLE/color-mapped variants rejected with a validation error.
4. **Processing:** worker-based local pipeline (`image-worker.ts` + ImageMagick WASM): format sniff via `identifyTga` → decode → sRGB normalize, strip metadata, depth 8 → lossless WebP encode (quality 100, `lossless` define, method 3) → output verified to re-identify as WebP. Status text announced; `role="alert"` errors (`invalid`, `dimensions`, `encode`, `worker`, `timeout`).
5. **Result:** "Your image is ready to download." + `Download image` (`<basename>.webp`) + optional `Share privately` expiring-link flow.
6. **Reset:** selection clear button pre-convert; `Upload again` post-upload.
7. **Limits enforced:** 16 MB/file, ≤4096 px per side, ≤12.5 MP; RLE/compressed or color-mapped TGA rejected as invalid (sniffer requires type 2 + 24/32 bpp + exact size match, or the `TRUEVISION-XFILE.` footer).

## Edge-case check (TGA alpha + footer)

Live upload on our site was blocked (no browser), so verification was done structurally plus via existing coverage:

- Fixture parsed byte-by-byte: header idlen 0, no colormap, image type 2 (uncompressed true-color), 48×24, 32 bpp, descriptor bit 5 set (8 attribute/alpha bits, top-left origin); trailing 26 bytes are the zeroed extension/dev areas plus the `TRUEVISION-XFILE.` magic — exactly the `identifyTga` footer path (`footer === 'TRUEVISION-XFILE.'` → accepted).
- Code path: `identifyTga` requires `bytes[2] === 2`, so RLE (type 10), color-mapped, and 16-bit variants fall through to the `invalid` message, matching the page's documented behaviour.
- Existing e2e matrix (`tests/image-tools.spec.ts`) covers `tga → webp` with this fixture asserting WebP format, 48×24 dimensions, red-pixel chroma, and transparent-region alpha = 0 — i.e. alpha survival through the lossless WebP encode is already under test.

## Gap analysis

### P0 (missing / broken)

- None found in the static/verified scope. Core flow (accept `.tga/.tpic`, decode 32-bit + footer, preserve alpha, emit downloadable `.webp`) is implemented and covered by the e2e matrix.

### P1 (usability)

1. **Competitor parity on options unknown.** CloudConvert advertises resolution/quality/file-size controls; ours offers zero settings (fixed lossless). Whether that gap matters (e.g. users wanting smaller lossy WebP) could not be confirmed because the competitor options panel was never observed. Do not add settings on this basis alone.
2. **RLE TGA dead-end.** RLE-compressed TGA (common from game pipelines) is rejected with a generic invalid-file message. A targeted hint ("save as uncompressed true-color TGA first") would reduce confusion; the FAQ already says this but the inline error does not.
3. **No live verification this round.** Upload → convert → download was not exercised end-to-end here (blocked environment); the claims above rest on source + existing e2e, which CI with browsers should re-confirm.

### P2 (polish)

1. Native file-picker filter lists `image/x-tga`, which some OS pickers handle inconsistently — cosmetic risk only, already mitigated by drag-and-drop and in-app validation.
2. Marketing copy on the public page mentions frame timing/looping preservation for animated GIF input — inherited generic WebP-output text that is irrelevant for still-only TGA input. Harmless but slightly noisy.

## Intern implementation spec

No code changes are strictly required by this audit (P0 empty). If picking up the P1 items:

1. **Targeted RLE error (small, safe):** in the TGA branch, when the sniffed bytes look like TGA but fail the uncompressed check (e.g. `bytes[2] === 10` for RLE, or colormap present), surface a specific message: "This TGA uses run-length encoding or a color map. Re-save it as uncompressed 24/32-bit true-color TGA and try again." Keep all other invalid files on the generic message. No competitor text involved — write original wording.
2. **Do not add quality/size settings** until a follow-up audit actually observes CloudConvert's post-upload options panel and result/download flow in a real browser.
3. **States to keep intact:** single-file dropzone → staged preview with `Upload again` → disabled-until-valid `Convert TGA to WebP` → `role="status"` progress → success line + `Download image` (`<basename>.webp`) + `Share privately`; `role="alert"` errors for invalid/dimensions/encode/worker/timeout.
4. **Accessibility/keyboard:** all controls are native buttons/inputs; keep the disabled-submit-until-valid pattern, `aria-describedby` error wiring, and focus management on the result heading — already in `BrowserWorkflow.astro`, do not regress.
5. **Edge cases to keep passing:** 32-bit + footer (this fixture), 24-bit opaque, RLE rejection, color-mapped rejection, >4096 px or >12.5 MP rejection, 16 MB cap, transparency intact in output (alpha 0 regions stay 0).

## Acceptance checklist

- [ ] `red-and-transparent.tga` converts and downloads as `red-and-transparent.webp` (WebP, 48×24) with transparent regions intact (alpha 0)
- [ ] 24-bit opaque TGA converts; output opens in current Chrome/Safari/Firefox/Edge
- [ ] RLE-compressed TGA shows a clear validation error (ideally the targeted RLE hint if implemented)
- [ ] Oversize inputs (>16 MB, >4096 px side, >12.5 MP) show the correct limit error, no Download link appears
- [ ] Convert button stays disabled until a valid file is staged; errors use `role="alert"`, progress uses `role="status"`
- [ ] `Upload again` resets the workspace; `Share privately` flow unchanged
- [ ] No upload leaves the device (offline-capable after first load); metadata stripped

## Evidence and blockers

- Raw captures saved under `.scratch/workflow-audits/tga-to-webp/`:
  - `competitor-landing-html.html` (CloudConvert `/tga-to-webp`, HTTP 200, ~50 KB)
  - `ours-public-html.html` (`/image-tools/tga-to-webp/`, HTTP 200, ~279 KB)
  - `ours-app-html.html` (`/app/tga-to-webp/`, HTTP 200, ~156 KB)
- Screenshots: **none taken** — no browser is attached to this session (`browser.not_attached`; the in-app Chromium only connects via the OpenCode desktop app), and no Playwright browsers are installed (`~/.cache/ms-playwright/` absent), so tab screenshots, file-picker upload, on-page conversion, and result/download captures were impossible.
- Competitor download observed: **no** (blocked — upload requires an interactive browser; guest quota/paywall behaviour unverified and not claimed).
- Competitor configure/processing/result/reset/error steps: **blocked** (same reason); only the landing page is evidenced. The audit describes nothing beyond what was fetched.
- Our live upload/convert/download: **blocked** (same reason); our workflow section is evidenced by fetched rendered HTML (both routes, HTTP 200) plus source (`definition.ts`, `processor.ts`, `process-image.ts`, `image-codecs.ts`, `BrowserWorkflow.astro`, `conversion-marketing.ts`) and fixture byte-analysis (header + footer verified above).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing (no conversion was run, so no quota wall was encountered). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
