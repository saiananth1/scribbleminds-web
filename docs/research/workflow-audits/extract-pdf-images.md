# Workflow audit — extract-pdf-images (Extract Images from PDF)

- Slug: `extract-pdf-images`
- Category: PDF (scan, OCR, and exports)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/extract-pdf-images/
- Scribbleminds app route: http://127.0.0.1:4321/app/extract-pdf-images/
- Competitor: Smallpdf — actual URL used: https://smallpdf.com/pdf-to-jpg
  (Smallpdf offers no standalone free "extract embedded images" page; the PDF→Image
  workspace is the closest web flow, and it contains an explicit "Extract images only"
  mode. `https://smallpdf.com/pdf-to-jpg` returned HTTP 200, no redirect, no mobile-app
  landing.)
- Fixture used: `.scratch/workflow-audits/extract-pdf-images/input.pdf` — 2-page PDF
  built with pdf-lib embedding `tests/fixtures/image-tools/rgb.jpg` (48×24 JPEG, 721 B)
  once per page (same XObject reused on both pages). Empty case:
  `input-no-images.pdf` (text-only, 1 page).
- Access state: guest (no login) on both sites. No credentials used or recorded.
- Date of audit: 2026-12-10.

## Competitor workflow, step by step

### 1. Landing / upload screen (`06-competitor-landing.png`)

- Heading invites converting PDF pages to JPG images. A large drop panel holds a
  "CHOOSE FILES" button (with a small dropdown chevron for source options) and a
  "or drop files here" hint. Guest flow, no account needed to reach the uploader.
- Below the panel: short trust notes (free conversion, no install, encrypted transfer)
  and feature sections (no-hassle conversion, batch conversion, quality, any device).
- Uploading the 2 KB fixture via the file input navigated the workspace to
  `https://smallpdf.com/pdf-to-jpg#r=convert-to-image` (configure state).

### 2. Configure screen (`07-competitor-after-upload.png`)

- Left: file preview (page-1 thumbnail rendered, filename `input.pdf (2 kB)` below it),
  left app rail (Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents,
  Account), top bar with "PDF ↔ Image" title, "Get Pro" and "Log In".
- Right panel titled "Convert to Images" with a "Choose another format" back link and
  two radio options:
  1. **Convert entire pages** (selected by default) — every page saved as an image.
  2. **Extract images only** (badged with a crown/Pro marker) — only the pictures
     inside the PDF saved as individual images.
- Primary button: "Convert →".
- Clicking the "Extract images only" radio selected it without an immediate popup
  (`10-competitor-extract-pro-blocker.png`).

### 3. Processing / Pro gate for extract mode (`13-competitor-extract-only-result.png`)

- With "Extract images only" selected, clicking Convert did NOT start a conversion
  (URL stayed on `#r=convert-to-image`). Instead the whole workspace was replaced by a
  full-page gate: headline stating that extracting images is a Pro feature, subtext
  asking the visitor to get Pro to extract images, a "Get Pro" button, an
  "Already have an account? Log in" link, and a side panel listing Pro benefits.
- Exact blocker: **Smallpdf's true embedded-image extraction is paywalled; the guest
  flow cannot complete it.** No login wall was hit (gate appears before any login
  prompt), and no payment was attempted.

### 4. Free path: Convert entire pages → result (`11-competitor-result.png`)

- Re-selecting "Convert entire pages" and clicking Convert navigated to
  `.../pdf-to-jpg#r=result&t=…&i=convert-to-image` after a few seconds of processing.
- Result screen: per-file rows (`input-images-0.jpg`, `input-images-1.jpg`, each marked
  "Done") with per-row download and overflow buttons; right panel with a success
  checkmark, the ZIP name, "2 files", a large "Download" button with dropdown chevron,
  share and trash icon buttons.
- "Or continue in" section: Compress, Merge, PDF OCR, Protect, Number Pages actions,
  a "Show more" expander, and a "Start over" reset button. Top bar also offers
  "Add more files".

