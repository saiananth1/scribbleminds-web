# Workflow audit — gif-to-tiff (Convert GIF to TIFF, image)

- Slug: `gif-to-tiff`
- Category: image conversion pair (GIF → TIFF)
- Scribbleminds public route: `/image-tools/gif-to-tiff/`
- Scribbleminds app route: `/app/gif-to-tiff/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/gif-to-tiff` (live, guest, 200 OK; `https://cloudconvert.com/image-converter` fallback not needed)
- Fixture used: `tests/fixtures/image-tools/rgba.gif` (48×24, transparency; 155 B). Edge: `tests/fixtures/image-tools/motion.gif` (48×24, 3 frames, 397 B)
- Access state: competitor = guest, conversion blocked by credits wall; ours = local dev server, no login
- Date of audit: 2026-12-10

## Competitor workflow, step by step (observed via headless Chromium + Playwright)

1. **Landing.** Title “GIF to TIFF Converter” with a one-line blurb (online conversion, supported formats, resolution/quality/size options). Two format cards (GIF → TIFF) that open pickers, a dropzone (“Select your file to convert / or drop your file here”), a “Select File” split button with a source dropdown chevron, and two info cards describing each format (GIF: 256-color animation-capable; TIFF: container for bitmap/vector, layers, header info). Paraphrased; no copy taken.
2. **Upload.** `set_input_files` with `rgba.gif` stays on the same URL. File row appears: `rgba.gif | 155 B · GIF Image`. Row controls: `Convert | GIF | TIFF | Options`. Page status line: `1 file ready to convert`. Global actions below: `Convert with AI`, `Add more files`, `Convert`.
3. **Configure.** Per-file output button (`TIFF`) opens a format picker grouped as Audio / Document / Image / Vector / Video with entries including AVIF, BMP, EPS, GIF, ICO, JPG, ODD, PNG, PS, PSD, TIFF, WEBP. The `Options` button is present per file; clicking it in the headless run produced no new dialog text in the DOM snapshot (no `[role=dialog]` content change, page text unchanged), so option fields (if any) are unverified — see Blockers.
4. **Processing.** Clicking the main `Convert` button does not start a real job as guest: a banner appears reading (paraphrased) “Conversion credits exceeded — daily limit of 10 credits exceeded — buy credits to continue”, and the file row flips to `FAILED — account has run out of conversion credits`. One earlier run instead bounced to `/gif-converter` with “Please select output format”; the stable end-state on retry is the credits wall.
5. **Result / download.** No `Download` button ever renders in the guest-blocked state. `expect_download` + click on “Download” times out. No file is received. Filename/format/size therefore unobserved.
6. **Reset / add-more / continue.** `Add more files` and `Convert with AI` remain visible but were not exercised further (each attempt would consume credits / require account). No “start over” control was reached because no successful conversion completed.

## Control inventory (competitor, landed + post-upload DOM)

| Label | Type | Default / options | What happens (observed) |
|---|---|---|---|
| GIF (input card) | button (popover trigger) | fixed to GIF on this URL | Opens input-format picker (not changed during audit) |
| TIFF (output card) | button (popover trigger) | fixed to TIFF on this URL | Opens output-format picker |
| Select File | button | — | Opens file chooser |
| Source chevron (next to Select File) | dropdown-menu trigger | — | Not opened (likely URL/cloud sources); untested |
| Hidden `input[type=file]` | file input, `multiple` | — | Accepted `rgba.gif` upload |
| Per-file `TIFF` | button (popover trigger) | AVIF/BMP/EPS/GIF/ICO/JPG/ODD/PNG/PS/PSD/TIFF/WEBP + groups | Opens format list; selection not committed (would need paid Convert) |
| Per-file `Options` | button | unknown | Click → no visible dialog/fields captured; unverified |
| Per-file `Convert` (row) / global `Convert` | button | — | Triggers credit check → FAILED wall as guest |
| Convert with AI | button | — | Visible; not clicked |
| Add more files | button | — | Visible; not clicked |
| Buy credits | link/button in wall banner | — | Visible in FAILED state; not followed |
| Nav: Tools, API, Pricing, Sign in, Sign up | links/buttons | — | Not followed |

