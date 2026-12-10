# Workflow audit — Convert PDF to PNG (`pdf-to-png`)

- **Slug:** `pdf-to-png`
- **Category:** PDF (Scan, OCR, and PDF/image export)
- **Scribbleminds public route:** http://127.0.0.1:4321/pdf-tools/pdf-to-png/
- **Scribbleminds app route:** http://127.0.0.1:4321/app/pdf-to-png/
- **Competitor:** Smallpdf — https://smallpdf.com/pdf-to-png (page exists, HTTP 200; audited via fetched page content + Smallpdf's own published guides — see blockers)
- **Fixture:** `.scratch/sample-2page.pdf` (2 pages, 2,288 bytes; referenced, not uploaded — see blockers)
- **Access state:** guest (no login; no credentials used or recorded)
- **Date of audit:** 2026-12-10

## Competitor workflow, step by step (Smallpdf PDF to PNG)

All steps below are paraphrased from Smallpdf's own published pages (the
`/pdf-to-png` landing page, the PDF-to-image overview, and Smallpdf blog
guides). Short control labels are quoted verbatim; marketing copy is not
reproduced. No interactive upload was completed (see Evidence and blockers).

1. **Landing / upload screen.** Hero heading paraphrased as "Convert PDF to
   PNG". Primary control labelled "Choose Files" plus "or drop files here"
   drag-and-drop zone. The file picker description states it accepts PDF,
   image, Word, Excel, and PowerPoint files; the supported-formats list names
   PDF, DOC, XLS, PPT, PNG, JPG. Supporting page copy (paraphrased): every
   page becomes its own high-quality PNG; no install or account needed;
   works on Mac, Windows, iOS, Android.
2. **Configure screen (mode choice).** After upload, Smallpdf presents a
   choice (labels paraphrased from the how-to illustration caption and blog
   guide) between two modes plus a Convert action:
   - "Convert entire pages" — save every page of the PDF as an image (free).
   - "Extract images only" — save only the embedded images as individual
     files (Pro-only; paywalled).
   - A "Convert" button runs the server-side conversion.
   No per-page range picker or resolution/DPI control is described anywhere
   on Smallpdf's own pages for this tool; one third-party comparison claims a
   page-range option, but that is unverified — treat as not observed.
3. **Processing state.** Page shows a "getting your file ready" style
   indicator while the server converts each page (observed as static text in
   the fetched markup; spinner/progress-bar detail not verified).
4. **Result screen.** Converted PNGs are listed for download. Stated result
   actions (paraphrased): download the PNG images individually, download them
   bundled together as a single ZIP file, or save to Google Drive, OneDrive,
   Dropbox, or Smallpdf cloud storage.
