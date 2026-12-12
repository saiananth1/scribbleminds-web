# Workflow audit — Compress Image (`compress-image`)

- Slug: `compress-image`
- Tool: Compress Image (image editing)
- Category: image editing (target-byte-size compression)
- Scribbleminds public route: `/image-tools/compress-image/`
- Scribbleminds app route: `/app/compress-image/`
- Competitor: CloudConvert
- Competitor URLs actually fetched (static fetch, 2026-12-10):
  - `https://cloudconvert.com/image-converter` (catalog hub)
  - `https://cloudconvert.com/compress-jpg` (closest per-format compress page)
  - `https://cloudconvert.com/compress-png` (closest per-format compress page)
  - `https://cloudconvert.com/png-to-jpg` and `https://cloudconvert.com/jpg-converter` (conversion-options wording check)
  - `https://cloudconvert.com/docs/operations/optimize-files` (optimize-task docs)
  - `https://cloudconvert.com/pricing` (free-tier / credit context)
- 1:1 equivalent: **no exact equivalent exists.** CloudConvert splits compression by format (`/compress-jpg`, `/compress-png`) and separately offers per-conversion quality / resolution / file-size options on its generic image-converter pages. There is no single CloudConvert “compress any image to an exact byte ceiling with JPG/WebP choice + optional downscale” page. This audit therefore uses `/compress-jpg` + `/compress-png` as the primary pattern and `/image-converter` + `/png-to-jpg` for the options pattern.
- Fixture assigned: `tests/fixtures/image-tools/scene.png` (120×80 photo-like, 361 bytes) as primary; `tests/fixtures/red-and-transparent.png` (48×24, 109 bytes, left half red / right half transparent) for transparency behaviour. The brief also names a `red-and-transparent` transparency sample; the repo has it at `tests/fixtures/red-and-transparent.png` (root fixtures) plus BMP/ICO/TGA variants under `tests/fixtures/image-tools/`.
- Access state: guest / not logged in. No credentials used or recorded. No payment made.
- Date of audit: 2026-12-10.
- Browser state: **blocked — no attached browser.** `tools.browser.tabs.list` returned `connected:false` (“No browser is attached to this session”). Interactive upload / configure / Convert / Download walkthroughs on either site could not be performed by this subagent. Competitor interactive behaviour below is therefore marked as observed-via-static-fetch vs. not-verified, and Scribbleminds behaviour is reconstructed from fetched rendered copy plus source (`src/tools/definitions/compress-image/definition.ts`, `src/tools/image/edit-tools.ts`, `src/tools/image/image-edits.ts`, `src/tools/image/image-worker.ts`, `src/tools/image/process-image.ts`, `src/tools/image/formats.ts`, `src/tools/image/image-tool.ts`) plus Playwright specs (`tests/image-tools.spec.ts`). Nothing is invented beyond what those sources state.

## Competitor workflow, step by step (CloudConvert)

All wording below is paraphrased; only short control labels are quoted verbatim.

### 1. Landing / upload screen

- `/image-converter` presents a format-pair selector (“ANY to ANY”) and a large dropzone reading approximately “Select your file … or drop your file here” with a “Select File” button. Supporting copy says the service converts image files online, names PNG / JPG / GIF / WEBP / HEIC as examples, and notes that options can control resolution, quality, and file size.
- `/compress-jpg` presents a same-format pair (“JPG Compress JPG”) with the same dropzone pattern. Supporting copy says the JPG tool shrinks JPEG files substantially (paraphrased: roughly up to three-quarters smaller) while keeping acceptable visual quality.
- `/compress-png` presents (“PNG Compress PNG”) with the same dropzone pattern. Supporting copy says the PNG tool shrinks PNG files substantially (paraphrased: roughly up to ~70% smaller), keeps alpha transparency, and stays browser-compatible.
- Below the dropzone each page lists format explainers and sibling-converter links (e.g. JPG→AVIF/BMP/EPS/GIF/ICO/PDF/PNG/…, PNG→JPG, etc.). No byte-ceiling field, quality slider, width/height field, or file-list is visible in the static fetch; those controls render only after a file is chosen in the interactive app, which could not be driven here.

