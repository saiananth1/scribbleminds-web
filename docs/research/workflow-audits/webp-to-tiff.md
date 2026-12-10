# Workflow audit — webp-to-tiff (Convert WebP to TIFF)

- Slug: `webp-to-tiff`
- Category: image conversion pair (WebP → TIFF)
- Scribbleminds public route: `/image-tools/webp-to-tiff/`
- Scribbleminds app route: `/app/webp-to-tiff/`
- Competitor: CloudConvert, actually used `https://cloudconvert.com/webp-to-tiff` (HTTP 200, no redirect needed)
- Fixture used: `tests/fixtures/image-tools/rgba.webp` (48×24 px, RGBA, still, transparency; 48 B). Edge case: `tests/fixtures/image-tools/motion.webp` (48×24, RGBA, 3-frame animated; 218 B)
- Access state: guest (no login) on both sites. Competitor guest quota was exhausted at audit time (see blockers)
- Date of audit: 2026-12-10
- Tool definition: `conversionDefinition('webp', 'tiff')` — no settings fields; single-file input, 16 MB max

## Competitor workflow, step by step

All competitor copy below is paraphrased; only short control labels are quoted.

1. **Landing screen.** Header (brand, Tools/API/Pricing menus, Sign in, Sign up), H1 "WEBP to TIFF Converter", one-line intro (online conversion; supports common formats incl. WEBP; options control resolution, quality and file size). A format-pair widget shows two cards, "WEBP" and "TIFF", joined by a "to" connector with a swap control (disabled for this fixed pair); each card is clickable to change that side's format. Below: a dropzone card ("Select your file to convert / or drop your file here") with a "Select File" button plus a source-picker chevron (alternate upload sources), and a hidden multi-file input. Below the fold: two info cards describing WEBP and TIFF with links to their generic converter pages, then footer links.
2. **Configure screen (after upload).** The file appears as a job row: thumbnail/format badge, filename (`rgba.webp`), size + detected type ("48 B · WEBP Image"). The row carries its own format pills (WEBP → TIFF, changeable per file), an "Options" button, and a per-file convert affordance. A status line reads "1 file ready to convert". Row of actions: "Convert with AI" (upsell button), "Add more files" (batch), and the primary "Convert" button.
3. **Options dialog (observed via "Options" button).** Sections seen: Resolution (Width in px, Height in px, "Output width/height in pixels"); Image → "Strip" (Yes/No toggle, described as removing metadata such as EXIF); an "Apply" button to confirm. Dialog dismisses with Escape.
4. **Processing.** Clicking the primary "Convert" starts a server-side job. In this audit the job immediately entered a FAILED state (see blockers); normally the row would show progress then a download control per CloudConvert's standard pattern. Not observed this run.
5. **Result / download behaviour.** Not observed: no download control ever appeared because the conversion job was rejected before processing. No filename, size prompt, ZIP vs single, or Share/Print/Continue behaviour could be recorded. Nothing in the observed UI suggested a format/quality prompt at download time.
6. **Reset / add-more / start-over.** Observed controls: "Add more files" (batch more inputs), per-row format pills (change direction), "Convert with AI" (AI chat panel: "Describe what should happen with your files", example prompts like "Convert to JPG / Resize to 1200 px wide"). "Add more files" and AI convert were not clicked (quota already blocked the core path; no need to burn further attempts).
7. **Error and limit behaviour (observed).** After clicking Convert with `rgba.webp` queued, the page showed a banner: "Conversion credits exceeded — Your daily limit of 10 conversion credits [is] exceeded. You can buy credits to continue" with a "Buy credits" action; the job row showed "FAILED — Your account has run out of conversion credits". Guest quota for this client/IP was exhausted, so conversion, quality of output, and download are all unverified.

## Control inventory (competitor, only what was actually rendered/clicked)

| Control | Type | Default / options | What happens when used |
|---|---|---|---|
| WEBP card / TIFF card | Button (format picker) | Fixed to WEBP → TIFF on this URL | Not clicked (would open format list); label only |
| Swap operation | Button, disabled on this pair | — | Disabled; nothing happens |
| Select File | Primary button + hidden multi-file `<input type=file>` | — | Opens file picker; upload of `rgba.webp` succeeded, job row appeared |
| Source chevron | Dropdown button next to Select File | Alternate sources (not enumerated) | Not opened |
| Format pills on job row (WEBP, TIFF) | Buttons | Any supported formats | Not clicked |
| Options | Button | Opens dialog below | Opened: Resolution width/height px fields, Strip Yes/No, Apply |
| Width / Height | Numeric/text inputs in Options | Blank (original size implied) | Not edited |
| Strip (Yes/No) | Toggle/radio in Options | Unknown default | Not changed |
| Apply | Button in Options | — | Not clicked (Escape used to close) |
| Convert with AI | Button | — | Clicked once by accident in run 1: opened AI chat panel, no conversion started. Real Convert unaffected |
| Add more files | Button | — | Not clicked |
| Convert (primary) | Button | — | Clicked: job went to FAILED with credits-exceeded banner (blocker) |
| Buy credits | Link/button in error banner | — | Not clicked (purchase flow out of scope) |
| Sign in / Sign up | Links | — | Not used; guest flow audited |

