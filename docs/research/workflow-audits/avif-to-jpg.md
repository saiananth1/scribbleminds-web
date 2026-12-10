# Workflow audit: avif-to-jpg (Convert AVIF to JPG)

- Slug: `avif-to-jpg`
- Category: image conversion pair (AVIF input, JPG output)
- Scribbleminds public route: `/image-tools/avif-to-jpg/`
- Scribbleminds app route: `/app/avif-to-jpg/`
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/avif-to-jpg (live, HTTP 200; dedicated AVIF→JPG converter page, no redirect needed)
- Fixture: `tests/fixtures/image-tools/rgba.avif` (491 bytes, ISO Media AVIF; named transparency fixture, sibling of `rgba.webp` / `rgba.png` / `rgba.gif`)
- Access state: guest (no login). Competitor interactive upload/convert/download steps BLOCKED (no browser attached to this session; see Evidence and blockers).
- Date of audit: 2026-12-10

## Competitor workflow, step by step (CloudConvert AVIF to JPG)

Observed from fetched page content (server-rendered markup + page metadata). Interactive
upload/convert/result steps could not be exercised without a browser and are marked accordingly.

1. **Landing / converter hero.** Title "AVIF to JPG Converter" with one-line summary
   (online image conversion; options control resolution, quality and file size). A
   format-pair widget shows two cards — "AVIF" (input) and "JPG" (output) — joined by a
   "to" connector with a swap/rotate control. Each card is a button that opens a format
   picker ("Click to change" labels). Page metadata confirms `inputFormat: avif`,
   `outputFormat: jpg`, `operation: convert`.
2. **Upload control.** Dropzone card headed "Select your file to convert" with subtext
   "or drop your file here." Primary button "Select File" plus a split-button chevron
   ("Select file source") for alternate sources. Backing element is a hidden multi-file
   `<input type="file">`. Drag-and-drop onto the card is supported.
3. **Configure screen — NOT OBSERVED (blocked).** No option controls are present in
   server-rendered markup; they render client-side after file selection. The page tagline
   promises controls for resolution, quality and file size, but exact AVIF→JPG option
   names/defaults were not verified — do not treat as requirements.
4. **Processing state — NOT OBSERVED (blocked).**
5. **Result screen — NOT OBSERVED (blocked).** Result list, per-file actions, and
   reset/add-more/start-over behaviour not verified.
6. **Download behaviour — NOT OBSERVED (blocked).** No competitor download was performed:
   no filename, format, size, ZIP-vs-single, prompt, or paywall/login-wall observation.
   Honestly recorded as unknown.
7. **Format info cards.** Below the converter, two info cards describe AVIF (modern
   AV1-based format, high compression efficiency, used for web/mobile) and JPG (lossy
   compression widely used in web publishing), each linking to its hub converter page
   (`/avif-converter`, `/jpg-converter`). Header nav: Tools, API, Pricing, Sign in, Sign up.
   Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact.

## Control inventory (competitor, as observed)

| Control | Type | Default / options | Behaviour when used |
| --- | --- | --- | --- |
| Input format card "AVIF" | Button opening format picker | Fixed to AVIF on this URL | Opens input-format picker (dialog not observed) |
| Output format card "JPG" | Button opening format picker | Fixed to JPG on this URL | Opens output-format picker (dialog not observed) |
| Swap/rotate control | Button (disabled pre-load) | Operation: convert | Swaps direction once loaded (observed disabled in static markup) |
| "Select File" | File-picker button | Hidden multi-file input | Opens OS file picker (not clicked — blocked) |
| Source chevron | Split-button / dropdown | — | Alternate import sources (not opened — blocked) |
| Dropzone card | Drag-and-drop target | — | Drop file to start (not exercised — blocked) |
| Conversion options (quality/resolution/file size) | Unknown | Unknown | BLOCKED — client-side only, not in static markup |
| Convert action | Unknown label on this flow | Unknown | BLOCKED |
| Download action(s) | Unknown | Unknown | BLOCKED |
| Sign in / Sign up links | Header links | — | Not followed; guest state assumed |

## Our current workflow (Scribbleminds avif-to-jpg)

Described from the live dev-server pages (fetched 2026-12-10, HTTP 200 on both routes)
plus the tool definition source (`src/tools/definitions/avif-to-jpg/`,
`src/tools/image/image-tool.ts`, `image-codecs.ts`, `formats.ts`, `process-image.ts`).