### 2. Configure screen (expected, not interactively verified)

- Not capturable with static fetch: CloudConvert’s per-file convert dialog (format choice, wrench/options panel) requires JavaScript + upload. Public copy consistently states conversions expose options for resolution, quality, and file size.
- API docs (`/docs/operations/optimize-files`) describe the server-side counterpart as an `optimize` job with an `input_format` (pdf/png/jpg covered on that page) plus engine/filename/timeout parameters; format-specific quality knobs are exposed as dynamic operation options via the operations API rather than as static page text. This confirms CloudConvert treats JPG/PNG compression as server-side optimize operations, in contrast to Scribbleminds’ client-side encoder search.
- iLoveIMG / ImageResizer note (brief, per assignment): the repo’s own source map (`docs/research/tool-sources.md`) lists iLoveIMG + ImageResizer as the secondary benchmark for the image-editing suite (resize, bulk resize, crop, compress, watermark, background removal, upscale) and CloudConvert as secondary reference there. No separate iLoveIMG walkthrough was performed for this audit; the relevant pattern carried over is “target-size / quality-driven compression” alongside resize presets.

### 3. Processing state

- Not observed (browser blocked). Expected pattern from CloudConvert’s converter family is an upload progress → queued/converting indicator → result row, but no processing screenshot, timing, or progress text was captured in this audit.

### 4. Result screen

- Not observed (browser blocked). Expected pattern is a per-file result row with preview/filename and download affordance, but no result copy, byte readout, dimension readout, or preview behaviour was verified here.

### 5. Download behaviour

- **Competitor download observed: no.** No file was uploaded and no Download was clicked (browser blocked; no credentials; no payment).
- Filename / format / size / prompts: not verified. Nothing is claimed about the downloaded filename, byte count, ZIP-vs-single behaviour, or overwrite prompts.
- Share / Print / Continue actions: not verified on the competitor for this tool.
- Sign-in / credit wall: not hit interactively. Static pricing text only: free tier is framed as daily conversions for personal/testing use with no card required (paraphrased; exact credit counts live on `/pricing` and change over time). Whether a single JPG/PNG compress triggers a sign-in or credit prompt was **not** verified and must be treated as unverified, not as a requirement.

### 6. Reset / add-more / start-over

- Not verified. The static pages show only the initial dropzone; post-upload “add more files / start over / remove file” controls were not reachable without the interactive session.

## Control inventory

### CloudConvert (from static fetch; interactive options unverified)

| Control | Type (as fetched) | Default / options | What happens (verified?) |
| --- | --- | --- | --- |
| Source→target pair selector (`ANY to ANY`, `JPG Compress JPG`, `PNG Compress PNG`) | format pickers | ANY/ANY; JPG/JPG; PNG/PNG | Navigates to the per-format converter page. Verified at link level only. |
| Dropzone + “Select File” | file picker / drag-drop | — | Opens OS file picker / accepts drop. Picker itself not driven (blocked). |
| Post-upload options (“resolution, quality and file size”) | options panel (JS-only) | unknown | **Not verified** — copy promises such options exist; exact labels, ranges, and defaults unknown. |
| Convert / Compress action | button (JS-only) | unknown | **Not verified.** |
| Result Download | link/button (JS-only) | unknown | **Not verified.** |
| Sibling converter links (e.g. “JPG to AVIF”, “PNG to JPG”) | links | — | Navigate to sibling converters. Verified at link level only. |

No quality slider value, width/height field, byte-ceiling field, watermark/crop/rotate control, or transparency toggle was visible in the static compress pages. Do not treat the absence of those controls in static HTML as proof they are absent interactively.

