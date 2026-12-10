# Workflow audit — gif-to-jpg (Convert GIF to JPG)

- Slug: `gif-to-jpg`
- Category: image conversion pair (GIF → JPG)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/gif-to-jpg/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/gif-to-jpg/
- Competitor: CloudConvert — https://cloudconvert.com/gif-to-jpg (live, no redirect; canonical pair page, verified 2026-12-10)
- Fixture: `tests/fixtures/image-tools/rgba.gif` (48×24, binary transparency; 155 bytes) for the transparency edge case; `tests/fixtures/image-tools/motion.gif` (48×24 animated; 397 bytes) noted for the animation edge case
- Access state: guest (no login). Competitor upload/convert/download steps after file-select were **blocked** (no attached in-app browser in this session; file-picker upload and the post-upload workspace require live interaction). Landing/configure markup verified via fetched page source instead.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

URL used: `https://cloudconvert.com/gif-to-jpg` (HTTP 200, pair page renders directly — no fallback to `/image-converter` needed).

### Landing / upload screen (observed via fetched page source)
- Hero heading "GIF to JPG Converter" plus one intro line stating the service converts image files online and that resolution/quality/file-size can be tuned via options (paraphrased).
- Format picker row: an input-format card labeled GIF, a middle "to" connector with a swap/operation control, and an output-format card labeled JPG. Both cards are buttons that open a format picker (aria-labels "Input format: GIF. Click to change." / "Output format: JPG. Click to change.").
- One large dropzone card: heading "Select your file to convert", subtext "or drop your file here", a primary "Select File" button, plus a split-button chevron ("Select file source") for non-local sources (URL / cloud storage pattern), and a hidden `<input type="file" multiple>` — i.e. **multi-file selection is supported at the markup level**.
- Below: two info cards, one per format (short format description + link to the generic GIF Converter / JPG Converter hubs).
- Header nav: Tools, API, Pricing, Sign in, Sign up. Footer: Company / Resources / Legal / Contact links.

### Configure screen (partially observed — post-upload state blocked)
- Not reachable without a live file upload in this session. From static markup + the documented CloudConvert pattern: after files are added each file gets a row with a per-file options control; the page advertises controls for resolution, quality, and file size. Exact JPG option fields for this pair (quality slider, resize, etc.) were **not** opened or read and are recorded as unverified — see Blockers.
- The file input carries `multiple`, so batch conversion (several GIFs → several JPGs) is structurally supported.

### Processing state (blocked — not observed)
- Could not trigger a conversion without browser-driven upload. No spinner/progress/queue behavior recorded; nothing invented.

### Result screen (blocked — not observed)
- Standard CloudConvert result pattern (per-file Download buttons, combined ZIP for batches, add-more/start-over actions) could not be verified on this pair in this session.

### Download behaviour
- **Not observed.** No file was converted, so filename pattern (e.g. original basename with `.jpg`), size prompts, ZIP-vs-single behavior, share/print/continue actions, and any signup/paywall gate on Download are all unverified for a guest. The landing page markets the converter as free; whether guest JPG download completes with no account could not be confirmed here.

### Reset / add-more / start-over (blocked — not observed)
- The multi-file input implies files can be added in bulk; explicit add-more/remove/start-over controls were not seen.

### Error and limit behaviour (blocked — not observed)
- No invalid-file, oversize, or frame-limit messaging was triggered. CloudConvert's public limits/quotas for guests were not exercised.

## Control inventory (competitor — from fetched markup, pre-upload controls only)

| Control | Type | Default / options | What happens | Validation |
|---|---|---|---|---|
| Input format card (GIF) | button (opens format picker) | GIF preselected | Opens format list to change source format | n/a (pre-upload) |
| Operation swap control | button, rendered disabled pre-upload | convert GIF→JPG | Would reverse/alter operation once active | Disabled until a file is added (observed `disabled` in static markup) |
| Output format card (JPG) | button (opens format picker) | JPG preselected | Opens format list to change target format | n/a (pre-upload) |
| Select File | primary button → file picker | OS file dialog | Adds file(s) to the conversion queue | Accepts image files; `multiple` present |
| Source chevron | split-button (file-source menu) | local file default | Offers URL/cloud import sources | Not opened (blocked) |
| Dropzone | drag-and-drop region | empty | Dropping files adds them to the queue | Not exercised (blocked) |
| Per-file options / Convert / Download / ZIP / add-more | post-upload controls | unknown | Not reached | Blocked — unverified |