1. **Public landing (`/image-tools/avif-to-jpg/`).** H1 "Convert AVIF to JPG". Workspace
   widget at top: "Source image" label, "Choose AVIF" button, "or drag files here" text,
   constraint line "AVIF (.avif) · 1 file · 16 MB per file". Trust bullets: 100%
   browser-local conversion, exact display dimensions, alpha composited onto solid white,
   `.avif` up to 16 MB / 4,096 px per side / 12.5 MP. Editorial sections cover how
   conversion works, transparency/colour behaviour, JPG quality-92 encoding, private
   on-device processing with metadata stripping, sibling formats, and platform support.
   Numbered how-to: (1) choose/drag `.avif` file, (2) review format notes, (3) click
   "Convert AVIF to JPG", (4) save `.jpg` via download button or private Share link.
   FAQ block answers transparency flattening, highlight/colour shifts, quality/size, limits,
   privacy. Related tools link to AVIF→PNG/WebP/TIFF siblings.
2. **App workspace (`/app/avif-to-jpg/`).** Same converter widget in the `/app/` shell
   (left rail, slim header, Sign in). Identical upload affordances ("Choose AVIF" /
   drag files / 1 file · 16 MB). Post-upload the generic browser-tool workspace applies:
   Convert action button, result preview, "Download image" button, success line "Your image
   is ready to download.", plus optional private Share flow (expiring link locked to one
   verified recipient email).