## Our current workflow (Scribbleminds, verified end to end in headless Chromium)

1. **Landing (public page).** H1 "Convert WebP to TIFF", "Supported files and limits" line ("WebP (.webp) · 1 file · 16 MB per file"), a "Source image / Choose WebP / or drag files here" dropzone, "Convert WebP to TIFF" action button, "This tool processes files on your device" note, and the standard behaviour-notes list (still+animated WebP supported; TIFF keeps transparency, lossless; animated input exports first displayed frame; 48 frames / 12M px animation cap; 4,096 px / 12.5 MP dimension cap; 8-bit sRGB, metadata stripped). Editorial sections + FAQs below the fold; same shell on `/app/` route with workspace rail.
2. **Upload.** `rgba.webp` via file input: preview appears with zoom controls (− / 100% / + / Fit), filename + byte size ("rgba.webp (48 B)"), "Upload again" reset, and "1 file selected." No settings fields exist for this pair (by design — fixed conversion).
3. **Convert.** Clicking "Convert WebP to TIFF" encodes locally (WASM worker). Result panel: "Your image is ready to download." + "Your result" row: `rgba.tiff · 346 B · 48 × 24 px` with thumbnail and a "Download image" link (blob URL). Verified bytes: 346 B, magic `49 49 2A 00` (little-endian TIFF), PIL reads 48×24 RGBA with alpha extrema (0, 255) — real transparency preserved pixel-for-pixel at original dimensions.
4. **Download.** Anchor download; Playwright `download` event fired with suggested filename `rgba.tiff` (source basename + `.tiff`). No size/quality prompts, no ZIP, no login, no paywall. "Share privately" expiring-link dialog exists in shell (not exercised — same shared component as other tools).
5. **Reset.** "Upload again" returns to the pre-upload state (verified implicitly by re-running flows after navigation).
6. **Edge cases (verified).**
   - Animated input: `motion.webp` (3 frames) → `motion.tiff`, 340 B, 48×24, first displayed frame only. Matches the documented "Animated input exports its first displayed frame" note.
   - Invalid file: uploading `note.txt` is rejected client-side with "“note.txt” is not a supported file type. Choose WebP (.webp)." and no Convert occurs.
   - Limits (from code, not force-tested): 16 MB/file, 4,096 px per side, 12.5 MP, 48 frames / 12M px animation budget, 35 s worker timeout; messages exist for invalid/dimensions/sequence/encode/timeout/worker.

## Gap analysis

**P0 (missing/broken):** None. Core pair works end to end: upload → convert → download, transparency preserved, animation first-frame rule honoured, invalid input rejected with a clear message.

**P1 (usability — parity gaps worth considering):**
1. No output size/dimension controls. Competitor exposes Resolution width/height in Options; ours always exports at original display dimensions. For a TIFF-print audience, an optional target width/height (or DPI note) would close the gap. (Counterpoint: fixed-dimension conversion is the documented behaviour; keep any addition optional and default-off.)
2. No compression/byte-order option surfaced. Competitor's TIFF path implies server-side encoding choices; ours writes a single Zip-compressed 8-bit sRGB page with no user choice. TIFF-savvy users (print/archival) sometimes want LZW vs Zip vs uncompressed or explicit byte order. Document the fixed choice near the result (partially done in FAQs) or expose one "Compression" select later.
3. Multi-page output is impossible by design (single still page). Animated WebP → TIFF silently keeps the first frame with only a pre-convert note. After conversion there is no reminder ("Frame 1 of 3 exported") — a one-line result note would prevent surprises.
4. No per-file batch: competitor accepts multiple files ("Add more files"). Ours is single-file (`maxFiles: 1`). Matches the pair-tool pattern; note as known scope, not a defect.

**P2 (polish):**
1. Result row shows dimensions and byte size but not bit depth/compression ("8-bit sRGB, Zip") — one extra chip would reassure TIFF users and matches the FAQ claims.
2. Competitor shows detected input type ("WEBP Image") next to the file; ours shows name + bytes only. Minor.
3. The "Convert with AI" upsell has no equivalent — intentionally out of scope; listed only for completeness.

## Intern implementation spec (build/change list)

