# Workflow audit — avif-to-gif (Convert AVIF to GIF, image)

- Slug: `avif-to-gif`
- Category: image (conversion pair)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/avif-to-gif/ (HTTP 200)
- Scribbleminds app route: http://127.0.0.1:4321/app/avif-to-gif/ (HTTP 200)
- Competitor: CloudConvert, URL actually used: https://cloudconvert.com/avif-to-gif (live, HTTP 200, no redirect needed)
- Fixture: `tests/fixtures/image-tools/rgba.avif` (491 bytes, ISO Media AVIF, transparency pair-relevant edge case)
- Access state: guest (no login, no credentials used)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed state is the pre-upload landing/converter page only. No file was uploaded and no conversion was run (no interactive browser was attached to this session — see Blockers). Steps below describe what the page exposes before upload; post-upload steps are marked unverified.

1. **Landing / converter hero.** Heading "AVIF to GIF Converter" with intro text stating files convert online and that resolution, quality, and file size can be controlled via options. Two format cards side by side: "AVIF" (left, input) and "GIF" (right, output) with a convert-direction control between them (rendered disabled in the pre-upload state).
2. **Upload screen.** A dropzone card: heading "Select your file to convert", subtext "or drop your file here", a primary "Select File" button plus a file-source dropdown (chevron button), and a hidden multi-file `<input type="file">`. No file selected yet, so no file list, no options panel, and no Convert action is shown at this stage.
3. **Configure screen (unverified).** The intro copy promises options controlling image resolution, quality, and file size, which on this converter family normally appear after a file is chosen. Not observed for this pair — no upload was performed.
4. **Processing state (unverified).** Not observed.
5. **Result screen (unverified).** Not observed — result list, preview, and per-file actions could not be reached.
6. **Download behaviour (unverified).** No Download was clicked; filename, format, size prompts, ZIP-vs-single behaviour, and any guest download limits, login wall, or paywall could not be recorded. Nothing here should be treated as verified.
7. **Reset / add-more / start-over (unverified).** Not observed.
8. **Format info cards.** Below the dropzone, two cards describe AVIF (modern codec, high compression efficiency, web/mobile use) and GIF (256 colors, lossless compression technique, text support, small animations, web publishing use), each linking to its family converter page (`/avif-converter`, `/gif-converter`).
9. **Error and limit behaviour (unverified pre-upload).** No AVIF-specific size, dimension, or animation limits are shown on the landing state. Guest conversion quotas, error messages, and invalid-file handling were not exercised.

## Control inventory

All controls below are from the pre-upload page source; short labels only. Post-upload controls (options, convert, download) were not reachable.

| Control | Type | Default / options | What happens (observed or blocked) |
| --- | --- | --- | --- |
| Input format card "AVIF" | Button (opens format picker) | Fixed to AVIF on this URL | Blocked: picker not opened (no interactive browser) |
| Output format card "GIF" | Button (opens format picker) | Fixed to GIF on this URL | Blocked: picker not opened |
| Direction control (rotate icon) | Button, rendered disabled pre-upload | convert operation | Disabled in observed state; purpose not clickable |
| "Select File" | Primary button | — | Opens file picker in a real browser; blocked here |
| File-source chevron | Dropdown button | Source choices (e.g. URL/cloud entries on this converter family) | Blocked: menu not opened, entries unverified |
| Dropzone ("or drop your file here") | Drag-and-drop target | — | Blocked: no drop performed |
| Hidden file input (`multiple`) | File input | — | Blocked: no file sent |
| "AVIF Converter" link | Link | — | Navigates to AVIF family page (not followed) |
| "GIF Converter" link | Link | — | Navigates to GIF family page (not followed) |
| Top nav: Tools, API, Pricing | Buttons/links | — | Not exercised |
| "Sign in" / "Sign up" | Links | — | Not exercised; no credentials used |
| Theme toggle | Button | — | Not exercised |
| Post-upload options (resolution/quality/file size), Convert action, Download | Unknown for this pair | — | **Blocked**: never reached; do not treat as requirements |

## Our current workflow