### 5. Download behaviour (competitor)

- Clicking "Download" as a guest immediately downloaded
  `smallpdf-convert-20261210-200914.zip` (41,006 bytes, saved under `.scratch/`).
- ZIP contents: `input-images-0.jpg` (112,594 B) + `input-images-1.jpg` (122,270 B) —
  whole-page renders, ~150× larger than the 721 B embedded source JPEG. This confirms
  the free path rasterizes pages; it does not recover original embedded bytes.
- Filename pattern: `smallpdf-convert-YYYYMMDD-HHMMSS.zip`. No format/size prompts, no
  signup, no payment for this path. Per-row buttons allow single-image download.
- Competitor download observed: YES for whole-page conversion (free guest ZIP);
  NO for true embedded-image extraction (Pro-blocked, recorded above).

### 6. Reset / add-more / start-over (competitor)

- "Add more files" returns to an upload state to queue further PDFs.
- "Start over" resets the workspace to the landing/uploader.
- Trash icon discards the result; share icon opens sharing options (not exercised
  beyond observing the icon, to avoid account flows).

### 7. Error and limit behaviour (competitor)

- Not probed with oversized/encrypted files (guest flow was the focus; limits are
  documented on their site, not verified here). The only verified gate is the
  extract-only Pro block.

## Control inventory

### Competitor controls (PDF→Image workspace)

| Label | Type | Default / options | What happens |
| --- | --- | --- | --- |
| CHOOSE FILES | button + chevron dropdown | — | Opens file picker (verified via direct file-input upload) |
| Drop zone | drag target | — | Accepts dropped PDFs (observed label only, not drag-tested) |
| Convert entire pages | radio | selected | Free path; renders each page as a JPG |
| Extract images only | radio, Pro-badged | unselected | Selectable, but Convert then shows the Pro gate |
| Convert → | primary button | — | Starts conversion (free mode) or shows Pro gate (extract mode) |
| Choose another format | link | — | Back to format picker (observed, not clicked) |
| Per-file download icon | icon button | — | Downloads that page image (observed) |
| Download (+ chevron) | primary split button | ZIP of all files | Guest download worked (ZIP, see above) |
| Share / trash | icon buttons | — | Share options / discard (observed only) |
| Continue-in list (Compress, Merge, PDF OCR, Protect, Number Pages) | action rows | — | Deep-links into other tools (observed only) |
| Show more | expander link | — | Reveals more continue actions (observed only) |
| Start over | reset button | — | Resets to uploader (observed) |
| Add more files | button | — | Queue more PDFs (observed) |
| Get Pro / Log In | top-bar buttons | — | Paywall / auth entry (observed only) |

### Our controls (app route)

| Label | Type | Default | What happens (verified) |
| --- | --- | --- | --- |
| Choose PDF | file-picker button | — | Opens picker; accepts `.pdf`, 1 file, 20 MB max |
| Upload again | button (post-upload) | — | Re-opens picker to replace the file |
| Clear selection | button (post-upload) | — | Removes file, returns to empty state (verified, `09-…png`) |
| − / + / 100% / Fit | zoom controls | 100% | Zoom preview; Fit fits page width (observed) |
| Page indicator | text | "Page 1 of 2" | Static position label |
| Extract JPEGs (`data-run`) | primary button | enabled after upload | Runs extraction; status line updates |
| Status line (`data-status`) | text | "1 file selected." → "Your JPG output is ready to download." | Verified both states |
| Error box (`data-error`) | alert text | hidden | Shows "No supported JPEG images were found. …" for the text-only PDF (verified, `05-…png`) |
| Download JPG | anchor with `download` attr | `input-image-1.jpg` | Blob download; verified byte-identical to source (721 B) |
| Share privately | button | — | Opens share panel ("Check sign-in", "Upload and create link", "Copy link" controls observed in button list; link creation not exercised) |
| Close | button | — | Closes panel/dialog (observed in control list) |
| Left rail (Compress, Convert, Organize, Edit, Sign, More, Documents, Account) | nav | — | App-shell navigation (observed) |
| Sign in (header) | button | — | Auth entry (observed only) |

