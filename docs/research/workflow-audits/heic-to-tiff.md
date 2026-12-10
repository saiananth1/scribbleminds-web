# Workflow audit — heic-to-tiff

- Slug: `heic-to-tiff`
- Title: Convert HEIC to TIFF
- Category: image (conversion pair)
- Scribbleminds public route: `/image-tools/heic-to-tiff/`
- Scribbleminds `/app/` route: `/app/heic-to-tiff/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/heic-to-tiff` (live, no redirect needed)
- Fixture used: `tests/fixtures/image-tools/still.heic` (still photo, no alpha, 514 bytes, ftyp `heic`)
- Access state: guest (no login on either site; no credentials used)
- Date of audit: 2026-12-10
- Tooling note: the in-app harness browser reported `[browser.not_attached]`, so interactive
  CloudConvert steps could not be walked in-session. Competitor landing was verified via direct
  page fetch plus a Playwright-Chromium screenshot; upload/convert/download on CloudConvert was
  NOT executed and is recorded as blocked. Our side WAS executed end to end via Playwright
  (Chromium + WebKit matrix test passed; screenshots captured with desktop Chromium).

## Competitor workflow, step by step

Observed: landing screen only (fetched HTML + screenshot). Post-upload, configure, processing,
and result screens were not reachable without the interactive browser; described below only
where the landing HTML verifiably implies them. Nothing below is invented beyond what the
page exposes.

### 1. Landing / upload screen (observed)
- Hero heading paraphrased: "HEIC to TIFF Converter", with a one-line pitch that files convert
  online and that settings can adjust resolution, quality, and file size.
- Format cards: a left card labelled HEIC (changeable via picker) and a right card labelled
  TIFF (changeable via picker), joined by a "to" connector with a swap/convert operation icon.
- Central dropzone panel headed (paraphrased) "Select your file to convert / or drop your file
  here", with a prominent "Select File" button and a secondary source dropdown (other import
  origins). A hidden multi-file `<input type="file">` backs the button.
- Below the dropzone, two explainer cards: HEIC ("High Efficiency Image File Format (HEIF)" —
  HEVC-encapsulated stills, roughly half the size of JPG, default on Apple mobiles since
  iOS 11) and TIFF ("Tagged Image File Format" — container for graphic images, lossy and
  lossless variants, layers, header with image info, associated with Aldus/Adobe). Each card
  links onward to its format hub (`/heic-converter`, `/tiff-converter`).
- Header/nav: Tools and API menus, Pricing link, Sign in / Sign up buttons, theme toggle.
  Footer: company, resources, legal, contact links.

### 2. Configure screen (not walked — blocked)
- Not observed this session. The landing pitch implies per-job options (resolution, quality,
  file size) appear after a file is added, alongside the fixed HEIC → TIFF direction. No
  option names, defaults, or controls are recorded here because they were not seen.

### 3. Processing state (not walked — blocked)
- Not observed. No claims about progress UI, queueing, or conversion minutes are made.

### 4. Result screen (not walked — blocked)
- Not observed. No claims about preview, per-file Download buttons, batch ZIP, or share
  actions are made.

### Download behaviour
- Competitor download: NOT observed (yes/no: **no**). No file was uploaded to CloudConvert,
  no Convert or Download button was clicked there, and no filename/format/size prompt was
  seen. Any daily free-conversion allowance, signup wall, or payment step for this pair is
  therefore unrecorded — treated as unverified, not as a requirement.

### Errors and limits (competitor)
- None observed directly. The generic catalog page notes conversions run with adjustable
  resolution/quality/file size, but no HEIC→TIFF-specific size cap, dimension cap, page
  count, or error copy was visible pre-upload. Recorded as unverified.

## Control inventory (competitor, landing only)

| Control | Type | Default / options | What happens | Verified |
| --- | --- | --- | --- | --- |
| Input format card (HEIC) | picker button | HEIC | Opens format picker to change input | Seen, not clicked |
| Output format card (TIFF) | picker button | TIFF | Opens format picker to change output | Seen, not clicked |
| Operation icon (convert direction) | status/button, disabled pre-upload | convert | Indicates direction; inactive until file added | Seen in HTML (`disabled`) |
| "Select File" | button + hidden file input (`multiple`) | OS file dialog | Adds file(s) to the job | Seen, not clicked |
| Source dropdown (chevron next to Select File) | menu button | import origins | Chooses alternate file origin | Seen, not opened |
| Dropzone ("drop your file here") | drag target | — | Same as Select File on drop | Seen, not used |
| HEIC Converter / TIFF Converter links | links | — | Navigate to format hubs | Seen, not followed |
| Sign in / Sign up | links | — | Authenticate (guest flow unaffected pre-upload) | Seen, not used |