### Scribbleminds (from fetched copy + source + specs)

| Control | Type | Default / options | What happens (source-backed) |
| --- | --- | --- | --- |
| Dropzone “Choose image” / “or drag files here” | file input + drag-drop | 1 file; JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA; 16 MB per file | Opens picker; invalid content → “This file could not be read as a supported image…” (`imageMessages.invalid`). Oversize dimensions/frames → dimension-limit message; animated PNG/AVIF/HEIC sequences → sequence message. |
| “Maximum bytes” | number field (`bytes`, min 1, max 16,777,216) | initial 250,000 | Integer validation; non-integer/out-of-range → settings error (“Check the image settings and try again.”). Drives binary search between quality 5–94 in the chosen output. |
| “Output format” | select (`output`: `jpg` / `webp`) | initial `jpg` | `jpg`: lossy, transparent pixels composited on white. `webp`: lossy with alpha preserved. |
| “Allow smaller dimensions” | checkbox (`downscale`) | unchecked; hint “Only used when reducing quality cannot meet the ceiling.” | Off: quality-only search; if quality 5 still exceeds ceiling → `unreachable` alert (“The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.”). On: progressively scales to 70% per pass (Lanczos) down to 1×1, re-running the quality search; ultimate failure → `unreachableSmall`. |
| “Compress image” | action button | — | Runs local Web Worker (Magick WASM); 35 s timeout → timeout message; worker failure → worker message. |
| Result preview + “N bytes” + WxH readout | preview image + text | — | Shows finished-image preview, exact output byte count (e.g. “241,812 bytes” per FAQ example pattern; specs assert exact `bytes.length` text), and width×height. Specs confirm `scene-compress.jpg` shrinks below the ceiling and below 120 px wide when downscale is on. |
| “Download image `<base>-compress.jpg\|.webp`” | download link | e.g. `red-and-transparent-compress.jpg`, `scene-compress.jpg`; dedupes with `-2` suffix | Downloads the encoded blob (`exactSize` result). Verified in `tests/image-tools.spec.ts` (JPEG magic `FF D8 FF`, `bytes.length ≤ ceiling`). |
| “Share privately” | share dialog | expiring link, one verified email, ≤10 MB | Uploads **only** the finished result when the user opts in; source images otherwise never leave the device. |
| Post-result re-run / replace file | same workspace | — | Re-entering bytes/format/checkbox and re-running, or choosing a new file, repeats the pipeline; unreachable ceilings keep the existing download hidden and show `role=alert`. Exact “start over” button label not asserted in specs — treat reset-button wording as unverified. |

Limits line (workspace): JPG/WebP compression can reduce quality; JPG fills transparency with white; WebP keeps transparency; unreachable ceiling shows an error; plus global image limits (4,096 px/side, 12.5 MP, animations ≤48 frames / 12 M frame pixels; edits use first displayed frame/page; 8-bit sRGB export; metadata stripped; EXIF orientation applied).

## Errors / limits behaviour

### Competitor (static only)

- No error or limit text is present in the fetched compress/converter HTML beyond the quality-preservation marketing claims. File-size caps, dimension caps, animation handling, transparency handling (except PNG alpha preservation claim), timeout, and credit-exhaustion behaviour were **not** observed. Mark all of these blocked/unverified.

### Ours (source + specs, high confidence)

