# Workflow audit — webp-to-png (Convert WebP to PNG)

- Slug: `webp-to-png`; category: image conversion pair (WebP → PNG).
- Our public route: http://127.0.0.1:4321/image-tools/webp-to-png/ (verified 200 via fetch).
- Our app route: http://127.0.0.1:4321/app/webp-to-png/ (verified 200 via fetch).
- Competitor: CloudConvert, start URL https://cloudconvert.com/webp-to-png (verified 200 via fetch; no 404/redirect, so fallback catalog page https://cloudconvert.com/image-converter was not needed).
- Fixture: `tests/fixtures/image-tools/rgba.webp` (48 bytes; decodes to 48×24 RGBA still; alpha channel is binary {0, 255} per fixture-level decode — transparency fixture). Animation note fixture: `tests/fixtures/image-tools/motion.webp` (218 bytes; 48×24 RGBA, animated, 3 frames).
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

URL actually used: https://cloudconvert.com/webp-to-png.

### 1. Landing / upload screen (observed via fetch)

- Page heading paraphrased: WEBP-to-PNG converter; short intro says image files
  convert online and that options can control resolution, quality and file size.
- Format pair selector shows source WEBP "to" target PNG (both switchable via
  picker controls).
- Upload affordance: a "Select File" control plus drop-target text ("or drop
  your file here"). A secondary source-picker control offers non-local import
  origins (button present, origins not enumerated in static fetch).
- Two explainer panels: one for the WEBP input (format holding lossy and
  lossless images, developed by Google from acquired On2 technology) and one
  for the PNG output (lossless raster format, RGB color model — CMYK sources
  cannot be saved as PNG). Each links to its family converter page
  (`/webp-converter`, `/png-converter`).
- Header/nav: Tools, API, Pricing, Sign in, Sign up. Footer: Company
  (About, Security), Resources (Blog, Status), Legal (Privacy, Terms,
  Imprint), Contact. Copyright line present.

### 2. Configure screen (blocked — not verified)

- The static fetch does not expose the post-upload configuration panel
  (resolution/quality/size options). Not clicked, not inventoried.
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
| Format pair indicator (WEBP to PNG) | label/selectors | WEBP → PNG | Shows conversion direction; both ends switchable | Yes (static) |
| Select File | button/file-picker | n/a | Opens picker; actual accept list not observed | Partial (label only) |
| Drop zone ("drop your file here") | drop target | n/a | Accepts dropped file; behaviour not exercised | Partial (label only) |
| WEBP info panel + WEBP Converter link | link | — | Navigates to WEBP family page | Yes (static) |
| PNG info panel + PNG Converter link | link | — | Navigates to PNG family page | Yes (static) |
| Header: Tools, API, Pricing, Sign in, Sign up | nav | — | Site navigation / auth entry | Yes (static) |
| Convert/start, options/preset, download, share | buttons | unknown | Not rendered in static fetch; never clicked | No — blocked |

Validation observed: none (no file submitted).

### Ours (verified via live fetch + source)

Public page + app page share the same workspace component.

| Control | Type | Default / options | What happens (source-verified) |
| --- | --- | --- | --- |
| Source image drop zone ("Choose WebP / or drag files here") | file input + drop target | accept `.webp`, `image/webp`; 1 file; 16 MB per file | Rejects non-WebP via accept + processor `invalid` message |
| Limit line "WebP (.webp) · 1 file · 16 MB per file" | label | — | States single-file, 16 MB ceiling |
| "Clear selection" / "Upload again" | buttons | — | Reset to empty state |
| Convert control ("Convert WebP to PNG" per instructions) | button | — | Runs local WASM pipeline in-page; no quality/resize settings exist on this pair |
| Download image ("Download image" copy key) | button | filename `<base>.png` (deduped `-2`, …) | Saves PNG blob to device |
| Share privately (expiring link, verified-email recipient) | dialog/button | — | Uploads/hosts file on link creation only |
| Marketing/FAQ accordions, sibling links (WebP→JPG/GIF, Crop Image, Images to PDF, Compress/Resize) | links | — | Navigation only |
| App shell: left rail, slim header, Sign in, Documents | nav | — | Standard `/app/` shell |

Our processor messages (from `src/tools/image/image-tool.ts`): `invalid`
("could not be read as a supported image"), `dimensions` (exceeds
dimension/frame limits), `encode`, `timeout` (35 s worker cap in
`process-image.ts`), `worker` (reload/current browser). No `sequence` risk on
this pair: animated WebP is accepted and coalesced, first displayed frame
exported.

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
- Ours (verified from copy + `formats.ts` + definition + `image-codecs.ts`):
  - Accept: `.webp` only, 1 file, 16 MB/file.
  - Pixels: ≤ 4,096 px per side, ≤ 12.5 MP (`limitsNote`).
  - Animation: still and animated WebP accepted; multi-frame input is
    coalesced (partial-frame updates and transparent disposal resolved) and
    the first displayed frame is exported as a still PNG (`animation` note +
    `frameNote`: ≤ 48 frames, ≤ 12 M frame px).
  - Color: 8-bit sRGB export; ICC profiles normalized to sRGB; EXIF/location/
    camera metadata stripped (`strip()` + depth 8 in `readImages`).
  - PNG output has no quality setting (fixed lossless; `prepareOutput` sets no
    quality/compression knob for PNG).
  - Failure surfaces: invalid/dimensions/encode/timeout/worker messages listed
    above.

## Our current workflow (today)

1. Public (`/image-tools/webp-to-png/`) or app (`/app/webp-to-png/`) page shows
   drop zone "Choose WebP / or drag files here" with the 16 MB single-file
   limit line, behaviour notes (still + animated WebP; transparency kept;
   first-frame export; frame/pixel ceilings; 8-bit sRGB; metadata removed),
   and marketing/FAQ below (public page only).
2. User picks a `.webp` file. Instructions: choose file → select Convert →
   download PNG.
3. Convert runs browser-local (WASM decode → coalesce → 8-bit sRGB → lossless
   PNG encode). No quality/resize/options controls exist on this pair page.
4. Result: success copy "Your image is ready to download." + Download image
   button (+ optional private Share). Reset is a new file pick.

Pair-relevant edge case for this audit — transparency (`rgba.webp`):
fixture-level decode (Pillow, not the tool) confirms the fixture is 48×24
RGBA with binary alpha {0, 255}. Expected tool behaviour per checked-in notes
is full alpha preservation: PNG output keeps 8-bit alpha pixel-for-pixel at
original dimensions. This matches "PNG keeps transparency and uses lossless
compression" and the pair FAQ ("Will WebP transparency stay intact?" → Yes).
Animation note: fixture-level decode of `motion.webp` confirms 48×24 RGBA,
3 frames, animated — expected tool behaviour is first-displayed-frame-only
still PNG export (use WebP→GIF to keep motion). Live pixel-level checks were
not runnable without a browser session — recorded as source-verified, not
click-verified.

## Gap analysis

- P0 (missing/broken): none found in copy/source. Interactive conversion and
  download were not click-verified in this audit due to missing browser
  session — must be verified in a follow-up interactive pass before
  implementation sign-off.
- P1 (usability):
  1. No in-workspace transparency signal (checkerboard preview) or
     dimension readout pre/post convert; user must download to check alpha.
  2. No stated PNG size warning at result time: lossless PNG of a compact
     photographic WebP is often much larger than source; explained in
     marketing/FAQ but not inline at the result.
  3. Animated input silently yields first frame only in the workspace — the
     note exists in the limits list, but the result state does not restate
     "exported from the first frame" next to the download.
- P2 (polish):
  1. Worker `dimensions: { width, height }` is available on the result —
     surface exact output dimensions beside the download.
  2. Sibling links present; no direct "convert this result to JPG/GIF"
     one-click continue action from result state.

## Intern implementation spec

Build/change (no competitor copy; all wording original):

1. Keep single-file WebP→PNG workspace as-is (accept `.webp`, 1 file,
   16 MB). No settings/quality controls — PNG output is fixed lossless.
2. States to implement/keep:
   - Empty: drop zone + limit line + behaviour notes verbatim in concept:
     "Still and animated WebP. Transparency is preserved; animated files
     export the first displayed frame. 8-bit sRGB; metadata removed."
   - Ready (file staged): show filename, size, staged thumbnail on
     checkerboard (signals transparency), Convert CTA enabled.
   - Processing: indeterminate progress + "Processing on your device…"
     note; cancel on navigation/abort (respect worker 35 s timeout).
   - Result: thumbnail on checkerboard, dimension line
     ("48 × 24 px · alpha preserved" pattern), Download PNG button
     (filename `<base>.png`), "Convert another" reset, optional Share.
     For animated sources add inline note: "Exported from the first frame
     — convert to GIF to keep motion."
   - Errors: surface `invalid` / `dimensions` / `encode` / `timeout` /
     `worker` strings exactly as defined.
3. Responsive/keyboard/a11y: drop zone focusable + Enter/Space opens picker;
   visible focus ring; live region announces staged/processing/ready/error;
   buttons ≥ 44 px targets; checkerboard uses CSS (not image).
4. Edge cases to handle and test:
   - Transparent `rgba.webp` (binary alpha) → alpha intact at exact source
     dimensions (48×24).
   - Animated `motion.webp` (3 frames) → still PNG of first displayed frame
     with the first-frame note; no motion kept.
   - Oversize (> 4,096 px/side or > 12.5 MP) or > 48 frames → `dimensions`
     error.
   - Wrong type (e.g. `.png` renamed `.webp`, `.txt`) → `invalid` error.
   - 16 MB+ file → size rejection before processing.
   - Filenames with spaces/unicode/no-basename → sanitized fallback
     `image.png`.

## Acceptance checklist

- [ ] Drop zone accepts `.webp` only, 1 file, 16 MB; others show `invalid`.
- [ ] Staged file shows checkerboard thumbnail + filename before Convert.
- [ ] Convert produces `.png` at exact source dimensions with alpha preserved
      (verified with `rgba.webp` against source pixels, 48×24).
- [ ] Animated `motion.webp` yields a still PNG of the first displayed frame
      with the first-frame note.
- [ ] Oversize image shows `dimensions` error.
- [ ] Download filename is `<sanitized-base>.png` (deduped on clash).
- [ ] No network upload occurs during convert (Share only on explicit action).
- [ ] Keyboard-only flow (pick → convert → download) works with live-region
      announcements.
- [ ] Interactive competitor cross-check (upload/click/download) completed in
      a browser-attached follow-up and this file updated.

## Evidence and blockers

- Screenshots: NONE taken — no browser session was attached to this audit
  run, so screenshot capture, upload, Convert click, and Download observation
  were impossible. Directory `.scratch/workflow-audits/webp-to-png/` was
  created and is empty.
- Competitor download observed: NO (blocked — no interactive session; static
  fetch only).
- Our download observed: NO live click (blocked — same reason); behaviour
  above is source-verified from `src/tools/definitions/webp-to-png/*`,
  `src/tools/image/image-tool.ts`, `process-image.ts`, `image-codecs.ts`,
  `formats.ts`, and `conversion-marketing.ts`, plus live-page fetches (both
  routes HTTP 200).
- Fixtures: `tests/fixtures/image-tools/rgba.webp` confirmed present
  (48 bytes; Pillow decodes 48×24 RGBA, alpha {0, 255});
  `tests/fixtures/image-tools/motion.webp` confirmed present (218 bytes;
  Pillow decodes 48×24 RGBA, 3 frames, animated; first frame re-encodes to a
  125-byte PNG). These are fixture-level decodes, not tool runs.
- Blockers: (1) attach the session in the OpenCode desktop app so browser
  tools connect, then re-run the interactive pass: upload `rgba.webp` to both
  sites, screenshot landing/configure/processing/result, click Download on
  both, record competitor filename/format/prompts/wall; (2) test one
  pair-relevant edge live on ours (transparency render of `rgba.webp` +
  first-frame export of `motion.webp`).
- Competitor copy note: all competitor wording above is paraphrased; only
  short control labels ("Select File", "or drop your file here") are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
