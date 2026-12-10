# Workflow audit — Convert PDF to JPG (`pdf-to-jpg`)

- Slug: `pdf-to-jpg`
- Category: PDF — scan, OCR, and exports (PDF/image export)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/pdf-to-jpg/
- Scribbleminds app route: http://127.0.0.1:4321/app/pdf-to-jpg/
- Competitor: Smallpdf — https://smallpdf.com/pdf-to-jpg (live web workflow, no 404, not mobile-only)
- Fixture used: `.scratch/workflow-audits/pdf-to-jpg/input.pdf` (copy of `.scratch/sample-2page.pdf`, 2 pages, 2.2 KB)
- Access state: guest (no login, no payment, no credentials used)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

### 1. Landing / upload screen
- Page title: "PDF to JPG Converter: Convert PDF to Image for Free". Header nav: Compress, Convert, Organize, Edit, Sign, AI PDF, More, plus Documents, Account, Get Pro, Log In.
- Hero states the tool turns PDF pages into JPG images without installation or account creation. Trust/feature bullets (paraphrased): no signup needed; batch conversion of multiple PDFs; high-resolution output; works on desktop and mobile browsers; can send results straight to cloud drives (Google Drive, Dropbox, OneDrive); encrypted transfer with auto-deletion after about an hour.
- Primary control: large "CHOOSE FILES" button accepting PDF plus image and Word/Excel/PowerPoint inputs; drag-and-drop onto the page works. Low-visibility "Getting your file ready..." loading state appears during upload.
- A "How to" section on the page documents the intended flow in four steps (paraphrased): (1) drop the file in, (2) pick full-page conversion (free) or embedded-image extraction (paid tier), (3) press Convert and wait, (4) download or save to cloud storage.
- Screenshot: `comp-01-landing.png`.

