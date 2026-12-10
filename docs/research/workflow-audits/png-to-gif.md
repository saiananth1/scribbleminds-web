# Workflow audit — Convert PNG to GIF

- Slug: `png-to-gif`
- Category: image conversion pair (PNG → GIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/png-to-gif/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/png-to-gif/
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/png-to-gif (live, no redirect needed)
- Fixture used: `tests/fixtures/red-and-transparent.png` (48×24 px, left half opaque red, right half fully transparent)
- Access state: guest (not signed in) on both sites
- Date of audit: 2026-12-10

## Competitor workflow, step by step

### 1. Landing / upload screen
- Hero states the converter name (PNG to GIF) plus a one-line summary: online image conversion supporting PNG/JPG/GIF/WebP/HEIC, with options for resolution, quality and file size (paraphrased).
- Two format cards let the user change the input (PNG) and output (GIF) formats; a swap control between them is present but disabled for a fixed pair.
- Central dropzone: heading paraphrased as "Select your file to convert", subtext "or drop your file here", primary button "Select File" with a split-button chevron ("Select file source") for non-local sources. A hidden `input[type=file]` (multiple) backs it.
- Below: two explainer cards, one per format (PNG "Portable Network Graphic", GIF "Graphics Interchange Format"), each with a 2–3 sentence format description and a link to that format's hub page ("PNG Converter", "GIF Converter").
- Header: logo, Tools, API, Pricing, Sign in, Sign up, dark-mode toggle, menu. Footer: Company/Resources/Legal/Contact link groups, "© 2026 Lunaweb GmbH", "Made in Munich, Germany".

### 2. After upload (file staged, not yet converted)
Upload of the 109-byte fixture succeeded as guest. Observed row: file chip showing `red-and-transparent.png`, `109 B · PNG Image`, the PNG → GIF format pickers, an `Options` button, `Convert with AI`, `Add more files`, a source chevron, and a primary `Convert` button. Status text reads (paraphrased) "1 file ready to convert".

### 3. Configure screen (Options dialog)
Clicking `Options` opens a dialog with exactly two groups (defaults = untouched/blank):
- **Resolution**: `Width` (number input, px, "Output width in pixels") and `Height` (number input, px, "Output height in pixels"). Both empty = keep source dimensions.
- **Image**: `Strip` toggle (`Yes` / `No` buttons) — "Remove any metadata such as EXIF data".
- Dialog actions: `Apply`, plus a `Close` (X) button. No quality slider, no palette/dither/color-count control, no file-size target for this pair.

### 4. Processing state
Clicking `Convert` as guest did **not** start a conversion. The page immediately shows a credit wall (see § Download behaviour). No progress bar or per-file status was observable for this pair in guest state. (Screenshot `competitor-processing.png` captures the wall.)

### 5. Result screen
Blocked — no result screen, file list, preview, or output row was reachable as guest (see blocker). Controls that would normally appear (Download per file) could not be observed for this pair.

### 6. Download behaviour
- **Observed: NO download.** After clicking `Convert`, the page shows (paraphrased) "Conversion credits exceeded — Your daily limit of 10 conversion credits [exceeded]" with links paraphrased as "buy credits" / "Buy credits" pointing to `https://cloudconvert.com/pricing`.
- Filename format, output size prompt, ZIP-vs-single behaviour, and Share/Print/Continue actions: **not verifiable** (blocked before conversion). Do not treat any assumed CloudConvert download behaviour as a requirement.

### 7. Reset / add-more / start-over behaviour
- `Add more files` button is visible next to the staged file (multi-file batch supported, not exercised — blocked at Convert).
- Input/output format buttons ("Input format: PNG. Click to change.", "Output format: GIF. Click to change.") allow re-pointing the pair without leaving the page.
- No reset/try-again state was reachable because conversion never started.

### 8. Error and limit behaviour (competitor)
- Only error observed: the guest credit wall above. It appeared even for a 109-byte file, so it is an account/quota gate, not a file-size gate.
- Published free-tier framing on the page: conversion runs against a daily credit allowance; exceeding it requires purchase or sign-up. Exact quota text beyond the paraphrase above was not recorded.
- Invalid-file, oversize, and APNG-specific handling on CloudConvert: **not exercised** (would cost credits / require an account). Not a requirement.

## Control inventory

### Competitor (`/png-to-gif`, guest)
| Label | Type | Default / options | What happens when used |
| --- | --- | --- | --- |
| Select File | button | — | Opens file picker (also drag & drop onto zone) |
| Select file source | split-button chevron | — | Opens alternate source menu (not expanded; would start a billed job, so left unclicked beyond noting presence) |
| PNG (input card) | button | fixed to PNG | Opens input-format picker ("Click to change") |
| GIF (output card) | button | fixed to GIF | Opens output-format picker ("Click to change") |
| Swap operation | button | disabled | Disabled for this fixed pair |
| Options | button | — | Opens converter-options dialog (see §3) |
| Width / Height | number inputs | empty (= source size) | Output width/height in px |
| Strip Yes / No | toggle buttons | (not changed) | Whether to remove metadata such as EXIF |
| Apply | button (dialog) | — | Saves option choices |
| Close (X) | button (dialog) | — | Dismisses options dialog |
| Convert | button | — | Guest: shows credit wall, no conversion starts |
| Convert with AI | button | — | Not clicked (AI path out of scope for parity) |
| Add more files | button | — | Batch staging (not exercised — blocked at Convert) |
| Sign in / Sign up | links | — | To `/login`, `/register` (not used; no credentials per rules) |
| buy credits / Buy credits | links | — | To `/pricing` (shown on credit wall) |

### Ours (public + `/app/`, identical workflow component)
| Label | Type | Default / options | What happens when used |
| --- | --- | --- | --- |
| Choose PNG | button | — | Opens file picker; `accept=".png,image/png"` |
| or drag files here | dropzone text | — | Dropping a `.png` stages it |
| file input | `input[type=file]` | single file only | Staged file shown as e.g. `red-and-transparent.png · 109 B` with `Clear selection` |
| Clear selection | button | — | Removes staged file |
| Upload again | button | — | Re-opens picker after a file is staged |
| Convert PNG to GIF | submit button | enabled once a file is staged | Runs local WASM conversion; on success shows result panel |
| Fit / − / + (zoom) | preview controls | Fit | Zooms the staged-image preview |
| Download image | link (result) | `red-and-transparent.gif` | Downloads converted GIF |
| Share privately | button (result) | — | Opens expiring-link dialog (email + expiry select 24h–3mo, "Upload and create link") |
| Reset tool | header button | — | Clears workspace state |
| result meta line | text | — | `red-and-transparent.gif · 112 B · 48 × 24 px` |
| status line | text | — | "Your image is ready to download." |
| Supported files and limits | text | — | "PNG (.png) · 1 file · 16 MB per file" |

## Our current workflow
1. Land on public (marketing + tool) or `/app/` (tool only) page; heading "Convert PNG to GIF"; limits line caps input at 1 × `.png`, 16 MB.
2. Stage fixture via picker (or drag & drop): file chip `red-and-transparent.png · 109 B` appears; preview renders with checkerboard behind the transparent half.
3. Click `Convert PNG to GIF`: near-instant local conversion, no settings to configure. Result panel: "Your image is ready to download.", `Your result`, meta line `red-and-transparent.gif · 112 B · 48 × 24 px`, `Download image` link + `Share privately` button.
4. Click `Download image`: verified download `red-and-transparent.gif`, 112 bytes, magic `GIF89a`, decodes to 48×24 (verified via `createImageBitmap` in-page). Transparency preserved (transparent half decodes transparent; existing `tests/image-tools.spec.ts` matrix asserts palette/alpha/dimensions for this pair via sharp).
5. Workspace notes under the tool: still-PNG-only input, 256-color/1-bit-transparency output note, 4,096 px / 12.5 MP ceiling, 8-bit sRGB + metadata-stripped export.
6. Edge cases actually run in this audit (Playwright, headless Chromium, dev server):
   - Animated PNG (`tests/fixtures/image-tools/motion-apng.png`) → conversion refused with alert "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported." No download link appears. Matches published copy (APNG rejected, never silently truncated).
   - Garbage bytes named `wrong.png` → alert "This file could not be read as a supported image. Choose a valid file in one of the listed formats." No download link appears.
   - Oversize input (e.g. > 4,096 px side) → "exceeds the dimension or frame limits" path is covered by the shared engine test suite (`png-to-webp` case exercises the same `checkDimensions` code); not re-run here.

## Gap analysis
- **P0 (missing/broken): none found.** Single-file PNG → GIF converts end-to-end as guest with correct format, dimensions, filename, and honest error states. Nothing blocks the core job.
- **P1 (usability, consider):**
  1. Single-file only ("1 file · 16 MB per file") vs competitor `Add more files` batch conversion. Bulk parity would need the batch-download pattern used by `bulk-resize-images`.
  2. No output-dimension override. Competitor Options allow Width/Height px; ours always exports at original display dimensions. Users needing an exact pixel size must chain `Resize image` manually (our marketing already cross-links it, which softens this).
  3. Metadata stripping is unconditional (always stripped, documented) vs competitor's Strip Yes/No choice. No evidence users need to keep EXIF in GIFs, so this is arguably fine as-is; listed for completeness.
- **P2 (polish):**
  1. No per-file status/progress list (irrelevant at current speed, but would matter if batch is added).
  2. Competitor shows byte size of the staged input (`109 B · PNG Image`); ours shows name + bytes in the chip already — parity here, no action.
  3. Competitor has no quality control for this pair either (palette format), so no quality-slider gap exists. Do not add one.

## Intern implementation spec
The tool already implements the required behaviour; this spec describes the current correct behaviour to preserve plus two optional, well-scoped enhancements. Do not copy competitor text, artwork, or layout — all copy below is original or already on our page.

**Preserve (do not regress):**
1. Upload state: exactly one `.png` (`accept=".png,image/png"`), 16 MB cap; chip shows `<base>.png · <bytes>`; `Clear selection` + `Upload again` both work; drag & drop stages the file.
2. Convert state: single button labelled `Convert PNG to GIF` (submit), enabled only with a staged file; runs fully client-side (ImageMagick WASM, no upload); success shows "Your image is ready to download." plus result row `<base>.gif · <bytes> · <W> × <H> px` with `Download image` link and `Share privately` button.
3. Output contract: valid GIF (`GIF89a` magic), same pixel dimensions as source, 256-color palette with 1-bit transparency (semi-transparent source pixels snap to fully clear/opaque — document, do not "fix"), filename `<source-base>.gif` (de-duplicated with `-2`, `-3` suffixes for batches).
4. Error states (exact behaviours, keep wording family consistent with `src/tools/image/image-tool.ts` messages): non-image/mislabeled file → invalid-file alert and no download; APNG (any `acTL` chunk) → sequence alert naming still-image rule; > 4,096 px side or > 12.5 MP → dimension alert; all keep the staged file so the user can pick another file.
5. Static notes under the tool must stay truthful: still-PNG-only input; 1-bit transparency; 4,096 px / 12.5 MP ceiling; 8-bit sRGB; metadata removed. Keep cross-links to `resize-image`, `png-to-jpg`, `png-to-webp`, `crop-image`, `images-to-pdf`.

**Optional enhancements (only if tasked; each independently shippable):**
1. Dimension override: two optional numeric fields (Width px, Height px, blank = source size) applied pre-encode; validate ≤ 4,096 and area ≤ 12.5 MP with the existing dimension message. (Mirrors competitor Resolution without copying its dialog.)
2. Batch input: allow multiple `.png` files up to the shared 48 MB batch cap, one result row per file, reusing the `bulk-resize-images` result-list pattern. Keep single-file route and filename rule unchanged.

**Responsive / keyboard / accessibility notes:**
- Convert button reachable by keyboard; file input labelled; `role="alert"` announces conversion errors (already the case — keep).
- Result `Download image` is a real link (keep — screen-reader and keyboard friendly).
- At 320 px width the workspace must not horizontal-scroll (shared `BrowserWorkflow` handles this; the crop-tool test guards the pattern — mirror if new fields are added).

**Edge cases to handle (already handled — keep covered):**
- APNG rejected, never first-frame-exported for this pair. Invalid/mislabeled bytes rejected. Fully transparent and fully opaque pixels round-trip; semi-transparent pixels become hard-edged (1-bit). EXIF/ICC/metadata always stripped. Oversize input rejected before encode.

## Acceptance checklist
- [ ] Upload `tests/fixtures/red-and-transparent.png` → click `Convert PNG to GIF` → `Download image` link appears with text `red-and-transparent.gif · 112 B · 48 × 24 px` (byte size may vary ±few B by encoder version; dimensions must be exact).
- [ ] Downloaded file starts with `GIF89a` and decodes to 48×24 with the left half opaque red and the right half fully transparent.
- [ ] Uploading `tests/fixtures/image-tools/motion-apng.png` → sequence alert appears, no download link is shown.
- [ ] Uploading garbage bytes as `.png` → invalid-file alert appears, no download link is shown.
- [ ] Limits line reads "PNG (.png) · 1 file · 16 MB per file"; notes mention still-PNG-only input, 256-color/1-bit output, 4,096 px / 12.5 MP ceiling, metadata removal.
- [ ] No network upload occurs during conversion (file bytes stay on device; only optional `Share privately` uploads on explicit user action).
- [ ] Public and `/app/` routes share identical conversion behaviour; `/app/` omits marketing sections.
- [ ] No login, purchase, or credit wall appears at any point in our flow.

## Evidence and blockers
- Screenshots (`.scratch/workflow-audits/png-to-gif/`):
  - `competitor-landing.png` — CloudConvert `/png-to-gif` guest landing (hero, format cards, dropzone).
  - `competitor-after-upload.png` — staged `red-and-transparent.png` (109 B) with Options/Convert controls.
  - `competitor-options.png` — Options dialog: Resolution Width/Height, Strip Yes/No, Apply.
  - `competitor-processing.png`, `competitor-result.png` — credit wall after clicking Convert (no conversion started).
  - `ours-public-landing.png`, `ours-app-landing.png` — our landing states.
  - `ours-after-upload.png` — staged fixture with preview.
  - `ours-result.png` — successful result (`red-and-transparent.gif · 112 B · 48 × 24 px`, Download + Share).
  - `ours-edge-apng.png`, `ours-edge-invalid.png` — APNG and invalid-file alerts.
  - `download-meta.txt` (`filename=red-and-transparent.gif`, 112 B, `GIF89a`) and `runlog.txt` (control inventories, body text) from scripted runs.
- Competitor download observed: **no** — blocked by guest credit wall ("Conversion credits exceeded — daily limit of 10 conversion credits", links to `/pricing`). Filename/format/size prompts, ZIP behaviour, and result actions on CloudConvert are therefore **unverified**, not requirements.
- In-app (OpenCode desktop) browser was not attached in this session, so all interaction was driven via headless Chromium (Playwright 1.65.2) against the same dev server (`127.0.0.1:4321`) and the live competitor site — same observable behaviour, screenshots captured programmatically.
- No credentials used or recorded. No source code was edited; only this audit file and the `.scratch` evidence folder were written.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