## Our workflow (Scribbleminds, verified end to end)

1. **Public page** (`01-ours-public-landing.png`): H1 "Extract Images from PDF", blue
   drop panel with "CHOOSE PDF" + "or drag files here", constraint strip
   ("PDF (.pdf) · 1 file · 20 MB per file"), trust bullets (raw-stream copy,
   dedup up to 30 JPGs / 80 MB, free no-account), feature/FAQ sections below.
2. **App landing** (`02-ours-app-landing.png`): centered "Choose PDF" + "or drag files
   here" + same constraint text inside the app shell; run button present but idle.
3. **Workspace after upload** (`03-ours-app-workspace.png`): page previews render
   ("Page 1 of 2", "2 pages" label), filename + size shown ("input.pdf (2.1 KB)"),
   right panel shows the tool title, "Extract JPEGs" button, "1 file selected.",
   and the four limitation bullets (single PDF ≤ 20 MB/100 pages, unlocked only,
   8-bit gray/RGB JPEG resources, dedup + 30 JPEG / 80 MB caps).
4. **Processing**: single click, no options; completes in ~1–3 s locally for the fixture.
5. **Result** (`04-ours-app-result.png`): status becomes "Your JPG output is ready to
   download." Result card lists `input-image-1.jpg · 721 B` with "Download JPG" and
   "Share privately". Dedup verified: the same JPEG on 2 pages exported exactly once.
6. **Download**: anchor download fired a real download event —
   `download-ours-input-image-1.jpg`, 721 bytes, `cmp`-verified byte-identical to the
   embedded source JPEG (MD5 `8b59135e…a0c8b`).
7. **Empty case** (`05-ours-app-empty-case.png`): text-only PDF → red error box with
   guidance toward PDF to JPG / PDF to PNG whole-page export; preview still renders;
   Upload again offered. No result card, no download.
8. **Limits** (from definition + processor, behaviour partially verified): unlocked PDFs
   only; 20 MB / 100 pages per file; only 8-bit DeviceRGB/DeviceGray DCTDecode streams
   without masks/Decode parms; >30 images aborts with a ToolError; no-image PDFs show
   the guidance error. Over-limit and encrypted-file messages were not exercised with
   live files.

## Gap analysis

### P0 (missing / broken) — none for the core flow

- Core extract → list → download works and is byte-exact. No P0.

### P1 (usability gaps vs competitor)

1. **No multi-file / batch queue.** Competitor accepts several PDFs ("Add more files",
   batch marketing). We accept exactly 1 file; a 30-image document must be manually
   split first (our own FAQ says so). Consider multi-file queue or keep single-file
   with clearer chunking guidance.
2. **Single downloads only, no ZIP.** Competitor bundles N outputs into one ZIP with
   per-file buttons. With up to 30 JPGs, we render one anchor per file and no
   "Download all (.zip)". Adding a ZIP option at ≥2 results would match the
   competitor result pattern.
3. **No image thumbnails in the result list.** Competitor shows per-file preview rows;
   we show filename + size text only. Thumbnails would help users confirm which photo
   is which before downloading.
4. **No page-origin info.** We dedup (good), but the result never says which page(s)
   an image came from. Competitor names outputs per page (`input-images-0.jpg`).
   Consider `…-p3.jpg` suffixes or a "found on pages 2, 5" note.
5. **Error box is plain text.** The empty-case message names "PDF to JPG" / "PDF to PNG"
   but they are not links. Make them links to those tools (public + app routes).
