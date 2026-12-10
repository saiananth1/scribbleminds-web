# Workflow audit — svg-to-png (Convert SVG to PNG)

- Slug: `svg-to-png`; category: image conversion pair (SVG → PNG).
- Our public route: http://127.0.0.1:4321/image-tools/svg-to-png/ (verified 200 via fetch).
- Our app route: http://127.0.0.1:4321/app/svg-to-png/ (verified 200 via fetch).
- Competitor: CloudConvert, start URL https://cloudconvert.com/svg-to-png (verified 200 via fetch; no 404/redirect, so fallback catalog page https://cloudconvert.com/image-converter was used only as secondary reference).
- Fixture: `tests/fixtures/image-tools/local.svg` (182 bytes, self-contained vector: red 24×24 rect on 48×24 canvas plus one remote `<image href="https://files.invalid/asset.png">` reference used to prove external assets are never fetched).
- Access state: guest (no credentials used; no login performed).
- Date of audit: 2026-12-10.

> Method note: no interactive browser session was attached to this audit
> session (`tabs.list` returned `connected: false`), so file-picker upload,
> Convert click, and Download click could not be executed. Competitor
> interactive behaviour (configure screen, processing state, result/download)
> is marked blocked/unverified below. Static landing content for both sites
> was fetched and is reported factually. Our workflow below is verified from
> fetched live pages plus the checked-in tool definition/processor source and
> the checked-in Playwright spec (`tests/image-tools.spec.ts`). No competitor
> behaviour is invented.

## Competitor workflow, step by step

URL actually used: https://cloudconvert.com/svg-to-png.

### 1. Landing / upload screen (observed via fetch)

- Page heading paraphrased: SVG-to-PNG converter; short intro says scalable
  vector images convert to PNG, notes the conversion keeps transparency and
  can scale the vector losslessly to a chosen size.