Verified via live page fetch (both routes HTTP 200), tool source (`src/tools/definitions/avif-to-gif/`, `src/tools/image/image-tool.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`), shared workspace component (`src/components/BrowserWorkflow.astro`), and the repo e2e suite (`tests/image-tools.spec.ts`).

1. **Upload screen (public + `/app/`).** Heading "Convert AVIF to GIF". Dropzone with "Choose AVIF" button and "or drag files here" hint. Limit line: "AVIF (.avif) · 1 file · 16 MB per file". File input accepts `.avif, image/avif`, single file only. Public page adds marketing sections, how-to steps, FAQs, sibling/related links; `/app/` route is the bare workspace shell (same converter, no editorial content).
2. **Post-selection state.** Selected file appears in a selection list with a "Clear" button; "Upload again" button is available in the preview pane. A preview stage shows the source image on a transparency checkerboard with dimension metadata. There are **no output settings fields** for this pair (no palette/dither/resize/quality controls) — the converter panel shows title, action, limitations list, and status area only.
3. **Convert.** "Convert AVIF to GIF" submit button (disabled until a valid file is chosen). Runs fully browser-local via the Magick WASM worker: still AVIF decoded (alpha included), AVIS animation sequences rejected, colors normalized to 8-bit sRGB, metadata stripped, single-frame GIF written from the first/only frame at original display dimensions. Status text announces progress; errors surface inline via the processor message map.
4. **Result.** "Your image is ready to download." Result row shows a GIF preview plus a "Download image `<base>.gif`" link (e.g. `rgba.avif` → `rgba.gif`) and an optional "Share privately" expiring-link flow (upload + host only when explicitly chosen, locked to one verified email).
5. **Download behaviour.** Direct browser download of the `.gif` blob; no account, no paywall, no ZIP (single-file tool). Filename derives from the source basename with duplicate-safe suffixing.
6. **Errors and limits (from source, user-visible copy).**
   - Accepts only `.avif`; anything else: "This file could not be read as a valid image…" (invalid).
   - Animated AVIF (AVIS brand / sequence): "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported." (sequence).
   - Over 16 MB, over 4,096 px per side, or over 12.5 MP: dimensions message ("Try a smaller image or a shorter animation").
   - Encode failure / 35 s worker timeout / worker startup failure each have their own message.
   - Stated limits on-page: still AVIF only; GIF output is a 256-color palette with fully transparent or fully opaque pixels; HDR/wide-gamut tones may shift when mapped to 8-bit sRGB; metadata (GPS, camera details, ICC) removed.

## Gap analysis

