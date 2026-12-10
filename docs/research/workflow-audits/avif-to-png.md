# Workflow audit — avif-to-png (Convert AVIF to PNG)

- Slug: `avif-to-png`; category: image conversion pair (AVIF → PNG).
- Our public route: http://127.0.0.1:4321/image-tools/avif-to-png/ (verified 200 via fetch).
- Our app route: http://127.0.0.1:4321/app/avif-to-png/ (verified 200 via fetch).
- Competitor: CloudConvert, start URL https://cloudconvert.com/avif-to-png (verified 200 via fetch; no 404/redirect, so fallback catalog page https://cloudconvert.com/image-converter was only used as secondary reference).
- Fixture: `tests/fixtures/image-tools/rgba.avif` (491 bytes, `ISO Media, AVIF Image`, ftyp `avif`; transparency fixture per name/test matrix `avif: ['AVIF', 'rgba.avif', true]`).
- Access state: guest (no credentials used; no login performed).
- Date of audit: 2026-12-10.

> Method note: no interactive browser session was attached to this audit
> session, so file-picker upload, Convert click, and Download click could not
> be executed. Competitor interactive behaviour (configure screen, processing
> state, result/download) is marked blocked/unverified below. Static landing
> content for both sites was fetched and is reported factually. Our workflow
> below is verified from fetched live pages plus the checked-in tool
> definition/processor source. No competitor behaviour is invented.

## Competitor workflow, step by step

URL actually used: https://cloudconvert.com/avif-to-png.

### 1. Landing / upload screen (observed via fetch)

- Page heading paraphrased: AVIF-to-PNG converter; short intro says image files
  convert online and that options can control resolution, quality and file size.
- Format pair selector shows source AVIF "to" target PNG.
- Upload affordance: a "Select File" control plus drop-target text ("drop your
  file here").
- Two explainer panels: one for the AVIF input (modern AV1-image format, high
  compression efficiency, web/mobile use) and one for the PNG output (lossless
  raster format, RGB color model). Each links to its family converter page
  (`/avif-converter`, `/png-converter`).
- Header/nav: Tools, API, Pricing, Sign in, Sign up. Footer: Company
  (About, Security), Resources (Blog, Status), Legal (Privacy, Terms,
  Imprint), Contact. Copyright line present.

### 2. Configure screen (blocked — not verified)

- The static fetch does not expose the post-upload configuration panel
  (codec/quality/resize/advanced options). Not clicked, not inventoried.
- Expected pattern (unverified here): after file selection CloudConvert shows
  file row(s), an options/preset control, and a Convert/Start control. Treated
  as blocked, not as a requirement.

### 3. Processing state (blocked — not verified)

- No upload was performed; progress UI, queue position, per-file status were
  not observed.

### 4. Result screen (blocked — not verified)

- Result list, preview, Share/Print/Continue actions not observed.

### 5. Download behaviour (blocked — not verified)

- No download was triggered. Filename, format, size prompts, ZIP-vs-single,
  and any free-download/account/payment prompts are unknown for this pair
  from this audit. Recorded as: competitor download observed = NO.
- Generic catalog page (secondary reference only) confirms the pair exists
  inside CloudConvert's image-converter catalog (any-to-any framing, per-format
  converter links).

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
| Format pair indicator (AVIF to PNG) | label/selectors | AVIF → PNG | Shows conversion direction | Yes (static) |
| Select File | button/file-picker | n/a | Opens picker; actual accept list not observed | Partial (label only) |
| Drop zone ("drop your file here") | drop target | n/a | Accepts dropped file; behaviour not exercised | Partial (label only) |
| AVIF info panel + AVIF Converter link | link | — | Navigates to AVIF family page | Yes (static) |
| PNG info panel + PNG Converter link | link | — | Navigates to PNG family page | Yes (static) |
| Header: Tools, API, Pricing, Sign in, Sign up | nav | — | Site navigation / auth entry | Yes (static) |
| Convert/start, options/preset, download, share | buttons | unknown | Not rendered in static fetch; never clicked | No — blocked |

Validation observed: none (no file submitted).

### Ours (verified via live fetch + source)