Post-upload controls (options wrench, Convert button, remove file, add-more, download):
not inventoried — blocked.

## Our current workflow (Scribbleminds, executed)

Verified live on `http://127.0.0.1:4321` with Playwright (desktop Chromium screenshots;
`heic to tiff downloads…` matrix test passed on desktop-chromium AND mobile-webkit).

### Public page `/image-tools/heic-to-tiff/`
1. Landing shows H1 "Convert HEIC to TIFF", intro line (device-local, original display
   dimensions; TIFF keeps transparency, single losslessly compressed page), and the embedded
   conversion workspace (same component as `/app/`).
2. Workspace, empty state: file-chooser button labelled "CHOOSE HEIC" (accepts `.heic, .heif`),
   drag-and-drop hint, quota line "HEIC (.heic, .heif) · 1 file · 16 MB per file".
   "Convert HEIC to TIFF" action button present; result panel reads "Your result" with the
   "processes on your device" note.
3. Behaviour notes listed under the result panel: still-HEIC-only (primary photo exported;
   auxiliary images, HDR gain maps, metadata discarded), TIFF single losslessly compressed
   page, ≤ 4,096 px per side / 12.5 MP, 8-bit sRGB export with location/camera metadata
   removed.
4. Upload `still.heic` → chooser accepts it; clicking "Convert HEIC to TIFF" runs the local
   WebAssembly pipeline (HEIC decode → 8-bit sRGB → TIFF with Zip/Deflate compression).
5. Result state: "Your image is ready to download." + `Download image` link yielding
   `still.tiff` (Playwright matrix asserts filename `still.tiff`, sharp metadata
   `format: 'tiff'`, 48×24 px, red-pixel color intact, opaque as the source has no alpha).
6. Secondary actions on/around result: `Upload again`, `Clear selection`, `Share privately`
   (expiring-link flow: recipient email + 24h–3mo expiry; sign-in gate; nothing uploaded
   unless the link is created), plus marketing/FAQ and sibling-format links
   (HEIC→JPG/PNG, Remove Background, Images to PDF).

### App page `/app/heic-to-tiff/`
- Same workspace component (chooser, Convert button, result, Download, Share privately,
  Upload again/Clear) inside the `/app/` shell (slim header, left rail, noindex). Copy,
  limits, and behaviour are identical to the public route.

### Edge case tested on ours (executed, 2026-12-10)
- Wrong-type input: selecting `tests/fixtures/image-tools/scene.png` on
  `/image-tools/heic-to-tiff/` is rejected at selection time with an inline message
  paraphrased as: "'scene.png' is not a supported file type. Choose HEIC (.heic, .heif)."
  The Convert action never becomes applicable and no Download link appears
  (screenshot `ours-after-wrong-file.png`). PASS.
- Implied by code (not browser-walked): HEVC-sequence brands (`hevc/hevx/msf1/avis`) in an
  ISO container throw `sequence` → "Choose a still PNG, AVIF or HEIC image…"; oversize
  (>16 MB), over-dimension (>4096 px side / >12.5 MP), or >8-bit TIFF-depth inputs map to
  the `invalid`/`dimensions` messages. These paths were read in `image-codecs.ts` /
  `image-tool.ts`, not clicked.

## Gap analysis

### P0 (missing/broken)
- None found on our side for the core job: still-HEIC → single-page 8-bit sRGB TIFF with
  Zip compression, original dimensions, correct `still.tiff` download, and wrong-type
  rejection all work in Chromium and WebKit. No P0 gap carried from the competitor side
  because no post-upload competitor behaviour was verified (must not be built from guesses).

### P1 (usability — measured against what was actually seen + our own UX)
1. No competitor-parity options to evaluate: CloudConvert advertises resolution/quality/file
   size controls, but since they were not observed, do NOT add speculative settings. Our
   fixed pipeline (original dimensions, lossless Zip TIFF) already matches the "lossless
   archival TIFF" expectation; keep it fixed.
2. Our result screenshot shows the `Download image` link text without the filename in its
   accessible name (test had to match `/Download image/` rather than an exact
   `Download image still.tiff` name as in the generic spec helper). Consider exposing the
   filename in surrounding result text for clarity (low risk, aids parity with the
   "result shows filename" pattern).

### P2 (polish)
1. Competitor landing explains both formats inline (HEIC background + TIFF container notes);
   our page already covers this more deeply via marketing blocks + FAQ — no action, noted
   for parity confidence.
