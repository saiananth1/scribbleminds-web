# Workflow audit — png-to-avif (Convert PNG to AVIF)

- Slug: `png-to-avif`
- Category: image conversion pair (PNG → AVIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/png-to-avif/
- Scribbleminds app route: http://127.0.0.1:4321/app/png-to-avif/
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/png-to-avif
  (direct pair URL resolves with HTTP 200 — no fallback to /image-converter needed)
- Fixture: `tests/fixtures/red-and-transparent.png` (48×24, RGBA, half red / half transparent, 109 B)
- Access state: guest (no sign-in, no payment) on both sites
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All steps below were driven for real in headless Chrome (Playwright + system
Chrome), guest session.

1. **Landing / upload screen.** Dark hero with the title, one line explaining
   the tool converts image files online and that its settings can adjust
   resolution, quality and file size. Two format cards (input PNG, output AVIF,
   each with a dropdown to change format) joined by a swap arrow. Below, a
   dropzone card: cloud-upload icon, heading "Select your file to convert",
   subtext "or drop your file here.", red "Select File" split button with a
   chevron opening alternate file sources (URL / cloud storage). Format info
   cards for PNG and AVIF sit further down the page.
2. **After upload (configure screen).** The dropzone is replaced by a file row:
   file icon, `red-and-transparent.png`, `109 B · PNG Image`, a per-file
   "Convert" indicator, an input-format badge (PNG), an arrow, an output-format
   dropdown (AVIF, changeable per file), an "Options" button, and an × remove
   button. A sticky bottom bar shows "1 file ready to convert", "Convert with
   AI", an "Add more files" split button (batch), and a large red "Convert"
   button.
3. **Options dialog** (via "Options" button, per file). Modal with sections:
   - Resolution: "Width" (px) and "Height" (px) numeric fields, blank by
     default (= keep source dimensions), each with helper text.
   - Image: "Strip" Yes/No radio (default: No), described as removing embedded
     metadata such as EXIF.
   - "Apply" (confirm) and × (close) controls. No quality slider was present
     in this dialog for the PNG→AVIF direction.
4. **Processing.** Clicking the large "Convert" button started the job, then
   the run hit the guest quota wall (see below) — no progress bar or result
   state was observable for this file.
5. **Result / download behaviour.** BLOCKED — no result screen, no Download
   button, no file. The page showed a banner: "Conversion credits exceeded —
   Your daily limit of 10 conversion credits exceeded. You can buy credits to
   continue using this service." with a "Buy credits" button, and the file row
   showed "FAILED — Your account has run out of conversion credits". The
   bottom bar still offered "Add more files" / "Convert" (both gated behind
   the same quota). No filename, size prompt, ZIP, Share, Print or
   start-over behaviour could be observed past the wall.
6. **Reset / add-more / error behaviour.** × on the file row removes the file
   (returns toward the empty/upload state); "Add more files" allows batch
   upload. The only error observed was the credit-exhaustion failure above.
   Invalid-file and oversize-file handling were not reachable without spending
   credits and are recorded as unverified.

## Control inventory (competitor, as observed)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Input format card (PNG) | dropdown button | PNG | opens format picker (not clicked — pair page already correct) |
| Output format card (AVIF) | dropdown button | AVIF | opens format picker (not clicked) |
| Select File | split button + chevron | — | opens OS picker; chevron opens alternate sources (URL/cloud) |
| Dropzone | drag target | — | uploading via file input works; row appears |
| File row (name/size/type) | status display | — | shows `109 B · PNG Image` |
| Per-file Convert indicator | status | — | static label pre-conversion |
| Input badge (PNG) | display | — | fixed source badge |
| Output dropdown (AVIF) | select | AVIF | changeable per file (options not enumerated) |
| Options | button → modal | — | opens Resolution + Strip dialog described above |
| Width / Height | numeric text fields, px suffix | blank (= source size) | free-form pixel entry |
| Strip Yes/No | radio pair | No | metadata-removal toggle |
| Apply | dialog confirm button | — | closes dialog, keeps settings (assumed; post-convert blocked) |
| × (file row) | remove button | — | removes file |
| Add more files | split button | — | batch upload (not exercised past quota) |
| Convert with AI | secondary button | — | not clicked |
| Convert (large, bottom bar) | primary button | — | starts server-side job; hit credit wall |
| Buy credits | upsell button | — | not clicked (no credentials, no purchase) |
| Sign in / Sign up, Tools, API, Pricing | nav links | — | not followed |

## Download behaviour (competitor)

- Observed: **no** — guest quota of 10 conversion credits was already
  exhausted (this shared IP/session had no remaining free conversions), so the
  job failed before any output existed. No filename, format, size prompt, ZIP
  vs single-file, or sign-in-wall-beyond-credits behaviour could be verified.
- Free-without-signup conversion is in principle offered (the "daily limit of
  10 conversion credits" banner implies guests get 10/day), but it was not
  consumable in this session.

## Our current workflow (Scribbleminds, as observed)

Driven for real in headless Chrome against the local dev server.

1. **Public page** (`/image-tools/png-to-avif/`): editorial layout — H1, blue
   dropzone ("Choose PNG" / "or drag files here"), format/limits line ("PNG
   (.png) · 1 file · 16 MB per file"), benefit bullets (browser-local, exact
   dimensions + alpha, limits), how-it-works steps, FAQs, sibling-tool links.
2. **App page, empty state:** left tool rail, header with reset + "Sign in",
   left preview pane (zoom − / 100% / + / Fit controls, empty canvas), right
   panel: title, "Choose PNG or drag files here", "Clear selection",
   "Convert PNG to AVIF" button, "Your result" placeholder, and the behaviour
   notes list (still-PNG-only, AVIF lossy + transparency, 4,096 px /
   12.5 MP limits, 8-bit sRGB + metadata removal).
3. **After upload:** preview renders the 48×24 image on a checkerboard
   (transparency visible), filename + byte size (`red-and-transparent.png
   (109 B)`), "Upload again" button, "1 file selected." in the right panel.
   No quality/size/format settings are offered — encoding is fixed.
4. **Convert:** one click runs fully local (ImageMagick WASM) conversion in
   ~seconds. Result panel: "Your image is ready to download.", "Your result"
   card showing `red-and-transparent.avif · 515 B · 48 × 24 px` with
   "Download image" (link) and "Share privately" buttons.
5. **Download:** works, no account. File saved as `red-and-transparent.avif`
   (basename preserved, `.avif` extension), 515 bytes, magic bytes
   `ftypavif` — a valid AVIF, dimensions preserved at 48×24. (Output is larger
   than the 109 B input here only because the fixture is a near-empty
   synthetic PNG; not a defect.)
6. **Edge cases tested on ours:**
   - Animated PNG (2-frame APNG generated for the audit): after Convert, an
     inline error — "Choose a still PNG, AVIF or HEIC image. Image sequences
     in these formats are unsupported." No silent first-frame export.
     Screenshot: `ours-app-apng.png`.
   - Invalid file (text file renamed `fake.png`): accepted at pick time, then
     after Convert an inline error — "This file could not be read as a
     supported image. Choose a valid file in one of the listed formats."
     Screenshot: `ours-app-invalid.png`.
   - Transparency (pair-relevant): checkerboard preview shows the transparent
     half pre-convert; output is a single 48×24 AVIF (alpha preserved per the
     fixed quality-85 AVIF encode path; pixel-level alpha re-verification was
     not run).
7. **Share privately** flow (expiring link, verified-email recipient) was
   visible but not exercised — requires sign-in; recorded as unverified.

## Gap analysis

**P0 (missing/broken)** — none found. Upload → convert → download works
end-to-end for the fixture, APNG is rejected loudly, invalid files produce a
clear error.

**P1 (usability, vs competitor)**
1. No output-dimension controls: CloudConvert offers Width/Height overrides;
   ours always exports at source dimensions (oversize files must go through
   Resize image first). This matches the documented design, but the convert
   panel could link oversize rejections directly to Resize image.
2. No metadata-strip toggle: CloudConvert exposes Strip Yes/No; ours always
   strips (documented in the notes list). No change needed unless users ask —
   but the fixed behaviour should stay prominent, as it is today.
3. No batch conversion: competitor supports "Add more files" multi-file jobs;
   ours accepts exactly 1 file. Consistent with the single-file pair-tool
   design; not a defect, noted for parity.
4. Competitor quality/resolution/file-size guidance lives in one Options
   dialog; ours spreads the same facts across the notes list + FAQ. Fine, but
   keep the fixed "quality 85" value user-visible (currently only in FAQ copy).

**P2 (polish)**
- Result card already shows filename · size · dimensions — at parity with or
  better than what the competitor result row was expected to show.
- The tiny-fixture output (515 B > 109 B in) is expected; no action.
- `convert buttons` naming: the right-panel Convert button and the three
  repeated headings are visually redundant ("Convert PNG to AVIF" ×3 on the
  public page hero) — cosmetic only.

## Intern implementation spec

No functional rebuild is needed for this pair tool — it already converts,
validates, and downloads. The spec below locks the current behaviour so a
fresh implementation reproduces it exactly.

1. **Routes & inputs.** Public page `/image-tools/png-to-avif/` (editorial +
   dropzone linking into the app flow) and app page `/app/png-to-avif/`.
   Accept exactly 1 file: extension `.png`, MIME `image/png`, max 16 MB.
   Base output filename from input basename, sanitised, extension replaced
   with `.avif`; de-duplicate with `-2`, `-3` suffixes if needed.
2. **Decode & validate (browser-local, WASM).**
   - Identify bytes by magic: PNG signature required. If an `acTL` chunk is
     found before `IDAT` → reject with the still-image message: "Choose a
     still PNG, AVIF or HEIC image. Image sequences in these formats are
     unsupported."
   - Non-image bytes → "This file could not be read as a supported image.
     Choose a valid file in one of the listed formats."
   - Dimension guard: width/height each ≤ 4,096 px and w×h ≤ 12.5 MP, else
     the dimensions message ("Try a smaller image…") and point at Resize
     image. Single frame only (read frame count 1).
3. **Encode (fixed, no user settings).** 8-bit sRGB, alpha preserved, AVIF
   quality fixed at 85 (lossy). Strip all metadata (EXIF/GPS/ICC). Verify the
   output re-identifies as AVIF before offering download; on failure show the
   encode message.
4. **Result UI.** Success line "Your image is ready to download." Result card:
   `{basename}.avif · {bytes} · {w} × {h} px`, primary "Download image"
   control + secondary "Share privately". Keep source dimensions always;
   offer zoom (−/100%/+/Fit) and checkerboard transparency preview
   pre-convert. Keep "Upload again" (re-pick) and "Clear selection" affordances.
5. **Notes list (keep verbatim meaning, original wording):** still-PNG-only
   with GIF/WebP redirect for animation; AVIF lossy + keeps transparency;
   4,096 px / 12.5 MP ceilings; 8-bit sRGB + metadata removal.
6. **Responsive/keyboard/a11y.** Dropzone keyboard-focusable with visible
   focus; file input labelled "Choose PNG"; inline errors announced via
   aria-live; dialogs (Share) trap focus and close on Escape; zoom controls
   real buttons; result card reachable by keyboard after conversion.
7. **Edge cases to handle:** APNG (reject, never first-frame); corrupt/truncated
   PNG; 0-byte file; `.png` extension with non-PNG bytes; CMYK-source PNGs;
   16-bit/channel-depth PNGs (normalise to 8-bit sRGB); images exactly at the
   4,096 px / 12.5 MP boundary (accept); above (reject with guidance).

## Acceptance checklist

- [ ] Uploading `tests/fixtures/red-and-transparent.png` shows a
  transparency-checkerboard preview with filename + byte size.
- [ ] Clicking Convert produces `red-and-transparent.avif` at 48×24 with the
  success line and filename · size · dimensions in the result card.
- [ ] Downloaded bytes start with `ftypavif` (valid AVIF container).
- [ ] No quality/size/format settings are shown; encoding is fixed quality-85
  AVIF with alpha (matches FAQ copy).
- [ ] 2-frame APNG is rejected after Convert with the still-image message; no
  partial download is offered.
- [ ] Non-image `.png` file is rejected after Convert with the invalid-file
  message.
- [ ] Files > 16 MB are refused at selection; images > 4,096 px per side or
  > 12.5 MP are rejected with the dimensions message.
- [ ] Download works with no sign-in; "Share privately" remains behind
  sign-in without breaking the guest flow.
- [ ] Keyboard-only flow (pick → convert → download) works; errors announced.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/png-to-avif/`):
  `competitor-landing.png` (hero + dropzone), `competitor-uploaded.png`
  (file row + bottom Convert bar), `competitor-options.png` (Resolution +
  Strip dialog), `competitor-processing.png` + `competitor-result.png` (credit
  wall + FAILED row), `ours-public-landing.png`, `ours-app-landing.png`,
  `ours-app-uploaded.png`, `ours-app-result.png`, `ours-app-apng.png`
  (sequence error), `ours-app-invalid.png` (invalid-file state).
- Download observations: competitor — **no** (guest credit quota exhausted:
  "daily limit of 10 conversion credits exceeded", job FAILED, Buy-credits
  upsell; no login attempted, no purchase made). Ours — **yes**:
  `ours-download-red-and-transparent.avif`, 515 B, `ftypavif`, 48×24.
- Blockers / unverified: competitor post-convert result screen, download
  filename/format prompts, ZIP vs single, Share/Print/Continue actions,
  invalid/oversize handling, and the exact effect of Options → Apply (all
  gated behind the credit wall; described UI only up to the Convert click).
  Our Share-privately flow unverified (needs sign-in). Browser-driven audit
  used headless system Chrome via Playwright because no interactive browser
  session was attached; all observations above are from real page runs, and
  anything not run is marked blocked rather than inferred.
- Source references (read-only, no code changed): fixed AVIF quality 85 in
  `src/tools/image/image-codecs.ts` (`prepareOutput`), still-image rejection
  via `acTL`/sequence detection in `identify()` + `imageMessages.sequence` in
  `src/tools/image/image-tool.ts`, limits in `src/tools/image/formats.ts`.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