Validation observed: unsupported-flow message once (“Please select output format” on `/gif-converter`); hard block otherwise is the credits wall, not a file-type error (the 155 B GIF was accepted for listing).

## Download behaviour (competitor)

- Observed: **No.** No download started; no `Download` control rendered after Convert. Reason: guest daily conversion-credit limit exhausted (“10 conversion credits exceeded / out of conversion credits”), with a “Buy credits” prompt. Filename, bytes, ZIP-vs-single, and post-download actions (Share/Print/Continue) are therefore unverified and must not be treated as requirements.

## Errors / limits (competitor, observed)

- Guest quota: 10 conversion credits/day; over-quota jobs fail immediately with a banner + per-file FAILED state.
- No dimension/frame-limit text was reached (tiny fixture accepted for listing).
- Sign-in / paywall beyond the credits banner was not explored (no credentials used).

## Our current workflow (Scribbleminds today, observed on dev server)

- **Public landing** (`/image-tools/gif-to-tiff/`): H1 “Convert GIF to TIFF”, “Supported files and limits” panel, “Source image — Choose GIF or drag files here — GIF (.gif) · 1 file · 16 MB per file”, marketing sections (how it works, transparency/color, encoding/file-size, privacy/metadata, companions, platform support), 4-step how-to, FAQ, related tools. **App page** (`/app/gif-to-tiff/`) is the same workspace without the marketing sections.
- **Pre-upload controls:** `Choose GIF` (file input), drag-drop zone, `Clear selection` (after file), nav/rail links. Invalid file (`/tmp/notimage.txt`) is rejected inline: “`notimage.txt` is not a supported file type. Choose GIF (.gif).”
- **Post-upload:** preview with `− / 100% / + / Fit`, filename + bytes (`rgba.gif (155 B)`), `Upload again`, prominent `Convert GIF to TIFF` button, and a notes list: browser-local processing; still + animated GIF supported; TIFF keeps transparency in one losslessly compressed page; animated input exports first displayed frame; ≤48 frames / 12M px animation budget; ≤4,096 px per side / 12.5 MP; 8-bit sRGB export with metadata stripped.
- **Processing → result:** click converts locally in ~3 s (headless). Success panel: “Your image is ready to download.” + “Your result — `rgba.tiff · 346 B · 48 × 24 px`” + `Download image` button. No options to change (by design: original dimensions, Zip-compressed 8-bit sRGB TIFF).
- **Download (verified):** `rgba.gif` → `rgba.tiff`, 346 bytes, TIFF 48×24 RGBA (Pillow check), transparency preserved. Animated edge `motion.gif` → `motion.tiff`, 340 bytes, single-frame TIFF 48×24 RGBA — first displayed frame only, as documented. Invalid-type edge shows the inline rejection above and offers no Convert path.
- **After result:** `Upload again` / `Clear selection` reset the workspace; optional “Share privately” expiring-link flow exists (not exercised — would upload the result).

## Gap analysis

- **P0 (missing/broken):** None. Upload → Convert → Download works for still and animated GIF, preserves alpha, and rejects non-GIF input with guidance.
- **P1 (usability):**
  - Competitor exposes per-job knobs (output picker, `Options`, AI assist, batch add). Ours intentionally fixes output = TIFF at source dimensions with lossless Zip; this matches the published spec (original-dimensions, first-frame) and should stay — do not add a format picker to this page.
  - Competitor’s failure mode is a paid-credits wall; ours fails locally with actionable text. Keep ours; no change.
- **P2 (polish):**
  - Preview zoom (`−/+/Fit`) is functional but its state is subtle; keep as-is unless editing-tool standards change it.
  - The notes list is the only “options” surface — accurate and sufficient. No further settings UI needed for this pair.

## Intern implementation spec (build/keep without re-reading competitor)