- Unreadable / wrong-format file → `invalid` alert; retry by choosing another file (spec: mislabeled JPG-as-PNG → “could not be read”; APNG → sequence-disclosure rejection; oversize 4097 px → dimension-limit alert; download link hidden on failure).
- Byte ceiling unreachable without downscale (e.g. 750-byte ceiling on the 109-byte PNG still succeeds; 10-byte ceiling fails) → `unreachable` alert, no download link.
- Byte ceiling unreachable even with downscale → `unreachableSmall` alert (“…with smaller dimensions. Increase the ceiling or try a different output format.”).
- Non-integer / out-of-range bytes → `settings` alert.
- Encode failure → `encode` alert; 35 s worker timeout → `timeout` alert; WASM init failure → `worker` alert.
- Transparency: JPG output composites alpha on white (spec asserts white pixel for JPG); WebP output preserves alpha.
- Animation / multi-page: first displayed GIF/WebP frame or first TIFF page only; still PNG/AVIF/HEIC sequences rejected with guidance.
- Input caps: 1 file, 16 MiB/file; 4,096 px per side; 12.5 MP; animated ≤48 frames / 12 M combined frame px; background-removal 4 MP cap does not apply here; batch 48 MB cap does not apply (single-file tool).
- Privacy: decode/downscale/encode run in a page Web Worker; GPS/camera tags stripped; no upload unless Share is used (spec asserts no unexpected file/derived-data network requests on the photo-editor path; same worker architecture serves compress).

## Our current workflow (Scribbleminds, reconstructed without interactive run)

1. Land on `/image-tools/compress-image/` (editorial + dropzone) or work in `/app/compress-image/` (workspace shell: rail, slim header, dropzone, “Supported files and limits”).
2. Choose image (button or drag-drop). Preview of the original appears (photo preview path).
3. Set “Maximum bytes” (default 250,000), pick JPG/WebP, optionally check “Allow smaller dimensions”.
4. Click “Compress image”. Worker binary-searches quality 5→94 (highest quality whose size ≤ ceiling wins); with downscale on, each failed pass scales dimensions ×0.70 and retries.
5. Verify exact byte count, WxH, and visual preview; Download (`*-compress.jpg|.webp`) or Share privately.
6. Adjust ceiling/format/checkbox and re-run, or pick a new file, on failure (`role=alert` explains the fix).

Marketing/FAQ copy on the public page additionally promises: exact-ceiling binary search, smart dimension scaling, JPG-compat vs WebP-alpha guidance, on-device WASM privacy with EXIF bake + metadata strip, cross-browser/device support, and exact-bytes verification before upload elsewhere.

## Gap analysis

### P0 (missing / broken) — none proven, two must-verify-before-build

- P0-verify-1: interactive end-to-end (upload scene.png → 250,000 default → Compress → byte-accurate download; 10-byte ceiling → `unreachable` alert with no download; downscale path on tight ceiling) is covered by Playwright specs but was **not** re-executed in this audit (no browser). Do not call the flow “manually verified.”
- P0-verify-2: competitor post-upload options and download gating are entirely unverified; do not scope “parity” items (e.g. credit wall, ZIP packaging, filename scheme) as requirements.

### P1 (usability deltas worth considering)

1. No manual quality control — ours exposes only the byte ceiling; CloudConvert’s framing is quality/resolution/file-size options. A user who wants “quality 80%” or “width 1600 px” rather than “≤250,000 bytes” has no direct path except downscale-on + ceiling guessing. (Counterpoint: byte-ceiling is the documented differentiator; keep it primary.)
2. No PNG (lossless) output — CloudConvert offers PNG compression preserving transparency losslessly; ours outputs only JPG/WebP. A PNG-source user wanting a smaller PNG must leave this tool.
3. No per-run savings readout in specs (before→after bytes / % saved) — result shows absolute bytes + dimensions; competitor-style “saved X%” confirmation is absent.
4. Transparency consequence is silent until output — JPG-on-transparent composites on white with no pre-run warning; the limit line discloses it but the workspace does not preview the white matte before download.
5. Tight-ceiling discoverability — the difference between “quality-only failed, check the box” and “still unreachable, raise ceiling / switch format” rests on two similar alert strings; first-run users may not notice the checkbox hint.
6. Single-file only — batch compression requires leaving for bulk-resize (which is resize, not byte-targeted). CloudConvert’s queue/add-more pattern (unverified here) may support multi-file compress; ours has no in-tool queue.