6. **Format naming inconsistency.** Public H1 says "Images", action/result say
   "JPEGs"/"JPG". Users with PNG-source PDFs may not realize only JPEGs extract.
   Keep the JPEG-only scope but state it in the action label context, e.g. helper
   text under the button.

### P2 (polish)

1. **Whole-page fallback is one click away in copy but not in UI.** A secondary
   "Render pages instead" shortcut next to the empty-state error would shorten the
   recovery loop.
2. **No per-file sizes before download on competitor either** — parity is fine, but
   showing dimensions (e.g. 48×24) alongside byte size would be a cheap differentiator.
3. **Share panel requires sign-in check first** ("Check sign-in" button) — acceptable,
   but the flow was not exercised; verify before release.
4. **Zoom/scroll position resets** are minor; preview toolbar otherwise matches the
   app-shell pattern used by sibling tools.

## Intern implementation spec (no re-read of competitor site needed)

Build/keep these exact screens and states in `extract-pdf-images` (original wording):

1. **Landing (public `/pdf-tools/extract-pdf-images/`)** — keep: H1, drop panel with
   "CHOOSE PDF" + "or drag files here", constraint strip "PDF (.pdf) · 1 file ·
   20 MB per file", trust bullets, how-to, FAQs. No change required.
2. **App empty state (`/app/extract-pdf-images/`)** — keep centered picker. No change.
3. **App workspace (file loaded)** — keep: preview with −/+/percentage/Fit, page
   indicator, filename + size, right panel (title, primary "Extract JPEGs", status
   line, limitation bullets). Add small helper under the button:
   "Only original embedded JPEG photos are recovered — page renders need PDF to JPG."
4. **Running state** — keep single-click run. If processing exceeds ~1 s, show an
   indeterminate progress note ("Scanning pages and nested forms…") so large PDFs do
   not look stuck. Disable the run button while running (cancel via "Clear selection"
   stays available).
5. **Result state (≥1 image)** — keep one row per image: thumbnail (new, ≤96 px,
   `object-fit: cover`, alt = filename), filename `<stem>-image-<n>.jpg`, byte size,
   per-file "Download JPG" anchor (`download` attr, aria-label includes filename),
   "Share privately" button. **New:** when ≥2 results, add a primary "Download all
   (.zip)" button above the list producing `<stem>-images.zip` containing the same
   bytes in list order. Keep status text "Your JPG output is ready to download."
6. **Result metadata (new)** — under each filename show "Pages 2, 5 · 640×480"
   (page numbers from traversal order, dimensions parsed from the JPEG header).
   Dedup stays: one row per distinct stream; shared images list all pages.
7. **Empty state (0 images)** — keep red error box, but render the tool names as links:
   "No supported JPEG images were found. Use [PDF to JPG] or [PDF to PNG] to export
   whole pages." Link to `/pdf-tools/pdf-to-jpg/`, `/pdf-tools/pdf-to-png/` (and app
   routes when inside `/app/`). Keep preview + Upload again.