- **Keep the exact current flow:** 1-file `.gif` input (16 MB max) → preview + notes → `Convert GIF to TIFF` → success panel (`Your image is ready to download.` / `{base}.tiff · {bytes} · {w} × {h} px`) → `Download image` → optional Share/Upload-again. No output-format selector, no quality slider, no resize fields on this page.
- **Fixed export contract:** first displayed frame only (coalesce frame deltas/disposal first); original display width/height; single-page 8-bit sRGB TIFF, Zip (Deflate) compression, alpha preserved; strip EXIF/GPS/ICC/auxiliary metadata. Enforce ceilings: 4,096 px per side, 12.5 MP, 48 frames / 12M full-frame px for animation, 16 MB input — reuse the shared image error strings (`invalid`, `dimensions`, `encode`, `timeout`, `worker`).
- **Copy (original wording, do not lift competitor text):** keep H1 “Convert GIF to TIFF”, chooser “Choose GIF”, limits line “GIF (.gif) · 1 file · 16 MB per file”, notes covering still+animated support, first-frame rule, transparency kept, dimension budgets, 8-bit sRGB + metadata removal, and how-to steps ending in “Save your .tiff output using the download button”.
- **Responsive/keyboard/a11y:** file input reachable by keyboard; Convert and Download are real buttons; error/success text announced in the workspace; preview zoom controls labelled; marketing sections below the fold on mobile.
- **Edge cases to handle:** transparent GIF → RGBA TIFF (verified); animated GIF → still TIFF frame 1 (verified, single frame); oversize/dimension breach → `dimensions` message with Resize/Compress pointer; non-GIF → “not a supported file type. Choose GIF (.gif).”; corrupt encode → `encode` message. Never upload bytes except via explicit Share flow.

## Acceptance checklist

- [ ] Dropping `rgba.gif` shows preview, `rgba.gif (155 B)`, notes, and an enabled `Convert GIF to TIFF`
- [ ] Convert yields “Your image is ready to download.” and `motion.tiff`/`rgba.tiff` result line with correct `w × h`
- [ ] `Download image` saves `{base}.tiff`; Pillow/reader reports TIFF, same dimensions as source display size, RGBA when source has transparency
- [ ] `motion.gif` (animated) exports exactly 1 frame (first displayed frame), documented in notes
- [ ] Non-GIF file shows “not a supported file type. Choose GIF (.gif).” and no Convert success
- [ ] Files >16 MB or beyond 4,096 px / 12.5 MP / 48-frame budgets show the `dimensions` guidance, not a hang
- [ ] No network upload during convert (Share flow excepted); metadata stripped
- [ ] Keyboard-only path (Tab → Choose → Convert → Download) works; public and `/app/` routes agree

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/gif-to-tiff/`): `competitor-01-landing.png`, `competitor-02-uploaded.png`, `competitor-03-after-upload-full.png`, `competitor-04-options.png`, `competitor-04b-format-picker.png`, `competitor-04c-preconvert.png`, `competitor-05-processing.png`, `competitor-06-result.png`, `competitor-07-download-blocker.png` (credits wall), `ours-01-public-landing.png`, `ours-01-app-landing.png`, `ours-02-uploaded.png`, `ours-02b-preconvert.png`, `ours-03-result.png`, `ours-04-edge-animation.png`, `ours-05-edge-invalid.png`; DOM dumps `competitor-controls.json`, `competitor-options.json`, `competitor-log.json`, `ours-controls.json`; verified outputs `ours-download-rgba.tiff` (346 B, 48×24 RGBA), `ours-download-motion.tiff` (340 B, single-frame 48×24 RGBA).
- Competitor download observed: **No** — guest credits exhausted; Convert ends in FAILED + “Buy credits” prompt. No filename/size/prompts to record.
- Ours download observed: **Yes** — two TIFFs verified above with preserved dimensions/alpha and first-frame behaviour.
- Blockers / unverified: (1) competitor `Options` panel fields — click surfaced no dialog content in headless DOM, contents unknown; (2) competitor successful-convert path, result screen, filename/format/size, ZIP-vs-single, Share/Print/Continue, `Add more files`, `Convert with AI`, and sign-in flow — all gated behind the paid-credits wall and not exercised; (3) in-app browser tab unavailable in this session, so evidence was gathered with headless Playwright instead of the attached-browser flow — page states are equivalent but screenshots are file artifacts, not live tabs.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