### P2 (polish)

1. No side-by-side / before-after preview or zoom; single finished-image preview only.
2. No quality-used disclosure (which quality 5–94 won) for reproducibility.
3. No dimension outcome preview when downscale engages (final WxH shown only after run).
4. No “copy byte count” or “use this file’s size as ceiling” helper for portal-form workflows.
5. Guide cross-links (Resize Image, Portal Size Guide, PNG→JPG, HEIC→JPG) live on the marketing page; the `/app/` workspace itself is spare — consider one inline “tight ceiling? read the portal guide” hint.

## Intern implementation spec (build-ready, original wording only)

Do not copy CloudConvert text, artwork, or layout. All labels below are Scribbleminds’ existing strings or new original suggestions.

### Screens / states to build or keep

1. **Landing (`/image-tools/compress-image/`)** — keep: dropzone (“Choose image / or drag files here”), format/limit line, marketing features, 4-step how-to, FAQs, related tools. No change required by this audit.
2. **Workspace pre-upload (`/app/compress-image/`)** — keep: header “Compress image”, “Supported files and limits”, source-image dropzone, three controls in order (Maximum bytes → Output format → Allow smaller dimensions), primary button “Compress image”, privacy/processing note. Preserve defaults: 250,000 / JPG / unchecked.
3. **Workspace post-upload, pre-run** — keep original-image preview with accessible name pattern “Preview of the original image”. Keep control values editable after file selection.
4. **Processing** — keep: disabled run button + “This tool processes files on your device.”-style busy indication; worker timeout 35 s surfaces the timeout alert. Do not add fake progress percentages; the binary search + downscale passes have non-deterministic counts.
5. **Result** — keep and verify: finished-image preview (“Preview of the finished image”), exact line “`<n>` bytes” (exact integer, `bytes.length`), “`<w>` × `<h>` px” dimensions, Download link named `Download image <base>-compress.<jpg|webp>`, Share-privately entry. Suggested original microcopy additions (optional, keep short):
   - Under bytes: “Meets a ceiling of `<ceiling>` bytes.” / over-ceiling (should be impossible): “Over your ceiling by `<n>` bytes — raise the ceiling or turn on smaller dimensions.”
   - Downscale-engaged note: “Smaller dimensions were used to meet your ceiling. Final size `<w>` × `<h>` px.”
   - Transparency note (JPG + transparent source only): “Transparent areas were placed on white for JPG.”
6. **Error alerts (`role=alert`)** — keep existing strings verbatim:
   - Unreadable: existing `invalid` text. Dimension/frame breach: existing `dimensions` text. Sequence: existing `sequence` text. Encode: existing `encode` text. Settings: existing `settings` text. Timeout/worker: existing texts. Unreachable: “The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.” Ultimate: “…with smaller dimensions. Increase the ceiling or try a different output format.” Hide the Download link whenever an alert is shown.

### Suggested original wording (do not lift competitor copy)

- Field hints (keep-or-adopt): Maximum bytes hint: “Enter the exact limit from your form, e.g. 250000 for ~250 KB.” Output hint: “JPG works almost everywhere; WebP keeps transparency.” Checkbox hint (existing): “Only used when reducing quality cannot meet the ceiling.”
- Result confirmation: “Your image fits: `<n>` bytes (ceiling `<c>` bytes), `<w>` × `<h>` px.”
- Share: keep existing share-dialog copy; no new claims.

### Responsive

- 320 px width must not horizontal-scroll (repo spec asserts `scrollWidth ≤ innerWidth` on the crop path; apply the same bar to compress): stack dropzone → fields → run button → result; full-width number/select inputs; preview scales to container; result readout wraps.
- Touch: dropzone and “Choose image” open the OS picker on tap; controls ≥44 px targets; alerts remain visible without scrolling past the run button.

### Keyboard / accessibility