8. **Over-limit state** — keep ToolError text ("This document has more than 30
   supported images. Extract a smaller set of pages first.") and append links to
   Extract PDF Pages / Split PDF.
9. **Responsive** — result rows stack (thumbnail left, actions wrap below) under
   640 px; right panel moves below preview as today. Touch targets ≥44 px.
10. **Keyboard/accessibility** — all controls are native buttons/anchors (keep it that
    way); result list uses `<ul>/<li>`; error box gets `role="alert"`; thumbnails are
    `alt`-labelled; focus moves to the result heading on completion and to the error
    box on failure; status line uses `aria-live="polite"`.
11. **Edge cases** — encrypted PDF → reuse the unlocked-file guidance + link to Unlock
    PDF; >20 MB / >100 pages → existing file-guard message; CMYK/masked/Flate images →
    skipped silently but counted: if some skipped and some exported, show info note
    "3 graphics couldn't be extracted as JPEGs (effects/masks). Render those pages
    with PDF to PNG."; zero-byte/corrupt file → existing invalid-file message.

## Acceptance checklist

- [ ] Uploading the 2-page JPEG fixture exports exactly 1 file (dedup), named
      `input-image-1.jpg`, byte-identical to the embedded source.
- [ ] Each result row shows thumbnail, filename, size, dimensions, page origin(s),
      working Download anchor, and Share button.
- [ ] ≥2 distinct images → "Download all (.zip)" appears and the ZIP contains every
      listed file in order with matching bytes.
- [ ] Text-only PDF shows the alert-box error with working links to PDF to JPG/PDF to PNG.
- [ ] >30-image PDF shows the over-limit message with links to Extract Pages/Split.
- [ ] Locked/oversize PDFs show the correct guard messages (existing behaviour kept).
- [ ] Run button disables while running with a progress note; Clear selection still works.
- [ ] Keyboard-only flow (Tab → Enter on every control) and focus management
      (result heading / error box) verified with a screen reader pass.
- [ ] Mobile 360 px layout: rows stack, no horizontal scroll, targets ≥44 px.
- [ ] No competitor text, marks, or assets copied; all new strings are original.

## Evidence and blockers

Screenshots (all under `.scratch/workflow-audits/extract-pdf-images/`):

| # | File | What it shows |
| --- | --- | --- |
| 1 | `01-ours-public-landing.png` | Our public landing (H1, drop panel, constraints, trust bullets) |
| 2 | `02-ours-app-landing.png` | Our app empty state |
| 3 | `03-ours-app-workspace.png` | Our workspace after upload (preview, limits, Extract JPEGs) |
| 4 | `04-ours-app-result.png` | Our result (`input-image-1.jpg · 721 B`, Download/Share) |
| 5 | `05-ours-app-empty-case.png` | Our empty-case error on text-only PDF |
| 6 | `06-competitor-landing.png` | Smallpdf PDF→JPG landing + uploader |
| 7 | `07-competitor-after-upload.png` | Smallpdf configure: two radios, Convert button |
| 8 | `08-ours-after-download-click.png` | Our app after Download click |
| 9 | `10-competitor-extract-pro-blocker.png` | Smallpdf with "Extract images only" selected |
| 10 | `11-competitor-result.png` | Smallpdf result (per-file rows + ZIP Download + continue-in) |
| 11 | `12-competitor-after-download-click.png` | Smallpdf after Download click |
| 12 | `13-competitor-extract-only-result.png` | Smallpdf Pro gate: extraction is a Pro feature |

Downloads observed:

- Ours: YES — `download-ours-input-image-1.jpg` (721 B), `cmp`-verified
  byte-identical to `tests/fixtures/image-tools/rgb.jpg` (MD5 `8b59135e…a0c8b`).
- Competitor free path (whole pages): YES —
  `download-comp-smallpdf-convert-20261210-200914.zip` (41,006 B) with
  `input-images-0.jpg` (112,594 B) + `input-images-1.jpg` (122,270 B).
- Competitor true extraction: NO — blocked by the Pro paywall gate (recorded verbatim
  in spirit above; screenshot `13-…png`). Treated as unverified, not a requirement.

Blockers / not verified:

- Smallpdf share, continue-in tools, "Show more", per-file single download, and
  "Choose another format" were observed but not clicked (account/branching flows).
- Drag-and-drop upload was not exercised on either site (label observed only);
  file-picker upload used everywhere.
- Our Share-privately link creation was not exercised (sign-in check step).
- Over-limit (>30 images), encrypted, and oversize PDFs were not run live; messages
  quoted from `definition.ts` / `processor.ts`.
- Competitor marketing prose is paraphrased throughout; only short control labels
  ("Convert entire pages", "Extract images only", "Download", "Start over") are quoted.
- No source code was edited. Audit scripts kept alongside evidence:
  `audit-run.cjs`, `audit-followup.cjs`, `audit-probe3.cjs`, `make-fixture.mjs`.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