5. **Download behaviour (as documented, not directly observed).** One PNG per
   PDF page; multi-image results are offered as a ZIP download ("save them as
   a ZIP file or directly save individual images"). No download was completed
   during this audit (blocked — no interactive browser), so actual filename
   pattern, ZIP-vs-single threshold, and file sizes are unverified.
6. **Reset / add-more / start-over.** Not documented on the fetched pages.
   Standard Smallpdf result screens offer continue/convert-more affordances,
   but exact labels for this tool were not verified — treat as not observed.
7. **Error and limit behaviour (as documented by Smallpdf).**
   - Free tier: conversion is free without an account, but free usage is
     capped — Smallpdf's extraction guide states free users can process up to
     2 documents per day; Pro unlocks unlimited conversions and batch
     processing. Exact current cap for pdf-to-png downloads is unverified.
   - "Extract images only" is a Pro feature (free plan converts full pages).
   - Password-protected PDFs prompt for the password; wrong/missing password
     blocks conversion.
   - Corrupt or unreadable pages may be skipped; Smallpdf suggests isolating
     working pages with its Split tool (implies no built-in page-range
     fallback on the free path).
   - ZIP download troubleshooting (browser security settings, device storage)
     is documented, implying occasional download friction.

## Control inventory (Smallpdf, from published sources)

| Control | Type | Default / options | Behaviour when used |
| --- | --- | --- | --- |
| "Choose Files" | file-picker button | accepts PDF/DOC/XLS/PPT/PNG/JPG | Opens file picker; dropped files also accepted |
| Drop zone ("or drop files here") | drag-and-drop target | — | Same as Choose Files |
| "Convert entire pages" | mode option | free | Saves every page as an image |
| "Extract images only" | mode option | Pro-only | Saves embedded images; blocked for free users |
| "Convert" | primary button | — | Runs server-side conversion |
| Download (single images) | download action | — | Saves individual PNGs (filenames unverified) |
| Download ZIP | download action | — | Bundles multi-image results into one ZIP |
| Save to cloud (Drive/OneDrive/Dropbox/Smallpdf) | result action | — | Stores outputs in linked storage |
| Password prompt | password field | on encrypted PDFs | Unlocks file before conversion |

Validation observed in docs: password prompt on encrypted files; corrupt
pages skipped with Split-tool workaround suggested. Upload size caps and
exact free-task quota for this tool were not stated on the tool page itself.

## Our current workflow (Scribbleminds today)

Verified against the live dev-server pages (both routes HTTP 200) and the
tool source (`src/tools/definitions/pdf-to-png/`, `src/tools/pdf/export-pages.ts`).

1. **Landing / upload (public route).** Title "Convert PDF to PNG", tagline
   "Save whole PDF pages as PNG images. Choose individual pages or convert
   the whole document." Upload control: "Choose PDF or drag files here",
   accepting 1 PDF file up to 20 MB. "Clear selection" and "Upload again"
   controls present. Requires JavaScript ("Enable JavaScript in your browser
   to process files"). Marketing sections, how-to steps, 6 FAQs, and related
   tools (PDF to JPG, Extract Images, PNG to JPG, Images to PDF) follow.
2. **Configure.** Single optional text field "Pages to export" with hint
   "Optional. Enter page numbers and ranges separated by commas, such as
   1, 3–5." Empty = whole document. Output-options section present.
   Primary button "Convert to PNG". No quality/DPI selector (fixed 2x
   scale); no whole-page-vs-embedded-images mode switch (whole-page render
   only; embedded-image extraction lives in the sibling Extract tool).
3. **Processing.** Client-side PDF.js render per selected page (opaque white
   canvas, scale 2 ≈ up to 144 dpi, capped at 2,400 px per side and
   3 megapixels per page). Per-run guards: source up to 20 MB / 100 pages;
   export up to 30 pages and 80 MB per run, else error "Export up to 30 pages
   at a time. Enter a smaller page range." Encrypted PDFs must be unlocked
   first (Unlock PDF tool); invalid ranges fail validation upfront.
4. **Result.** One PNG per exported page, filename pattern
   `<stem>-page-<n>.png` (from `addResult` in `export-pages.ts`), each with
   immediate Download plus optional private Share (time-limited,
   recipient-verified link, outputs up to 10 MB). No ZIP/bundle download —
   each PNG downloads individually.
5. **Reset / add-more.** "Clear selection" resets the file input; "Upload
   again" restarts with a new file. Shared-files workspace lists shared
   outputs.
6. **App route (`/app/pdf-to-png/`).** Same converter workspace inside the
   app shell (rail nav, slim header, noindex). Same upload → pages field →
   Convert → per-file Download/Share flow; marketing sections omitted.

## Gap analysis

### P0 (missing / broken)

- None blocking: core convert → per-page PNG download flow works locally and
  both routes render. (Interactive click-through not performed this audit —
  see blockers — so P0 status rests on source + rendered markup, not a live
  conversion run.)

### P1 (usability)

1. **No bundled/ZIP download for multi-page exports.** Competitor offers one
   ZIP for the whole result; we require one download click per page (up to 30
   clicks). Highest-friction gap for the whole-document case.
2. **No result thumbnails/preview list described.** Our result area offers per
   file Download/Share, but a scannable page-thumbnail list with per-page
   download (like the competitor's result list) is not evident from markup —
   verify visually when a browser is available.
3. **No embedded-image extraction mode in this tool.** Competitor surfaces
   "extract images only" next to full-page conversion (even if paywalled);
   we split it into a sibling tool with only a marketing cross-link. Users
   arriving from Smallpdf may look for the mode here.

### P2 (polish)

1. No per-page "download individually vs download all" choice at result time.
2. No cloud-save actions (Drive/Dropbox/OneDrive) — by design (local-first),
   but worth stating explicitly near results since switchers expect it.
3. Fixed render resolution with no quality/DPI choice; competitor also
   applies its own setting, so parity is acceptable, but the FAQ already
   documents the 144 dpi cap — keep it visible near the Convert button too.
4. Password-protected PDFs dead-end at an error with a text pointer to
   Unlock PDF; a direct "Open in Unlock PDF with this file" handoff would be
   smoother.

## Intern implementation spec

Build/keep these exact screens and states (original wording; do not copy
Smallpdf copy):

1. **Upload state.** Keep: drop zone + "Choose PDF or drag files here",
   "PDF (.pdf) · 1 file · 20 MB per file", "Clear selection". Add: accept
   attribute strictly `.pdf,application/pdf`; on non-PDF drop show "This tool
   takes PDF files only. You dropped <name>." Keep the tool usable with JS
   disabled message as-is.
2. **Configure state.** Keep the "Pages to export" field with its current
   label/hint. Add inline examples as placeholder text: `e.g. 1, 3–5`.
   Keep "Convert to PNG" as the sole primary action. Do NOT add an
   extract-images mode here — instead add a secondary link under Output
   options: "Need the photos inside the PDF instead? Extract embedded
   images →" linking to Extract Images.
3. **Processing state.** Per-page progress text: "Rendering page X of Y…".
   Disable Convert + pages field while running. Support cancel (abort render
   loop, return to configure with the file retained).
4. **Result state (main build item).** Render a thumbnail list, one row per
   page: thumbnail, label "Page N", size, individual Download button, Share
   link. ABOVE the list add two bundle actions: "Download all (.zip)" and
   "Download page …" is per-row. Suggested original copy for the bundle
   button: "Download all as ZIP". Generate the ZIP client-side
   (filename `<stem>-pages.zip`, entries `<stem>-page-<n>.png` in page
   order). If ZIP generation fails, fall back to individual downloads with
   notice "ZIP bundling failed — download pages individually below."
5. **Limits/errors (exact strings to keep/add).**
   - Keep: "Export up to 30 pages at a time. Enter a smaller page range."
   - Encrypted: "This PDF is password-protected. Unlock it first, then
     return here." with a button "Open in Unlock PDF" that forwards the file.
   - Over-limit source (>20 MB or >100 pages): "This PDF is <size> / <n>
     pages. This tool takes files up to 20 MB and 100 pages."
   - Empty/invalid range: "No pages match '<input>'. Use numbers and ranges
     like 1, 3–5 within 1–<n>."
6. **Responsive.** Mobile: single column; drop zone ≥ 88 px tall; thumbnail
   rows stack (thumbnail left, actions full-width below on <480 px). Bundle
   button sticky above the list on small screens.
7. **Keyboard / accessibility.** All controls real buttons/inputs with visible
   focus. Drop zone focusable (Enter/Space opens picker). Live region
   announces "Page X of Y rendered" and "Your PNGs are ready — N files."
   Thumbnails get alt "Preview of page N". Download buttons expose
   `aria-label="Download PNG of page N"`.
8. **Edge cases.** 1-page PDF (bundle button still offered; ZIP with 1
   entry); blank range with 100-page PDF (exports first 30, notice "Showing
   pages 1–30 of 100 — narrow the range for the rest."); huge pages hitting
   the 3 MP/2,400 px cap (note under result: "Large pages are scaled to fit
   2,400 px per side."); rotated pages render with rotation applied;
   grayscale/CMYK PDFs render onto white (no transparency); share limited to
   10 MB outputs with existing private-link flow.

## Acceptance checklist

- [ ] Upload accepts exactly one `.pdf` ≤ 20 MB; other types rejected with a
  named error.
- [ ] Blank range exports all pages (up to 30); `1, 3–5` exports exactly
  pages 1, 3, 4, 5; out-of-range/invalid input shows the "No pages match"
  error.
- [ ] 31+ page request shows the 30-page error; 100+ page source shows the
  source-limit error.
- [ ] Encrypted PDF shows the unlock error + working Unlock-PDF handoff.
- [ ] Each PNG downloads as `<stem>-page-<n>.png`, white background, ≤
  2,400 px per side.
- [ ] "Download all as ZIP" produces `<stem>-pages.zip` with entries in page
  order; single-page PDFs still work.
- [ ] Per-page progress announced; cancel returns to configure with file kept.
- [ ] Keyboard-only run (upload → range → Convert → download) succeeds;
  focus visible throughout; live-region announcements fire.
- [ ] Mobile 360 px: no horizontal scroll; bundle button reachable without
  scrolling past all thumbnails.
- [ ] No file content leaves the device except via explicit private Share.

## Evidence and blockers

- **Screenshots taken: 0.** No live screenshots — the in-app desktop browser
  is not attached to this session (`browser.not_attached`; retry requires
  opening the session in the OpenCode desktop app), so no tab could be opened
  on either our pages or smallpdf.com.
- **Substitute evidence saved under `.scratch/workflow-audits/pdf-to-png/`:**
  - `ours-public.html` — full SSR HTML of the public route (HTTP 200).
  - `ours-app.html` — full SSR HTML of the app route (HTTP 200).
  - (This audit file is the written record; re-capture real screenshots when
    a browser is available.)
- **Competitor download observed: NO (blocked).** No file was uploaded to
  Smallpdf and no download was clicked — uploads require an interactive
  browser, which was unavailable. Competitor configure/result/download/error
  claims above come from Smallpdf's own published pages (tool page +
  `smallpdf.com/pdf-image` + Smallpdf blog guides "Raster PNG Images from
  PDFs", "Extract Images From PDF", "Convert PDF to PNG"), fetched
  2026-12-10. Anything not stated there is marked "not observed".
- **Our conversion run: not executed end-to-end.** Fixture
  `.scratch/sample-2page.pdf` (2 pages, 2,288 bytes) was identified and both
  routes verified live (HTTP 200), but no upload/Convert/Download clicks were
  performed (same browser blocker). Our workflow description is grounded in
  rendered page text plus `export-pages.ts`, `image-export-definition.ts`,
  and `definition.ts` — re-verify with a live run + screenshots when a
  browser attaches.
- **Paraphrase note:** competitor wording above is paraphrased; only short
  control labels ("Choose Files", "Convert entire pages",
  "Extract images only", "Convert") are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Steps past the free path sit behind Pro-gated controls this audit did not enter (no credentials used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