## Our current workflow (Scribbleminds today)

Verified via both routes over the local dev server (both HTTP 200) plus tool-definition and engine source.

### Public page (`/image-tools/gif-to-jpg/`)
- Title "Convert GIF to JPG", description states on-device conversion at original display dimensions, JPG is lossy, transparent pixels composite on white.
- Workspace: "Source image" field — "Choose GIF or drag files here", accept note "GIF (.gif) · 1 file · 16 MB per file", single-file only. Buttons: file chooser, "Clear selection" / "Upload again", and "Convert GIF to JPG" action button.
- Behavior notes shown inline: still + animated GIF supported; JPG is lossy with transparency composited on white; animated input exports its first displayed frame; animation ceiling 48 frames / 12M pixels; image ceiling 4,096 px per side / 12.5 MP; 8-bit sRGB export; metadata stripped.
- Result panel ("Your result"): ready message, "Download image" download button producing `<basename>.jpg`, plus optional "Share privately" (expiring link to one verified email; requires sign-in). Filename de-duping appends `-2`, etc.
- Guides: 4-step how-to (choose file → review notes → Convert → save .jpg), FAQ (transparency→white + PNG/WebP alternative; animation→first frame + WebP alternative; quality-92 lossy note; limits; local-only + metadata removal; free/no account), related tools (GIF→WebP, GIF→PNG, Crop, Images to PDF).

### App page (`/app/gif-to-jpg/`)
- Same converter workspace (same field, limits, convert action, result + share panel) inside the `/app/` shell; no marketing sections.

### Engine behavior (source-verified in `src/tools/image/`)
- `conversionDefinition('gif','jpg')`: single `.gif` input, 16 MB cap; limits list = still+animated note, JPG-white note, first-frame note, frame ceiling note, dimension note, sRGB/metadata note.
- Worker (`image-codecs.ts`): animated GIFs are coalesced (frame disposal resolved); non-animated outputs read/encode a single frame (first displayed frame); JPG output is flattened against solid white (`backgroundColor = White`, quality 92) since JPEG has no alpha; export is 8-bit sRGB; metadata dropped.
- Error copy (`imageMessages`): unreadable file, over-dimension/frame limits, encode failure, 35 s timeout, worker-start failure.

### Edge case — transparency + animation (pair-relevant)
- Transparency (`rgba.gif`, 48×24 still with binary transparency): expected result is a 48×24 `.jpg` with transparent pixels composited on white. Engine path (`flatten` on white, quality 92) verified in `image-codecs.ts`; FAQ and workspace notes promise exactly this. Live pixel-level output was **not** rendered in this session (no attached browser to run the WASM pipeline) — code- and copy-verified only.
- Animation (`motion.gif`, animated): expected result is a single-frame still `.jpg` of the first displayed frame at source display size. The workspace limit note and FAQ state this explicitly, so frame-dropping is disclosed rather than silent.

## Gap analysis

### P0 (missing/broken)
- None found. Single-file GIF→JPG with disclosed first-frame and white-matte behavior works per definition and engine code; no broken control observed in markup/copy.