- All controls natively focusable with visible focus; dropzone button operable via Enter/Space; file input reachable by Tab.
- `Maximum bytes` keeps `label` association (specs drive it via `getByLabel`); `Output format` remains a native `select`; checkbox remains a native checkbox.
- Alerts use `role=alert` and move focus or are announced on run completion; Download link name stays exactly `Download image <filename>`.
- Previews keep `alt`/accessible names “Preview of the original image” / “Preview of the finished image”.
- Respect `prefers-reduced-motion` for any spinner; do not auto-focus the Download link on completion (avoid yanking screen-reader context).

### Edge cases to handle (with expected behaviour)

1. Ceiling `1` byte (minimum valid) → almost certainly `unreachable` (or `unreachableSmall` with box checked); alert, no download. (Spec already covers `10` bytes.)
2. Ceiling `16,777,216` (maximum) → highest quality 94 output; bytes ≤ ceiling; download succeeds.
3. Non-integer / empty / `0` / negative / `>16777216` bytes → `settings` alert.
4. Transparent PNG → JPG → white matte (spec: white pixel); same source → WebP → alpha preserved (add a spec if missing).
5. Animated GIF/WebP input → first displayed frame only; still PNG sequence (APNG) → sequence rejection.
6. Multi-page TIFF → first page; 8-bit RGB/RGBA only; BMP (24/32-bit) and TGA (24/32-bit) accepted as inputs per `basicInputs`.
7. 4096×4096 / 12.5 MP boundary and 48-frame / 12 M animation-px boundary → dimension alert path (mirror existing conversion spec).
8. Downscale loop: tight ceiling (e.g. 400 bytes on scene.png) without box → `unreachable`; with box → success with width < original and bytes ≤ ceiling and exact-bytes text visible (existing spec).
9. Duplicate filenames across re-runs → `-2` suffix dedupe (processor logic).
10. Share flow must never upload the source; only the finished blob, ≤10 MB, to a verified-email-gated expiring link.

## Acceptance checklist

- [ ] scene.png (120×80) with default 250,000 / JPG downloads `scene-compress.jpg` with bytes ≤ ceiling and correct JPEG magic; result shows exact bytes + WxH + preview.
- [ ] Same fixture with ceiling `400` and box unchecked → `unreachable` alert, no Download link; checking the box → download with bytes ≤ 400 and width < 120.
- [ ] red-and-transparent.png → JPG composites transparency on white; → WebP preserves alpha.
- [ ] Ceilings `10` and `1` → `unreachable` (or `unreachableSmall` with box on at 1×1 floor); ceilings `750` succeeds per existing spec; `16777216` succeeds at top quality.
- [ ] Invalid (mislabeled bytes), oversize-dimension, and APNG-sequence inputs each show their documented alert with no Download link.
- [ ] Non-integer/out-of-range bytes shows the settings alert.
- [ ] Download filenames match `<base>-compress.<jpg|webp>` (deduped), and Share remains opt-in only.
- [ ] 320 px viewport: no horizontal scroll from dropzone through result; keyboard-only run → alert/download announced via `role=alert` + named link.
- [ ] No unexpected file/derived-data network requests during select → preview → run → download (mirror `photo-editor` privacy spec).

## Evidence and blockers