Public page + app page share the same workspace component.

| Control | Type | Default / options | What happens (source-verified) |
| --- | --- | --- | --- |
| Source image drop zone ("Choose AVIF / or drag files here") | file input + drop target | accept `.avif`, `image/avif`; 1 file; 16 MB per file | Rejects non-AVIF via accept + processor `invalid` message |
| Limit line "AVIF (.avif) · 1 file · 16 MB per file" | label | — | States single-file, 16 MB ceiling |
| Convert control ("Select Convert AVIF to PNG" per instructions) | button | — | Runs local WASM/Canvas pipeline in-page |
| Download image ("Download image" copy key) | button | filename `<base>.png` (deduped `-2`, …) | Saves PNG blob to device |
| Share privately (expiring link, verified-email recipient) | dialog/button | — | Uploads/hosts file on link creation only |
| Marketing/FAQ accordions, sibling links (AVIF→JPG/WebP/TIFF, Crop, Images to PDF, Compress/Resize) | links | — | Navigation only |
| App shell: left rail, slim header, Sign in, Documents | nav | — | Standard `/app/` shell |

Our processor messages (from `src/tools/image/image-tool.ts`): `invalid`
("could not be read as a supported image"), `dimensions` (exceeds
dimension/frame limits), `sequence` ("Choose a still PNG, AVIF or HEIC image.
Image sequences in these formats are unsupported."), `encode`, `timeout`
(35 s worker cap in `process-image.ts`), `worker` (reload/current browser).

## Download behaviour

- Competitor: NOT OBSERVED (blocked). No filename/format/size-prompts/ZIP vs
  single data. No paywall/login-wall claim is made — interaction simply did
  not run.
- Ours (source-verified, no live click in this audit): single-file output
  `<original-basename>.png` (sanitized, duplicate-deduped), exact display
  dimensions, lossless PNG with full 8-bit RGBA alpha; direct device download
  plus optional private Share link. No account, no fee, bytes stay local
  except on explicit Share.

## Errors / limits

- Competitor: not exercised. Blocked.
- Ours (verified from copy + `formats.ts` + definition):
  - Accept: `.avif` only, 1 file, 16 MB/file.
  - Pixels: ≤ 4,096 px per side, ≤ 12.5 MP (`limitsNote`).
  - Animation: still AVIF only; animated AVIS sequences rejected with
    `sequence` message (never silently truncated to frame 1).
  - Color: 8-bit sRGB export; HDR/wide-gamut tones may shift slightly; ICC
    profiles normalized; EXIF/location/camera metadata stripped.
  - Failure surfaces: invalid/dimensions/sequence/encode/timeout/worker
    messages listed above.

## Our current workflow (today)

1. Public (`/image-tools/avif-to-png/`) or app (`/app/avif-to-png/`) page shows
   drop zone "Choose AVIF / or drag files here" with the 16 MB single-file
   limit line and marketing/FAQ below (public page only).
2. User picks a `.avif` file. Instructions: choose file → select Convert →
   download PNG.
3. Convert runs browser-local (WASM decode → 8-bit sRGB canvas → lossless PNG
   encode). No quality/resize/options controls exist on this pair page.
4. Result: success copy "Your image is ready to download." + Download image
   button (+ optional private Share). Reset is a new file pick.

Pair-relevant edge case for this audit — transparency (`rgba.avif`):
expected correct behaviour per checked-in notes is full alpha preservation:
PNG output keeps 8-bit alpha pixel-for-pixel at original dimensions, sharp
edges on text/vector shapes. This matches "PNG keeps transparency and uses
lossless compression" output note and the pair FAQ
("Will AVIF transparency stay intact?" → Yes). Live pixel-level check was not
runnable without a browser session — recorded as source-verified, not
click-verified.

## Gap analysis

- P0 (missing/broken): none found in copy/source. Interactive conversion and
  download were not click-verified in this audit due to missing browser
  session — must be verified in a follow-up interactive pass before
  implementation sign-off.
- P1 (usability):
  1. No in-workspace option to preview transparency (checkerboard) or confirm
     dimensions pre/post convert; user must download to check alpha.
  2. No stated PNG size warning: lossless PNG of photographic AVIF is often
     much larger than source; page explains it in marketing/FAQ but not
     inline at result time.
  3. Animated-AVIS rejection message is generic across PNG/AVIF/HEIC; pair
     page could name AVIS explicitly at the drop zone.
- P2 (polish):
  1. No before/after dimension readout in workspace header (extension-only
     pipelines elsewhere show `dimensions: { width, height }` from worker —
     surface it).
  2. Sibling links present; no direct "convert this result to JPG/WebP"
     one-click continue action from result state.

## Intern implementation spec

Build/change (no competitor copy; all wording original):

1. Keep single-file AVIF→PNG workspace as-is (accept `.avif`, 1 file,
   16 MB). No settings/quality controls — PNG output is fixed lossless.
2. States to implement/keep:
   - Empty: drop zone + limit line + step-2 transparency note verbatim concept:
     "Still AVIF only — alpha is preserved; HDR or wide-gamut tones may shift
     slightly when mapped to 8-bit sRGB."
   - Ready (file staged): show filename, size, staged thumbnail on
     checkerboard (signals transparency), Convert CTA enabled.
   - Processing: determinate or indeterminate progress + "Processing on your
     device…" note; cancel on navigation/abort (respect worker 35 s timeout).
   - Result: thumbnail on checkerboard, dimension line
     ("1,024 × 768 px · alpha preserved"), Download PNG button
     (filename `<base>.png`), "Convert another" reset, optional Share.
   - Errors: surface `invalid` / `dimensions` / `sequence` / `encode` /
     `timeout` / `worker` strings exactly as defined; for AVIS add inline
     hint "Animated AVIF (AVIS) isn't supported — export a still frame first."
3. Responsive/keyboard/a11y: drop zone focusable + Enter/Space opens picker;
   visible focus ring; live region announces staged/processing/ready/error;
   buttons ≥ 44 px targets; checkerboard uses CSS (not image) with
   `prefers-reduced-motion`-safe states.
4. Edge cases to handle and test:
   - Transparent `rgba.avif` → alpha intact at exact source dimensions.
   - Animated AVIS → `sequence` error, no partial download.
   - HDR/wide-gamut AVIF → converts, slight tone shift acceptable/documented.
   - Oversize (> 4,096 px/side or > 12.5 MP) → `dimensions` error.
   - Wrong type (e.g. `.png` renamed `.avif`, `.txt`) → `invalid` error.
   - 16 MB+ file → size rejection before processing.
   - Filenames with spaces/unicode/no-basename → sanitized fallback `image.png`.

## Acceptance checklist

- [ ] Drop zone accepts `.avif` only, 1 file, 16 MB; others show `invalid`.
- [ ] Staged file shows checkerboard thumbnail + filename before Convert.
- [ ] Convert produces `.png` at exact source dimensions with alpha preserved
      (verified with `rgba.avif` against source pixels).
- [ ] Animated AVIS file shows `sequence` error and offers no download.
- [ ] Oversize image shows `dimensions` error.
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
  `.scratch/workflow-audits/avif-to-png/` was created and is empty.
- Competitor download observed: NO (blocked — no interactive session; static
  fetch only).
- Our download observed: NO live click (blocked — same reason); behaviour
  above is source-verified from `src/tools/definitions/avif-to-png/*`,
  `src/tools/image/image-tool.ts`, `process-image.ts`, `formats.ts`, and
  `conversion-marketing.ts`, plus live-page fetches (both routes HTTP 200).
- Fixture: `tests/fixtures/image-tools/rgba.avif` confirmed present
  (491 bytes, AVIF ftyp).
- Blockers: (1) attach the session in the OpenCode desktop app so browser
  tools connect, then re-run the interactive pass: upload `rgba.avif` to both
  sites, screenshot landing/configure/processing/result, click Download on
  both, record competitor filename/format/prompts/wall; (2) test one
  pair-relevant edge live on ours (transparency render + one of
  AVIS/dimensions/invalid).
- Competitor copy note: all competitor wording above is paraphrased; only
  short control labels ("Select File", "drop your file here") are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