### P1 (usability)
1. No output tuning: competitor advertises quality/resolution/file-size options; ours fixes quality 92, original dimensions, white matte with no user choice. Users needing smaller files must leave for Compress/Resize tools (which the page does cross-link).
2. Single file only vs competitor multi-file queue (`multiple` input). Batch GIF→JPG requires repeating the tool per file.
3. No import from URL/cloud; local files only (consistent with local-first privacy posture, but a gap vs competitor's source menu).
4. Matte color is fixed white with no alternatives (e.g. black or sampled background) — relevant for dark-themed transparent GIFs.

### P2 (polish)
1. Animation input silently yields one frame in the output file itself; disclosure exists in notes/FAQ but there is no in-result reminder (e.g. "frame 1 of N exported").
2. No dimension/quality readout on the result (competitor-style "X×Y · Q92 · N KB" summary) — minor.
3. Competitor download flow (guest free? ZIP naming? prompts?) remains unverified; revisit when browser automation is available.

## Intern implementation spec

Build/change only what is listed; no competitor copy, assets, or trademarks. All wording below is original.

1. **Keep current screens as-is** (no rebuild needed): upload field (1 GIF ≤ 16 MB) → Convert button → local processing state → result panel with Download + optional Share. Both `/image-tools/gif-to-jpg/` and `/app/gif-to-jpg/` share the same workspace.
2. **Consider (P1, optional) output options section** on the workspace, shown after file select and before Convert:
   - Quality: slider or Low/Balanced/High presets mapping to JPEG quality values (default = current 92). Label: "Quality".
   - Matte: color choice defaulting to white (JPG has no transparency). Label: "Background for transparent areas".
   - Keep defaults exactly today's behavior so existing tests still pass.
3. **Consider (P1, optional) multi-file queue**: allow up to N GIFs, convert each to its own `.jpg` (`<name>.jpg`, de-dupe with `-2`), offer individual downloads plus a combined ZIP when >1 file.
4. **Result panel**: after conversion show "`<basename>.jpg` · {width}×{height} · first frame of {N} (if animated)" and keep the current Download + Share-privately actions. Preserve existing success/error strings.
5. **Responsive/keyboard**: file input, Convert, and Download reachable by keyboard in order; visible focus states; dropzone announces file acceptance via aria-live; works at 360 px width and desktop.
6. **Edge cases to handle**: transparent GIF → white (or chosen) matte, no dark halos; animated GIF → first displayed frame after coalescing; >16 MB / >4096 px / >12.5 MP / >48 frames → existing limit error with pointer to Resize/Compress; corrupt/non-GIF renamed file → invalid-file message; metadata (GPS/EXIF/ICC) stripped.
7. **Do not**: add accounts/paywalls, server uploads (except explicit Share-privately flow), or animation-preserving JPG output (impossible — JPG is still-only; point to GIF→WebP instead).

## Acceptance checklist

- [ ] Choosing `tests/fixtures/image-tools/rgba.gif` and converting yields a `.jpg` download named `rgba.jpg` at 48×24 with transparency composited on white.
- [ ] Converting `tests/fixtures/image-tools/motion.gif` yields a single-frame still `.jpg` (first displayed frame) at source display size.
- [ ] Files >16 MB, images >4096 px per side or >12.5 MP, and animations >48 frames are rejected with the dimension/frame-limit message.
- [ ] A renamed non-GIF (e.g. `.txt` → `.gif`) shows the invalid-file message.
- [ ] Output `.jpg` carries no EXIF/GPS/ICC metadata.
- [ ] Convert → Download works keyboard-only; result announces via aria-live; layout intact at 360 px and desktop widths.
- [ ] Public and `/app/` routes both convert successfully with identical behavior.

## Evidence and blockers

- Our routes fetched (HTTP 200) from the running dev server: `/image-tools/gif-to-jpg/`, `/app/gif-to-jpg/`; workspace copy, limits, FAQ, and how-to extracted from page text.
- Competitor landing verified by fetching `https://cloudconvert.com/gif-to-jpg` (HTTP 200, pair page; no redirect). Format picker, dropzone, multi-file input, and format info cards read from page markup/JSON. Intro/format descriptions paraphrased; no marketing copy reproduced.
- Fixtures stat-checked: `rgba.gif` 155 bytes GIF89a 48×24; `motion.gif` 397 bytes GIF89a 48×24.
- Engine paths verified in source: `src/tools/definitions/gif-to-jpg/definition.ts`, `src/tools/image/image-tool.ts` (`conversionDefinition`, `imageMessages`), `src/tools/image/image-codecs.ts` (coalesce, white flatten, quality 92), `src/tools/image/image-worker.ts`, `src/tools/image/formats.ts` (16 MB / 4096 px / 12.5 MP / 48-frame caps).
- **Blocked**: no attached in-app browser in this session (`browser.not_attached`), so no live uploads, screenshots, or Download clicks on either site. Competitor post-upload flow (file queue, per-file options, processing UI, result/download, guest free-vs-wall, filename/ZIP behavior, error/limit messages) is **unverified — recorded as blocked, not as fact**. Our live pixel conversion likewise code-verified only.
- Screenshots: none captured (browser unavailable). Screenshot folder created at `.scratch/workflow-audits/gif-to-jpg/` (empty — to be filled on a re-run with an attached browser: landing, converter options, processing, result for both sites).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