- Evidence used: fetched rendered copy of `/image-tools/compress-image/` and `/app/compress-image/` (dev server `127.0.0.1:4321` live); fetched CloudConvert pages listed in header; `src/tools/definitions/compress-image/definition.ts` (all marketing/FAQ/how-to copy); `src/tools/image/edit-tools.ts:32-45` (field defs: bytes 1–16777216 default 250000; output jpg/webp default jpg; downscale checkbox); `src/tools/image/image-edits.ts:39-67` (binary search 5–94, 0.70 downscale loop, `unreachable`/`unreachableSmall`); `src/tools/image/image-worker.ts` + `process-image.ts` (local worker, 35 s timeout, `*-compress` naming, `exactSize`); `src/tools/image/formats.ts` (inputs, 16 MiB, 4096/12.5 MP/48-frame caps); `src/tools/image/image-tool.ts` (message strings); `tests/image-tools.spec.ts:34-47, 367-378` (byte-ceiling + unreachable + downscale specs with `red-and-transparent.png` and `scene.png`).
- Fixture sizes at audit time: `tests/fixtures/image-tools/scene.png` 361 bytes (120×80); `tests/fixtures/red-and-transparent.png` 109 bytes (48×24).
- Screenshots: **0 taken.** `.scratch/workflow-audits/compress-image/` was created but no captures exist — the in-app browser was not attached (`connected:false`), and Playwright browsers are not installed in this environment, so neither the scripted screenshot path nor the interactive upload path could run. Required captures for a follow-up pass: competitor landing, competitor post-upload options, competitor processing, competitor result/download; ours landing, app pre-upload, post-upload configured, processing, result with byte readout, error alert.
- Competitor download observed: **no** (blocked as above; no signup, credit, or paywall wall was reached or tested).
- Other blockers: (1) no browser attachment — all competitor interactive steps unverified; (2) CloudConvert has no single byte-ceiling page, so “parity” must be defined against two per-format pages + the generic options promise, not a 1:1 flow; (3) Playwright suite not re-run here — our-workflow claims rest on source + existing specs, not a fresh execution.
- Files written: `docs/research/workflow-audits/compress-image.md` (this file). Screenshot dir: `.scratch/workflow-audits/compress-image/` (empty).

## Report

- File written: `docs/research/workflow-audits/compress-image.md`
- Screenshots taken: 0 (browser not attached; dir `.scratch/workflow-audits/compress-image/` created empty)
- Competitor download observed: no (blocked — no attached browser; no credentials used; no payment made)
- Blockers: in-app browser unavailable (`connected:false`); CloudConvert exposes no 1:1 exact-byte-ceiling page (used `/compress-jpg` + `/compress-png` + `/image-converter` instead); interactive competitor upload/configure/processing/download and our live re-verification not performed — audit is source-plus-static-fetch based.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.

## SEO/content pass — live search and measured tool evidence (2026-12-13)

Scope: `src/tools/definitions/compress-image/definition.ts` only (per-tool SEO metadata, worked example, JPG/WebP comparison, field hint, and visible FAQs through the shared marketing components). No route, shared component, or processor change. All copy is original; competitor pages were used only to learn what users ask (KB limits, whether resizing happens, JPG vs WebP) and Google guidance for accuracy/originality — no competitor text was copied.

### Search adapter, queries, opened URLs, Google availability

- Adapter used: the harness `websearch` tool (English queries) for discovery, plus `webfetch` to open result pages. The exact provider behind `websearch` is not exposed to this session, so results are recorded by query and URL below rather than attributed to a named engine.
- Google availability: **direct Google Search was not usable.** (1) In-app browser `tabs.list` returned `connected:false` ("No browser is attached to this session"), so no live Google page could be driven. (2) `webfetch` of `https://www.google.com/search?q=compress+image+to+specific+KB+limit+JPEG+vs+WebP&hl=en` returned only a "having trouble accessing Google Search" interstitial with no results. Google-indexed facts below therefore come from the `websearch` adapter results and from directly opened Google Search Central / Google Developers pages.
- Queries run (English): `compress image to specific KB size limit online tool bytes`; `Google Search Central helpful content scaled content abuse guidance tool pages`; `JPEG vs WebP smaller file transparency compatibility upload form`.
- Pages actually opened with `webfetch`:
  - `https://developers.google.com/search/docs/essentials/spam-policies` — hidden text, scaled content abuse, misleading functionality (basis for removing boilerplate hype and keeping only tool-true, original copy).
  - `https://developers.google.com/search/docs/fundamentals/using-gen-ai-content` — fact-check metadata and body copy before publishing (basis for the measured-example and verbatim-error-message approach).
  - `https://developers.google.com/speed/webp` — lossy WebP 25–34% smaller than comparable JPEG at equivalent SSIM; lossy WebP supports transparency (basis for the JPG-vs-WebP FAQ wording, hedged as "often").
  - `https://indemandtools.com/tools/compress-image-to-kb` — user intent model: forms saying "under 50 KB", quality binary search, scaling down only if needed, and the 1 KB = 1,000 vs 1,024 ambiguity (basis for the KB→bytes FAQ: enter the smaller byte count to pass either).
  - `https://ezdone.io/image/tools/size-target` — intent model: highest quality that fits, dimensions kept, below-floor targets must not silently overshoot (basis for the unreachable-ceiling recovery FAQ).
  - `https://tweakee.com/tools/image/compress-to-size` — intent model: JPG opens everywhere, WebP smaller with transparency, JPG whites transparency, lower quality first then step-down scaling (used only as a checklist of questions to answer truthfully from our own code, not as copy source).