- **P0 (missing/broken):** None found at the workflow level. The pair converts end to end (covered by the repo's matrix e2e: `avif → gif` downloads `rgba.gif`, verified `gif` format, 48×24 dimensions, red-pixel color, transparent pixel alpha 0).
- **P1 (usability):**
  1. No output tuning for a lossy-in-practice target: the competitor's intro promises resolution/quality/file-size options, while ours offers zero settings for this pair (no color-count/dither hint, no resize shortcut in-flow). A photo/gradient AVIF will band posterize to 256 colors with no guidance at convert time beyond static FAQ text.
  2. No interactive verification was possible in this audit (browser not attached): competitor upload → options → processing → result → download, and our own live upload of `rgba.avif`, were not click-tested in this pass. Treat competitor post-upload claims above as unverified.
- **P2 (polish):**
  1. Our public page says "keeps animation timing when fed animated WebP" inside the GIF encoding section — a copy-paste remnant on an AVIF-input page (AVIF input is still-only; AVIS is rejected). Minor copy inconsistency.
  2. Screenshot evidence missing (same browser blocker); this audit relies on fetched markup + source + e2e suite.

## Intern implementation spec

Build or change exactly the following; no competitor assets or copy are to be reproduced.

1. **States to keep:** dropzone → selection list (Clear / Upload again) → disabled-until-valid "Convert AVIF to GIF" → status → single result row (preview + `Download image <base>.gif` + Share privately). Single file, `.avif` only, 16 MB cap.
2. **Do not add settings fields** unless a follow-up ticket asks: this pair intentionally has no options panel. If options are ever added, the first candidates are output width/height clamp (within 4,096 px / 12.5 MP) and a dither toggle — not free-form quality (GIF has no quality parameter in this engine; `prepareOutput` sets no GIF-specific quality).
3. **Wording (original, may reuse verbatim):** title "Convert AVIF to GIF"; limits list = still-AVIF note + GIF 256-color/1-bit-transparency note + 4,096 px / 12.5 MP note + 8-bit sRGB + metadata-removed note; errors from `imageMessages` (`invalid`, `sequence`, `dimensions`, `encode`, `timeout`, `worker`).
4. **Transparency rule to document in-page (already present, keep):** semi-transparent AVIF pixels snap to fully clear or fully opaque in GIF; feathered shadows become hard-edged; point smooth-alpha users to AVIF→PNG/WebP.
5. **Edge cases to handle (engine already does; keep covered by tests):**
   - `rgba.avif` (red + transparent) → `rgba.gif`, same display dimensions, transparent region stays transparent (alpha 0), red stays red-dominant.
   - AVIS animated AVIF → `sequence` error, no partial download.
   - Oversize (>16 MB / >4,096 px side / >12.5 MP) → `dimensions` error before encoding.
   - Wrong-type file renamed `.avif` → `invalid` error.
6. **Responsive/keyboard:** dropzone button focusable and labelled by the formats hint + error region; Convert is a real submit button with `aria-disabled` semantics via `disabled`; result download is a link with accessible name `Download image <filename>`; preview image gets alt text; status uses `role="status"`, errors use `role="alert"`.
7. **Copy fix (P2):** remove or rephrase the "keeps animation timing when fed animated WebP" clause on this page's encoding section since AVIF input is still-only.

## Acceptance checklist

- [ ] Uploading `tests/fixtures/image-tools/rgba.avif` enables "Convert AVIF to GIF" and produces a downloadable `rgba.gif`.
- [ ] Downloaded file identifies as GIF, keeps source display dimensions, red region stays red-dominant, transparent region exports transparent.
- [ ] Uploading an animated AVIS file shows the still-only `sequence` message and no download link appears.
- [ ] A >16 MB or >4,096 px-side or >12.5 MP AVIF shows the dimensions error before encoding.
- [ ] A non-AVIF file renamed to `.avif` shows the invalid-file message.
- [ ] No settings/options panel renders for this pair; limitations list includes still-only, 256-color/1-bit-transparency, dimension, and metadata-removal notes.
- [ ] Download works guest-only with no login, and "Share privately" remains opt-in only.
- [ ] Page passes keyboard-only run: choose → convert → download, with status/error announcements.

## Evidence and blockers

- **Screenshots:** none taken. Intended directory `.scratch/workflow-audits/avif-to-gif/` was created but is empty — the in-app browser was not attached to this session (`browser.not_attached`; `tabs.list` reported `connected: false`), so no tab could be opened, no file uploaded to either site, and no screenshot captured. Retry from the OpenCode desktop app to fill: `01-competitor-landing.png`, `02-competitor-options.png`, `03-competitor-processing.png`, `04-competitor-result.png`, `05-ours-landing.png`, `06-ours-converter-options.png`, `07-ours-processing.png`, `08-ours-result.png`.
- **Competitor download observed:** **No.** Guest upload/convert/download flow on CloudConvert was not exercised; any quota, login wall, paywall, filename, or format behaviour is unrecorded. Do not implement from assumptions.
- **Our live conversion clicked:** No (same blocker). Evidence instead: live routes return HTTP 200 with the expected converter copy; engine path (`imageProcessor({from:'avif',to:'gif'})` → WASM `readImages`/`convert`) and the `avif → gif` matrix e2e (format/dimensions/color/alpha assertions) cover the transparency edge case.
- **Paraphrase note:** competitor descriptions above are paraphrased; only short control labels ("Select File", "AVIF", "GIF") are quoted.
- **Files:** this audit (`docs/research/workflow-audits/avif-to-gif.md`); empty screenshot dir `.scratch/workflow-audits/avif-to-gif/`; no source files modified.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