3. **Conversion semantics (source-verified).** Single-file pipeline
   (`conversionDefinition('avif','jpg')` → `imageProcessor({from:'avif',to:'jpg'})`,
   ImageMagick WASM in a worker, 35 s timeout):
   - Accepts `.avif` only (`image/avif`); magic-byte brand check identifies `avif`;
     `avis`/`hevc`/`hevm` brands throw the `sequence` error ("Image sequences in these
     formats are unsupported") — animated AVIS is rejected, still AVIF only.
   - Output: background forced to white, alpha channel removed, JPEG quality 92
     (`prepareOutput`: `backgroundColor White`, `alpha Remove`, `quality 92`).
     Output blob verified to re-identify as JPG or the run throws `encode`.
   - Colour: ICC profiles mapped to 8-bit sRGB; non-sRGB moved to sRGB; metadata
     stripped; depth forced to 8-bit.
   - Limits: 16 MB/file, 4,096 px per side, 12.5 MP total; dimension/frame violations
     raise the `dimensions` message; unreadable files raise `invalid`.
   - Filename: source basename with extension swapped to output extension
     (e.g. `rgba.avif` → `rgba.jpg`; duplicate-safe suffixing).
4. **Pair-relevant edge case (transparency fixture, by code reasoning — not browser-run).**
   `rgba.avif` is the transparency fixture. For JPG output the pipeline has no alpha to
   preserve: semi-transparent pixels are composited over solid white (#FFFFFF). Expected
   result: opaque JPG at source display dimensions with white where the AVIF was
   transparent. No transparency toggle or background-colour choice exists on our widget;
   that matches JPG's lack of an alpha channel but is a fixed behaviour, not a user option.

## Gap analysis

- **P0 (missing/broken):** none found in the static/source review. Core pair works per
  definition; no dead control observed. (Interactive end-to-end confirmation still needs a
  browser run — see acceptance checklist.)
- **P1 (usability):**
  1. No quality control: CloudConvert advertises quality/resolution/file-size options;
     ours always encodes JPG at fixed quality 92 with no user override. Users wanting
     smaller files must leave for Compress Image.
  2. No dimension/resize control at conversion time; oversized AVIF is rejected rather
     than offered a downscale path (Resize Image is only linked, not integrated).
  3. Fixed white-matte background for transparency with no preview note in the widget
     itself (explained on the landing page/FAQ, but the app widget shows only generic
     limit text).
- **P2 (polish):**
  1. Competitor shows per-format explainer cards inline at the converter; ours carries
     that content further down the landing page — fine, no change required.
  2. Filename keeps source basename with new extension on both tools; CloudConvert's
     naming convention is unverified (blocked) so no parity claim is made.

## Intern implementation spec

Build or change only what is listed; keep all copy original (do not lift CloudConvert text).

1. **Keep the current pipeline untouched** (`avif-to-jpg` definition, worker flow,
   quality-92 + white-matte + sRGB + strip behaviour). No bug was found; do not refactor
   the codec path in this task.
2. **Optional quality control (if tasked):** add a single "Quality" setting to the
   `avif-to-jpg` tool fields (integer 1–100, default 92, labelled e.g. "JPG quality").
   Plumb through existing `fields` → worker `encode(image, 'jpg', quality)` path (already
   supported by `prepareOutput`). Validate out-of-range input with the existing
   `settings` message. If this is out of scope, skip — fixed 92 remains correct.
3. **Transparency note in widget:** surface the existing output note ("JPG is lossy.
   Transparent pixels are composited on white.") as a static hint under the Convert
   button in the app workspace so users see it before converting, not only on the
   landing page.
4. **Oversize guidance:** when the `dimensions` error fires, append the existing
   Resize-Image suggestion (link `/image-tools/resize-image/`) to the error surface if
   the workspace supports contextual links; otherwise leave the message as-is.
5. **Responsive / keyboard / a11y:** file input must be keyboard-reachable with a visible
   focus ring; drag-and-drop area must expose the same action as the Choose button;
   Convert and Download buttons must be real `<button>`s with disabled-while-busy states
   and aria-live result announcement ("Your image is ready to download."). Layout must
   hold at 360 px width with the dropzone full-bleed.
6. **Edge cases to handle (already in code — add regression coverage, do not change):**
   - Transparent AVIF → opaque JPG on white, same display dimensions.
   - Animated AVIS brand (`avis`) → `sequence` rejection message, no partial output.
   - HDR/wide-gamut AVIF → 8-bit sRGB export (slight highlight/saturation shift allowed).
   - >16 MB, >4,096 px/side, or >12.5 MP inputs → limit message, no worker hang.
   - Corrupt/non-AVIF renamed to `.avif` → `invalid` message.

## Acceptance checklist

- [ ] `rgba.avif` uploaded on `/app/avif-to-jpg/` converts and downloads a `.jpg`
  (opaque, white matte where transparent, original display dimensions).
- [ ] Downloaded filename is `<basename>.jpg` (e.g. `rgba.jpg`) and opens as valid JPEG.
- [ ] Animated AVIS sample (if available) is rejected with the sequence message; no file downloads.
- [ ] Oversized/over-MP AVIF is rejected with the dimensions message.
- [ ] Invalid file renamed to `.avif` shows the invalid-file message.
- [ ] Convert-while-busy is disabled; result announces "Your image is ready to download."
- [ ] Keyboard-only flow (Tab to Choose → Enter, Convert, Download) works with visible focus.
- [ ] 360 px viewport: dropzone, buttons, and result preview usable without horizontal scroll.
- [ ] If quality control was added: default 92; changing it visibly changes output size;
      out-of-range input shows the settings message.

## Evidence and blockers

- Screenshots: **none captured** — no browser is attached to this audit session
  (`tabs.list` returned `connected: false`), so interactive screenshots were impossible.
  Directory `.scratch/workflow-audits/avif-to-jpg/` created and empty. Do not treat as
  verified; a browser-attached re-run should capture: competitor landing, competitor
  upload/configure/processing/result, our landing, our app pre/post-convert, downloaded
  JPG properties.
- Competitor download observed: **NO** (blocked — upload could not be performed without
  a browser; no file was uploaded, no Convert clicked, no paywall/login wall encountered
  or bypassed).
- Verified instead: competitor landing + format-pair widget + upload affordances + info
  cards (fetched HTML/markdown 2026-12-10, HTTP 200); our public + app pages (dev server
  fetch, HTTP 200); conversion semantics from source (`image-codecs.ts` quality-92 /
  white-matte / sRGB / strip; `image-tool.ts` messages, limits, labels; `formats.ts`
  16 MB / 4,096 px / 12.5 MP caps; `process-image.ts` filename + timeout behaviour).
- Fixture `tests/fixtures/image-tools/rgba.avif` confirmed present (491 bytes, AVIF
  media type). Transparency rendering of the output JPG was reasoned from code, not
  visually confirmed — needs the browser re-run.
- No credentials used; no paywall encountered (never reached that step).
- Competitor copy above is paraphrased; only short control labels ("Select File",
  "Select your file to convert") are quoted verbatim as labels.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