### Measured behaviour (normal tool, dev server Chromium, synthetic fixtures)

Fixtures: generated 800×600 noisy-gradient PNG (1,338,505 bytes) and 800×600 JPEG (302,988 bytes, EXIF orientation 6), plus repo fixtures `scene.png` (120×80) and `red-and-transparent.png` (48×24). Downloads were inspected independently with `sharp` (format, dimensions, pixels, EXIF) after driving `/image-tools/compress-image/` and `/app/compress-image/` as a guest.

- Specific ceiling, quality-only: 800×600 PNG, Maximum bytes 100000, JPG, downscale off → `photo-noise-compress.jpg`, **99,361 bytes ≤ 100,000**, dimensions unchanged (800×600), JPEG magic `FF D8 FF`, result row shows "99,361 bytes" (comma-formatted exact count). This measured pair is the worked example on the page.
- Resizing fallback: same PNG at 1000 and 2000 bytes with downscale off → unreachable alert, no download; with downscale on at 1000 bytes → **973 bytes at 274×206** (three 70% passes: 800→560→392→274). `scene.png` at 400 bytes: off → alert; on → 394 bytes at 41×27, on both public and app routes.
- Impossible targets: 10 bytes and 1 byte → "The encoder could not reach this byte ceiling…" (downscale off) and "…with smaller dimensions. Increase the ceiling or try a different output format." (downscale on, at the 1×1 floor), with no download link in either case.
- Formats / alpha: `red-and-transparent.png` at 750 bytes → JPG 321 bytes, transparent half becomes white `[255,255,255,255]`; WebP 150 bytes, transparent half stays alpha 0. Photo-noise at 100,000 bytes as WebP → 97,482 bytes, 800×600.
- Metadata / orientation: EXIF-orientation-6 JPEG (800×600 stored) at 250,000 bytes → 238,771 bytes at **600×800** (orientation baked in), output EXIF length 0 and orientation absent (camera/location metadata stripped).
- 320 px: no horizontal scroll on public or app route at 320×680 with a file loaded (`scrollWidth == innerWidth`, Maximum bytes visible).
- Build output: `dist/client/image-tools/compress-image/index.html` is indexable and carries the new title/meta, worked example, KB FAQ, bytes hint, and FAQPage JSON-LD; `dist/client/app/compress-image/index.html` is `noindex`, carries the hint and controls, and no marketing sections.
- Regression: `npm run check` passes (2 pre-existing hints in an unrelated suite file); existing Playwright compress tests pass on desktop Chromium and mobile WebKit (byte-ceiling/unreachable and downscale tests in `tests/image-tools.spec.ts`), as do the layout tests that pin this page's trust-bullet count, FAQ accordion, and JSON-LD (`tests/ui-smallpdf-layout.spec.ts`).