2. Competitor offers multi-file/batch conversion (`multiple` file input); ours is single-file
   by design for conversion pairs — intentional divergence, keep.
3. Audit screenshots for the competitor cover landing only; re-capture the full CloudConvert
   flow (upload → options → processing → result → download) in a future interactive session
   before drawing any further parity conclusions.

## Intern implementation spec

No build work is required by this audit — the tool is complete and verified. If touching
this tool, preserve exactly:

- States/screens:
  1. Empty: chooser ("CHOOSE HEIC"), drag hint, quota line (formats, 1 file, 16 MB cap),
     disabled-or-idle Convert button, behaviour/limit notes.
  2. Ready (file staged): filename shown, Convert enabled, Clear/Upload-again available.
  3. Working: async local encode with abort/timeout handling (35 s worker ceiling);
     keep UI responsive, allow cancel via navigation/AbortSignal path.
  4. Done: success line ("Your image is ready to download."), `Download image` link with
     filename `still.tiff` pattern (`<base>.tiff`, dedup suffixes), dimensions shown,
     Upload again / Clear / Share-privately actions.
  5. Error: wrong-type rejection at selection ("…is not a supported file type…");
     unreadable file → `imageMessages.invalid`; over-limit → `dimensions`; worker
     failure → `worker`/`timeout` messages. Never show a Download link on error.
- Fixed conversion parameters (do not add options without a new audit): input
  `.heic/.heif` still photo, primary image only; output single-page 8-bit sRGB TIFF,
  Zip (Deflate) compression (`CompressionMethod.Zip` in `image-codecs.ts`); original
  display dimensions; EXIF orientation applied; metadata stripped.
- Wording: keep all user-facing copy original. Short labels ("Select File"-equivalents,
  "Download image", "Upload again") are fine; do not copy CloudConvert sentences.
- Responsive/keyboard/a11y: file input reachable by keyboard; Convert is a real `<button>`;
  result Download is a real link; error text in `role="alert"`; drag-and-drop is
  enhancement only; touch targets ≥ 44 px; works on mobile Safari/Chrome (WebKit run
  passed).
- Edge cases to keep covered: non-HEIC selection rejected pre-convert; HEVC/burst
  sequences rejected with the still-image message; >16 MB / >4096 px / >12.5 MP files
  rejected with limits/dimensions guidance; output filename derived from source base name
  with `.(tiff)` extension and dedup counter.

## Acceptance checklist

- [x] `still.heic` converts and downloads as `still.tiff` (48×24, sharp `format: 'tiff'`)
      on desktop Chromium and mobile WebKit — executed 2026-12-10, 2 passed.
- [x] Wrong-type file (`scene.png`) is rejected at selection with a supported-type message
      and no Download link appears — executed 2026-12-10.
- [x] Single-file, 16 MB cap, `.heic/.heif` accept list, and still-photo-only + metadata
      removal notes are visible pre-convert.
- [x] Download works free, no login, no watermark (guest flow, local processing).
- [ ] (Future, blocked this session) CloudConvert full flow re-audited interactively:
      upload → options → processing → result → download observed, with wall/paywall notes.

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/heic-to-tiff/`):
  - `competitor-landing.png` (267 KB) — CloudConvert `/heic-to-tiff` hero, HEIC→TIFF
    cards, dropzone/Select File, format explainer cards. Post-upload states NOT captured.
  - `ours-landing.png` (658 KB, full page) — our public tool landing + empty workspace.
  - `ours-after-wrong-file.png` (61 KB) — wrong-type rejection message state.
  - `ours-result.png` (83 KB, full page) — post-convert result with Download link.
- Playwright runs (dev server `http://127.0.0.1:4321`, `E2E_BASE_URL` override):
  - `heic to tiff downloads the expected format, dimensions and color` — 2 passed
    (desktop-chromium, mobile-webkit).
  - Ad-hoc wrong-file probe — inline alert text captured; Convert never ran.
- Competitor download observed (free, no signup/paywall)? **No** — not attempted; no
  in-app browser was attached to the session (`[browser.not_attached]`), so no file could
  be uploaded to CloudConvert and no Convert/Download control there was clicked. All
  post-landing competitor claims are marked blocked/unverified, per audit rules.
- Nothing was invented about CloudConvert's options, processing, result, limits, or
  pricing; option names and download behaviour there remain unknown until an interactive
  session re-audits them.
- No source files were edited. Fixture `still.heic` reused; no new samples generated.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