- Format pair selector shows source SVG "to" target PNG.
- Upload affordance: a "Select File" control plus drop-target text ("drop your
  file here").
- Two explainer panels: one for the SVG input (XML-based vector format, holds
  graphics/text, editable in drawing or text tools) and one for the PNG
  output (lossless raster format, RGB color model, common for web images).
  Each links to its family converter page (`/svg-converter`,
  `/png-converter`).
- Header/nav: Tools, API, Pricing, Sign in, Sign up. Footer: Company
  (About, Security), Resources (Blog, Status), Legal (Privacy, Terms,
  Imprint), Contact. Copyright line present.

### 2. Configure screen (blocked — not verified)

- The static fetch does not expose the post-upload configuration panel
  (width/height/density/quality or similar vector-scale options). Not clicked,
  not inventoried.
- Expected pattern (unverified here): after file selection CloudConvert shows
  file row(s), an options control, and a Convert/Start control. Treated as
  blocked, not as a requirement.

### 3. Processing state (blocked — not verified)

- No upload was performed; progress UI, queue position, per-file status were
  not observed.

### 4. Result screen (blocked — not verified)

- Result list, preview, Share/Print/Continue actions not observed.

### 5. Download behaviour (blocked — not verified)

- No download was triggered. Filename, format, size prompts, ZIP-vs-single,
  and any free-download/account/payment prompts are unknown for this pair
  from this audit. Recorded as: competitor download observed = NO.
- Generic catalog page (secondary reference only) confirms the image-converter
  catalog framing (any-to-any, per-format converter links).

### 6. Reset / add-more / start-over (blocked — not verified)

- Add-more-files, remove-file, start-over controls not observed (require
  interactive session).

### 7. Error and limit behaviour (partially observed)

- Static page states no explicit per-file size cap for this pair in fetched
  text. Limits/quotas, unsupported-file messaging, and rate limits were not
  exercised. Blocked.

## Control inventory

### Competitor (from static fetch; interactive controls blocked)

| Control | Type | Default / options | What happens | Verified? |
| --- | --- | --- | --- | --- |
| Format pair indicator (SVG to PNG) | label/selectors | SVG → PNG | Shows conversion direction | Yes (static) |
| Select File | button/file-picker | n/a | Opens picker; actual accept list not observed | Partial (label only) |
| Drop zone ("drop your file here") | drop target | n/a | Accepts dropped file; behaviour not exercised | Partial (label only) |
| SVG info panel + SVG Converter link | link | — | Navigates to SVG family page | Yes (static) |
| PNG info panel + PNG Converter link | link | — | Navigates to PNG family page | Yes (static) |
| Header: Tools, API, Pricing, Sign in, Sign up | nav | — | Site navigation / auth entry | Yes (static) |
| Convert/start, scale/width options, download, share | buttons | unknown | Not rendered in static fetch; never clicked | No — blocked |

Validation observed: none (no file submitted).

### Ours (verified via live fetch + source)

Public page + app page share the same workspace component.

| Control | Type | Default / options | What happens (source-verified) |
| --- | --- | --- | --- |
| Source image drop zone ("Choose SVG / or drag files here") | file input + drop target | accept `.svg`, `image/svg+xml`; 1 file; 16 MB per file | Rejects non-SVG via accept + processor `invalid` message ("could not be read") |
| Limit line "SVG (.svg) · 1 file · 16 MB per file" | label | — | States single-file, 16 MB ceiling |
| Format note "Rasterizes a self-contained SVG at its declared pixel size, or its viewBox size. External resources are omitted. The raster output has no animation." | label | — | States SVG-specific input behaviour inline |
| Convert control ("Convert SVG to PNG") | button | — | Runs local DOM vector rasterization + WASM PNG encode in-page, 8-bit sRGB |
| Download image ("Download image" copy key) | button/link | filename `<base>.png` (deduped `-2`, …) | Saves PNG blob to device |
| Share privately (expiring link, verified-email recipient) | dialog/button | — | Uploads/hosts file on link creation only |
| Marketing/FAQ accordions, sibling links (SVG→WebP/JPG, Upscale, Images to PDF, Compress/Resize) | links | — | Navigation only |
| App shell: left rail, slim header, Sign in, Documents | nav | — | Standard `/app/` shell |

Our processor messages (from `src/tools/image/image-tool.ts`): `invalid`
("could not be read as a supported image" — also shown for malformed SVG
such as `<svg><bad>`), `dimensions` (exceeds dimension/frame limits),
`encode`, `timeout` (worker cap), `worker` (reload/current browser). No
`sequence` path applies to SVG (still raster output by design).

## Download behaviour

- Competitor: NOT OBSERVED (blocked). No filename/format/size-prompts/ZIP vs
  single data. No paywall/login-wall claim is made — interaction simply did
  not run.
- Ours (source-verified, no live click in this audit): single-file output
  `<original-basename>.png` (sanitized, duplicate-deduped), rasterized at
  declared pixel width/height (or viewBox size when sizes are percentage or
  missing), capped at 4,096 px per side and 12.5 MP; lossless PNG with full
  8-bit RGBA alpha; direct device download plus optional private Share link.
  No account, no fee, bytes stay local except on explicit Share.

## Errors / limits

- Competitor: not exercised. Blocked.
- Ours (verified from copy + `formats.ts` + definition + spec):
  - Accept: `.svg` only, 1 file, 16 MB/file.
  - Pixels: ≤ 4,096 px per side, ≤ 12.5 MP (`limitsNote`).
  - Self-contained only: external stylesheets, web fonts, linked remote
    images, scripts, DOCTYPE/entity blocks are omitted; no network fetch
    occurs during convert (spec asserts zero non-build HTTP requests across
    selection, failed parse, retry, and download for `local.svg`).
  - Animation: SMIL/animation tags stripped; output is a crisp static frame.
  - Color/metadata: 8-bit sRGB export; ICC profiles normalized; GPS/camera
    metadata stripped.
  - Failure surfaces: malformed SVG shows `invalid` ("could not be read")
    with retry by picking another file (spec covers `bad.svg` → alert, then
    `local.svg` → successful `local.png` download); oversize → `dimensions`.

## Our current workflow (today)

1. Public (`/image-tools/svg-to-png/`) or app (`/app/svg-to-png/`) page shows
   drop zone "Choose SVG / or drag files here" with the 16 MB single-file
   limit line and marketing/FAQ below (public page only).
2. User picks a `.svg` file. Instructions: choose file → select Convert SVG
   to PNG → download the PNG image.
3. Convert runs browser-local (local DOM vector rasterization at declared or
   viewBox size → 8-bit sRGB canvas → lossless PNG encode, external resources
   omitted). No quality/resize/scale controls exist on this pair page.
4. Result: success copy "Your image is ready to download." + Download image
   button (+ optional private Share). Reset is a new file pick.

Pair-relevant edge case for this audit — external remote reference
(`local.svg` containing `<image href="https://files.invalid/asset.png">`):
expected correct behaviour per checked-in notes and spec is that the remote
asset is omitted with zero external network calls, while the local red rect
rasterizes to a 48×24 PNG with transparency intact on the empty half. The
checked-in spec (`tests/image-tools.spec.ts`, "file selection, processing
and SVG retry make no file upload or external resource request") asserts
exactly this: malformed SVG → "could not be read" alert, then `local.svg` →
`local.png` download with an empty unexpected-request list. Live pixel-level
click-through was not runnable without a browser session — recorded as
source- and spec-verified, not click-verified in this pass.

## Gap analysis

- P0 (missing/broken): none found in copy/source. Interactive conversion and
  download were not click-verified in this audit due to missing browser
  session — must be verified in a follow-up interactive pass before
  implementation sign-off.
- P1 (usability):
  1. No in-workspace scale/dimension control: SVG rasterizes strictly at
     declared/viewBox size (competitor advertises lossless scaling to a
     chosen size); users needing larger output must discover Upscale/Resize
     afterwards.
  2. No staged preview of raster dimensions: user cannot confirm output px
     size before converting (matters when SVG has percentage-only sizes and
     falls back to viewBox).
  3. No stated PNG size warning: lossless PNG of a large SVG canvas is often
     much bigger than the `.svg` source; explained in FAQ but not inline at
     result time.
- P2 (polish):
  1. No before/after dimension readout in workspace header (worker returns
     dimensions — surface "48 × 24 px · alpha preserved" style line).
  2. Sibling links present; no direct "convert this result to JPG/WebP"
     one-click continue action from result state.

## Intern implementation spec

Build/change (no competitor copy; all wording original):

1. Keep single-file SVG→PNG workspace as-is (accept `.svg`, 1 file,
   16 MB). No quality controls — PNG output is fixed lossless.
2. States to implement/keep:
   - Empty: drop zone + limit line + step-2 note concept verbatim:
     "Self-contained SVG markup rasterizes at its declared pixel or viewBox
     size without fetching remote assets."
   - Ready (file staged): show filename, size, staged thumbnail on
     checkerboard (signals transparency), Convert CTA enabled. Show parsed
     raster dimensions (e.g. "48 × 24 px") when known pre-convert.
   - Processing: indeterminate progress + "Processing on your device…" note;
     cancel on navigation/abandon (respect worker timeout).
   - Result: thumbnail on checkerboard, dimension line
     ("48 × 24 px · alpha preserved"), Download PNG button
     (filename `<base>.png`), "Convert another" reset, optional Share.
   - Errors: surface `invalid` / `dimensions` / `encode` / `timeout` /
     `worker` strings exactly as defined; for malformed XML keep the retry
     affordance (pick another file without reload).
3. Rasterizer rules (must not regress):
   - Read explicit pixel width/height on `<svg>`; fall back to viewBox
     width/height for percentage/missing sizes; enforce 4,096 px/side,
     12.5 MP ceilings with the `dimensions` message.
   - Never fetch external resources (stylesheets, fonts, remote images,
     scripts); strip DOCTYPE/entity blocks, scripts, and animation tags;
     export a static frame.
   - Export lossless PNG, 8-bit RGBA, sRGB; strip metadata.
4. Responsive/keyboard/a11y: drop zone focusable + Enter/Space opens picker;
   visible focus ring; live region announces staged/processing/ready/error;
   buttons ≥ 44 px targets; checkerboard uses CSS (not image) with
   `prefers-reduced-motion`-safe states.
5. Edge cases to handle and test:
   - `local.svg` (remote `<image>` ref) → converts with no external request,
     48×24 PNG, red rect intact, empty half transparent.
   - Malformed SVG (`<svg><bad>`) → `invalid` "could not be read" alert, no
     download, retry by staging a valid file.
   - Percentage/missing-size SVG → viewBox-size raster, dimensions shown.
   - Oversize (> 4,096 px/side or > 12.5 MP) → `dimensions` error.
   - Wrong type (e.g. `.png` renamed `.svg`, `.txt`) → `invalid` error.
   - 16 MB+ file → size rejection before processing.
   - Filenames with spaces/unicode/no-basename → sanitized fallback
     `image.png`.

## Acceptance checklist

- [ ] Drop zone accepts `.svg` only, 1 file, 16 MB; others show `invalid`.
- [ ] Staged file shows checkerboard thumbnail + filename before Convert.
- [ ] Convert produces `.png` at declared/viewBox dimensions (48×24 for
       `local.svg`) with alpha preserved (verified against source pixels).
- [ ] Remote `<image>` reference in `local.svg` triggers zero external
       requests (assert via request listener as in checked-in spec).
- [ ] Malformed SVG shows "could not be read" alert and offers retry without
       reload.
- [ ] Oversize SVG shows `dimensions` error.
- [ ] Download filename is `<sanitized-base>.png` (deduped on clash).
- [ ] No network upload occurs during convert (Share only on explicit action).
- [ ] Keyboard-only flow (pick → convert → download) works with live-region
       announcements.
- [ ] Interactive competitor cross-check (upload/click/download) completed in
       a browser-attached follow-up and this file updated.

## Evidence and blockers

- Screenshots: NONE taken — no browser session was attached to this audit
  run (`tabs.list` returned `connected: false`), so screenshot capture,
  upload, Convert click, and Download observation were impossible. Directory
  `.scratch/workflow-audits/svg-to-png/` was created; it holds no PNG
  captures for this reason.
- Competitor download observed: NO (blocked — no interactive session; static
  fetch only of https://cloudconvert.com/svg-to-png, HTTP 200, plus
  https://cloudconvert.com/image-converter as secondary reference).
- Our download observed: NO live click (blocked — same reason); behaviour
  above is source-verified from `src/tools/definitions/svg-to-png/*`,
  `src/tools/image/image-tool.ts`, `process-image.ts`, `formats.ts`,
  `conversion-marketing.ts`, `tests/image-tools.spec.ts` (SVG retry +
  no-external-request test), plus live-page fetches (both routes HTTP 200).
- Fixture: `tests/fixtures/image-tools/local.svg` confirmed present
  (182 bytes, 48×24 viewBox with remote-image reference).
- Edge case tested: spec-level (malformed-SVG retry + remote-asset omission
  with zero unexpected requests); live click-through still pending.
- Blockers: (1) attach the session in the OpenCode desktop app so browser
  tools connect, then re-run the interactive pass: upload `local.svg` to both
  sites, screenshot landing/configure/processing/result, click Download on
  both, record competitor filename/format/prompts/wall; (2) test one
  pair-relevant edge live on ours (remote-asset omission render at 48×24).
- Competitor copy note: all competitor wording above is paraphrased; only
  short control labels ("Select File", "drop your file here") are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