### 2. Upload + processing (observed)
- Set the 2-page fixture on the page's file input via automation. URL changed to `https://smallpdf.com/pdf-to-jpg#r=convert-to-image`.
- Conversion ran automatically with no guest-visible option screen: within ~4 seconds the workspace showed a JPG tile labelled `input-images-0.jpg` with status "Done". A "Convert" control was present in the DOM but no full-pages-vs-extract choice interstitial appeared in this guest run (the choice described in the page's how-to section did not surface; the flow defaulted to full-page conversion).
- Screenshots: `comp-02-uploaded.png`, `comp-03-configure.png` (page had already reached Done state), `comp-05-recheck.png` (repeat run confirming auto-convert).

### 3. Result screen (observed)
Layout: left file list, right result panel, dark left tool rail.
- Left list: one row per output page — `input-images-0.jpg` and `input-images-1.jpg`, each tagged "Done", each with its own download icon-button and a dropdown chevron (save-to-cloud / more actions).
- Right panel: green check + "Done", archive name `smallpdf-convert-20261210-200529.zip` with "2 files" caption, large blue "Download" primary button with an adjacent dropdown chevron, a share icon-button, and a delete (trash) icon-button.
- "Or continue in" cross-tool section: Compress, Merge, PDF OCR, Protect, Number Pages rows, a "Show more" expander, and a "Start over" reset button.
- Left rail: Compress, Convert (active), Organize, Edit, Sign, AI PDF, More, Documents, Account.
- Top bar: "PDF ↔ Image" title with back arrow, "Add more files" control, Get Pro / Log In.
- Screenshot: `comp-04-result.png`.

### 4. Download behaviour (observed: YES, free, no signup)
- Clicked the blue "Download" button as guest. Browser download completed with no login wall, no payment prompt, no waiting timer.
- Received file: `smallpdf-convert-20261210-200529.zip` (578,672 bytes), a ZIP containing exactly 2 files:
  - `input-images-0.jpg` (426,578 bytes)
  - `input-images-1.jpg` (429,367 bytes)
- Naming pattern: `<input-stem>-images-<pageIndex>.jpg`, zero-based index. Multi-page output is bundled as a single ZIP whose name embeds a `smallpdf-convert-YYYYMMDD-HHMMSS` timestamp.
- Per-file download buttons also exist per row (not clicked; primary ZIP download verified).
- Saved evidence: `comp-download-smallpdf-convert-20261210-200529.zip`.

### 5. Reset / add-more / share / print behaviour
- "Add more files" control present in top bar (not exercised to avoid mutating the verified result state).
- "Start over" reset button present at bottom of result panel (observed, not clicked after download).
- Share icon-button present next to Download (not clicked; guest share flows typically require login — recorded as not verified, not as a requirement).
- Trash/delete icon-button present next to share (observed, not clicked).
- No print control observed on the result screen.

### 6. Error and limit behaviour (competitor)
- Not probed with oversized/encrypted files (fixture only). Page copy states batch conversion of multiple PDFs is supported and files auto-delete after about an hour. The embedded-image-extraction option is documented as the paid tier ("extract images (Pro)" per the how-to section) — not verified interactively.

## Control inventory (competitor, guest-verified)

| Label | Type | Notes |
| --- | --- | --- |
| CHOOSE FILES | Button (file picker) | Opens OS picker; accepts PDF/image/Office inputs |
| Drop zone | Drag-and-drop target | Whole hero area accepts drops |
| Convert | Button | Present in workspace DOM; flow auto-converted without needing it |
| Download (primary) | Button | Downloads ZIP of all pages; free as guest — verified |
| Download chevron (split) | Dropdown button | Adjacent to primary Download; options not opened |
| Per-file download | Icon button per row | One per output JPG; observed, not clicked |
| Per-file chevron | Dropdown button | Per-row more/save actions; observed, not opened |
| Share | Icon button | Observed; flow not exercised |
| Delete (trash) | Icon button | Observed; not clicked |
| Add more files | Button | Top bar; observed, not exercised |
| Or-continue-in rows (Compress, Merge, PDF OCR, Protect, Number Pages) | Navigation rows | Cross-tool chaining; observed, not clicked |
| Show more | Expander link | Reveals more continue-in tools; observed, not clicked |
| Start over | Button | Reset; observed, not clicked |
| Left rail tools | Navigation | Compress/Convert/Organize/Edit/Sign/AI PDF/More/Documents/Account |
| Get Pro / Log In | Buttons | Upsell/auth entry points; not used |

## Our current workflow (Scribbleminds, verified end to end)

### Public page (`/pdf-tools/pdf-to-jpg/`)
1. Landing: H1 "Convert PDF to JPG", "Supported files and limits" caption, "CHOOSE PDF" button + "or drag files here" drop zone, constraint line "PDF (.pdf) · 1 file · 20 MB per file". Marketing sections, 4-step how-to, FAQs, related tools (PDF to PNG, Extract Images, Images to PDF) below.
2. Upload: fixture accepted; workspace shows preview toolbar (− / 100% / + / Fit zoom, "2 pages" count), rendered thumbnails "Page 1 of 2", "Page 2 of 2", file line `input.pdf (2.2 KB)`, "Upload again" reset button.
3. Configure: "Convert PDF to JPG / Convert to JPG" panel with "OUTPUT OPTIONS → Pages to export" text field (`input[name="pages"]`, hint "Optional. Enter page numbers and ranges separated by commas, such as 1, 3–5") and a blue "Convert to JPG" submit button. Limit notes listed inline (20 MB / 100 pages input, unlocked only, 30 pages + 80 MB per run, 144 dpi / 2,400 px / 3 MP, JPG lossy).
4. Processing: runs locally (PDF.js render at 2x scale, JPEG quality 0.92 on white canvas); "Your JPG output is ready to download." appeared within seconds for the 2-page fixture.
5. Result: "Your result" card with one row per page — `input-page-1.jpg · 185.9 KB` and `input-page-2.jpg · 187.1 KB` — each with "Download JPG" primary button and "Share privately" secondary button. No ZIP bundling, no continue-in chaining, no start-over button beyond "Upload again".
6. Download verified: clicked first row's download, received `input-page-1.jpg` (190,373 bytes, 1190×1684 JPEG, JFIF baseline). Naming: `<stem>-page-<1-based-number>.jpg`. Saved as `ours-download-input-page-1.jpg`.
7. Screenshots: `ours-01-landing.png`, `ours-02-uploaded.png`, `ours-03-result.png`.

### App page (`/app/pdf-to-jpg/`)
- Same converter workspace inside the `/app/` shell (left rail: Compress/Convert/Organize/Edit/Sign/More/Documents/Account, slim header with Sign in). Landing screenshot: `ours-04-app-landing.png`. Upload/convert not re-run here (same component as public page; public-page run is the verified pass).

### Validation / limits (from code + observed copy)
- Non-PDF rejected ("This file is not a readable PDF…"); >20 MB rejected; password-locked PDFs cannot render (directed to Unlock PDF first); page-range syntax `1, 3–5` with ascending-range validation; >30 selected pages rejected; combined output capped at 80 MB.

## Gap analysis

### P0 (missing / broken)
1. No multi-file or ZIP equivalent. Competitor converts a batch and hands back one timestamped ZIP (`smallpdf-convert-….zip`) plus per-file downloads. We accept exactly 1 PDF and offer only per-file downloads — a user exporting 30 pages must click 30 times. (Matches single-file architecture; batch upload would be the larger change, but at minimum a "Download all (.zip)" for multi-page results closes most of the gap.)
2. No "continue in another tool" chaining. Competitor's result panel routes into Compress/Merge/OCR/Protect/Number Pages. Our result is a dead end apart from Share privately. Cross-tool continuation is a core competitor retention pattern.

### P1 (usability)
3. No per-row preview/thumbnail of the rendered JPG in the result card — competitor shows file rows with status; ours shows filename + size text only (page previews exist pre-convert on the left, but the result card itself has no image preview or zoom-into-result).
4. Result rows lack secondary actions: no per-row retry/re-render, no delete/remove-single-result, no copy-filename. Competitor has per-row download + options chevron.
5. No "Start over" reset distinct from "Upload again" — ours only has "Upload again"; after a successful run there is no one-click clear-results-and-input affordance labelled as such.
6. "Share privately" per result is interstitial-gated (upload + verified-email flow) while competitor's guest download is zero-friction; fine as a differentiator, but the result card should make clear download needs no account (it already works that way — copy could say so).

### P2 (polish)
7. Competitor result shows aggregate summary ("2 files", archive name/size). Our result card shows no total count/size line.
8. Competitor timestamps the ZIP name; our filenames carry no date — harmless, but run disambiguation across repeat exports relies on the browser's `(1)` dedupe.
9. "Convert to JPG" button remains enabled post-run with no "converted ✓" state; re-clicking re-renders silently. A success state/disabled-while-current would reduce confusion.
10. comp-02/03 note: no action needed — documents that Smallpdf skips its documented "full pages vs extract" choice for guests and auto-converts.

## Intern implementation spec (original wording — do not copy competitor text)

Build/change exactly these screens and states. All copy below is original; do not lift Smallpdf wording, artwork, or layout.

1. Result summary line. Above the result rows, add: "2 JPG images ready — 373 KB total." Compute count + summed bytes with existing `fileSize` formatter. Responsive: wraps under the "Your result" heading on narrow screens.
2. "Download all (.zip)" primary-adjacent button. When results ≥ 2, show a button labelled `Download all (.zip)` next to the first result row (or in the summary line). It zips all result blobs client-side as `<stem>-pages-<n>-jpg-<YYYYMMDD-HHMM>.zip` containing the same per-page filenames already produced. Reuse the ZIP writer already used elsewhere in the repo if present; otherwise add a small local-only zip dependency. Disabled with spinner while zipping. Keyboard: reachable by Tab in result-card order, Enter/Space activates, `aria-live="polite"` announces "All JPGs downloaded."
3. Per-result thumbnail. Each result row gets a 64 px thumbnail rendered from its own blob URL (`<img alt="Preview of <filename>">`), filename + size text, Download button, Share privately button. Thumbnails lazy-load via object URLs revoked on "Upload again".
4. "Start over" control. After a successful run, show a tertiary "Start over" button beside "Upload again" that clears files, pages field, previews, results, and announces reset via `aria-live`. Keep "Upload again" behaviour unchanged (replaces input, keeps nothing).
5. "Continue with…" chaining row. Under the result card, add a labelled group "Continue with these JPGs" with buttons for: Images to PDF, Compress Image, Photo Editor, Remove Background. Each opens the target tool route; passing files along is out of scope — buttons are plain navigation with `aria-label="Continue in <Tool>"`. Do not implement cross-tool file handoff.
6. Post-run button state. After success, change the Convert button text to "Convert to JPG ✓" (checkmark via text, not emoji) and set `aria-disabled="true"` while inputs are unchanged; any change to file input or pages field re-enables it with original label.
7. Guest-reassurance microcopy. Under the result heading add: "Downloads are free here — no account needed. Sharing a link is the only step that asks for email verification." One sentence, muted style.
8. Responsive: result rows stack (thumbnail left, actions full-width buttons) below 480 px; summary line and Download-all remain above the fold without horizontal scroll. Touch targets ≥ 44 px.
9. Keyboard/a11y: full flow operable keyboard-only (picker → pages field → Convert → per-row Download → Download all → Start over); visible focus rings per design tokens; `aria-live="polite"` region announces "Converting page X of N", "Your JPG output is ready to download", and error strings; zoom toolbar keeps existing labels.
10. Edge cases: empty pages field = all pages (existing); invalid range shows existing ToolError text and moves focus to the pages field; >30 pages / >80 MB errors keep partial results discarded and list nothing; password-locked PDF shows unlock guidance with link to Unlock PDF; non-PDF drop shows readable-PDF error; single-page PDFs hide "Download all (.zip)" (one file needs no archive); filenames sanitised via existing `pdfStem`.

Out of scope: batch multi-PDF upload, embedded-image extraction choice (belongs to Extract Images), server-side anything, share-flow changes.

## Acceptance checklist

- [ ] Upload 2-page PDF on `/pdf-tools/pdf-to-jpg/` and `/app/pdf-to-jpg/`; both previews render page count correctly.
- [ ] Blank pages field converts all pages; `1, 3–5`-style input converts only that subset; invalid input focuses the field with the range error.
- [ ] Result card shows "N JPG images ready — <total>" summary line with correct pluralisation.
- [ ] Each result row shows thumbnail, filename, size, working Download, working Share privately.
- [ ] Multi-page run shows "Download all (.zip)"; the ZIP contains every per-page JPG with identical bytes to individual downloads; single-page run hides it.
- [ ] "Start over" clears input, previews, results; screen reader announces reset; "Upload again" still works.
- [ ] "Continue with these JPGs" buttons navigate to the four target tools.
- [ ] Convert button shows converted state and re-enables on input change.
- [ ] Page is fully keyboard-operable with visible focus and live-region announcements for progress/result/errors.
- [ ] 360 px viewport: no horizontal scroll; stacked rows; ≥44 px targets.
- [ ] No competitor text, marks, or artwork reproduced; all new copy matches this spec.

## Evidence and blockers

- Screenshots (9 PNGs in `.scratch/workflow-audits/pdf-to-jpg/`): `comp-01-landing.png`, `comp-02-uploaded.png`, `comp-03-configure.png` (auto-converted already — identical Done state), `comp-04-result.png`, `comp-05-recheck.png` (repeat run confirming auto-convert, no option interstitial), `ours-01-landing.png`, `ours-02-uploaded.png`, `ours-03-result.png`, `ours-04-app-landing.png`.
- Fixture: `input.pdf` (copy of repo `.scratch/sample-2page.pdf`, 2 pages).
- Competitor download: `comp-download-smallpdf-convert-20261210-200529.zip` (578,672 bytes; `input-images-0.jpg` 426,578 B + `input-images-1.jpg` 429,367 B). Zero-based page index; timestamped ZIP name.
- Our download: `ours-download-input-page-1.jpg` (190,373 bytes, 1190×1684 JPEG). 1-based page numbering: `<stem>-page-<n>.jpg`.
- Run log: `run-log.txt`. Automation helper: `run_audit.py` (scratch only, not shipped).
- Blockers / not verified (honest record, no invention):
  - No in-app browser was attached to this subagent session, so all browser work was done via headless Playwright/Chromium from the shell instead of the interactive desktop browser. Screenshots are viewport captures, not app-framed.
  - Competitor's documented "full pages (Free) vs extract images (Pro)" choice screen never appeared in either guest run — conversion auto-started. The Pro/extract path, share flow, delete, "Add more files", "Start over", and continue-in rows were observed but not clicked (post-download state preserved for evidence).
  - Competitor error/limit paths (oversized, encrypted, daily caps) not probed.
  - Our `/app/` route: landing screenshotted only; convert/download verified once on the public route (shared component).
  - No credentials used; guest flows only.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