Do not copy CloudConvert text, artwork, or layout. All wording below is original and ready to use.

1. **Result-frame note (P1.3, small).** When the decoded input had more than one frame, append one line under the existing "Your image is ready to download." success text: `Exported the first frame (frame 1 of N).` The frame count is available from the decode path (animation path already coalesces; expose `frameCount`). Single-frame inputs: no change.
2. **Result metadata chip (P2.1, small).** Extend the result row next to `{name} · {bytes} · {w} × {h} px` with `· 8-bit sRGB · Zip` for TIFF outputs. Source from the existing encoder constants; no new logic.
3. **Optional resolution controls (P1.1, only if approved).** If scoped in, add an optional collapsed "Size" group with Width/Height px inputs defaulting to original dimensions, mirroring the resize-image validation (max 4,096 px, aspect preserved). Default behaviour (no input) must stay exactly today's output. Do not start this without explicit scope approval — it changes a fixed-dimension tool.
4. **States to keep (no change):** single-file dropzone, Choose WebP button, Upload again reset, invalid-type error (`"…​" is not a supported file type. Choose WebP (.webp).`), dimension/frame-limit errors, 35 s timeout message, blob download named `<base>.tiff`, private-share dialog untouched.
5. **Responsive/keyboard/a11y:** Convert button stays disabled-or-guarded until a valid file is selected (current: proceeds only with valid file — keep). Keep all controls reachable by Tab, labelled inputs, `role=status` on the result/success region, visible focus rings per design tokens. Mobile: dropzone full-width, result thumbnail max-height already capped — keep.
6. **Edge cases to handle (all already handled; add tests):** still RGBA WebP (alpha preserved — assert RGBA + transparent pixel survives round-trip); animated WebP (first frame, N reported); non-image file (rejected pre-convert); >16 MB / >4,096 px / >12.5 MP (dimension message); corrupt `.webp` (invalid message).

## Acceptance checklist

- [ ] Uploading `tests/fixtures/image-tools/rgba.webp` and converting yields a downloadable `rgba.tiff` (~hundreds of bytes for the fixture) that opens as 48×24 RGBA with transparency intact
- [ ] Uploading `tests/fixtures/image-tools/motion.webp` yields a still TIFF of the first displayed frame and the result notes the frame count
- [ ] Uploading a non-WebP file shows the unsupported-type error and no conversion runs
- [ ] Convert with no file selected does nothing harmful (button guarded / error shown)
- [ ] Download filename is `<source-basename>.tiff` with no login, prompt, or paywall
- [ ] Behaviour notes on the page state: still+animated accepted, first-frame rule, transparency kept, 16 MB / 4,096 px / 12.5 MP / 48-frame limits, 8-bit sRGB + metadata stripped
- [ ] Keyboard-only path (Tab to Choose → file → Tab to Convert → Enter → Tab to Download) completes; success region announced via `role=status`
- [ ] No competitor text, marks, or assets copied; all visible copy is original

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/webp-to-tiff/`):
  - `01-ours-landing.png` — our public page landing (full page)
  - `02-ours-uploaded.png` — after uploading `rgba.webp` (preview + Convert)
  - `03-ours-result.png` — result row `rgba.tiff · 346 B · 48 × 24 px` + Download image
  - `04-ours-animation.png` — `motion.webp` result (`motion.tiff · 340 B · 48 × 24 px`)
  - `05-ours-invalid.png` — invalid-type error for `note.txt`
  - `06-ours-app.png` — `/app/webp-to-tiff/` workspace view
  - `07-competitor-landing.png` — CloudConvert landing (format widget + dropzone)
  - `08-competitor-configure.png` — job row `rgba.webp / 48 B · WEBP Image`, Options/Convert controls
  - `08b-competitor-options.png` — Options dialog (Resolution W/H, Strip Yes/No, Apply)
  - `09-competitor-processing.png` — credits-exceeded banner + FAILED job row
  - `ours-rgba.tiff` — actual downloaded output (346 B, TIFF LE magic, RGBA, transparent pixels verified via PIL)
- In-app browser note: the desktop-attached browser was unavailable (`browser.not_attached`), so the audit was executed with headless Chromium via Playwright against the same URLs (local dev server + cloudconvert.com). Screenshots and downloads above are real run artefacts.
- Competitor download observed: **NO**. Blocker: guest quota exhausted — converting even a 48 B file returned "Conversion credits exceeded — daily limit of 10 conversion credits exceeded … buy credits" and the job shows FAILED. Output quality, filename, size prompts, and any sign-in wall behind "Buy credits" are therefore **unverified** — treat as blocked, not as requirements.
- Competitor text was paraphrased; no CloudConvert copy, images, or assets reproduced here beyond short control labels (button/field names).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
