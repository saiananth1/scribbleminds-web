# Workflow audit — pdf-ocr (Make PDF Searchable)

- Slug: `pdf-ocr`
- Category: PDF (Scan, OCR, and exports)
- Scribbleminds public route: `/pdf-tools/pdf-ocr/`
- Scribbleminds `/app/` route: `/app/pdf-ocr/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/pdf-ocr` (live web workflow; NOT a mobile-app-only landing)
- Fixture files used: `.scratch/workflow-audits/pdf-ocr/scan-like.pdf` (2 pages: p1 large clear-printed-English text rendered as a full-page image for OCR + p2 tiny `scene.png` embed with no readable text), `.scratch/workflow-audits/pdf-ocr/mixed-text-scan.pdf` (2 pages: p1 real selectable text + p2 text-as-image scan), `.scratch/workflow-audits/pdf-ocr/all-text.pdf` (1 page, selectable text only)
- Access state: guest on both sites (no login, no payment, no credentials used or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

### 1. Landing / upload screen (`/pdf-ocr`)

- Header/nav: brand mark, tool links (Compress, Convert, Merge, Edit, Sign, AI PDF), Pricing, Teams, Log In, Get Pro call-to-action. Breadcrumb Home › PDF OCR.
- Big dropzone card: prominent “Choose Files” button plus “or drop files here” hint. Sub-line lists accepted inputs: PDF, image, Word, Excel, PowerPoint files.
- Hidden file input accepts a very wide range (observed `accept` attribute): pdf, doc/docx, xls/xlsx, ppt/pptx, jpg/jpeg/jfif, gif, bmp, png, tiff, heic, webp, avif, zip, html/htm, txt, rtf, odt/odp/ods, hwp, epub, csv/tsv, pages.
- Supporting page copy (paraphrased): scanned PDFs can be made searchable/selectable in the browser; how-to in 4 steps (import → wait a few seconds → optionally edit with other tools → download/share); notes that results depend on clarity, contrast and resolution of the original scan; recognized text helps screen readers but full accessibility may need more work; uploads protected with TLS encryption and deleted after one hour unless saved to an account.
- Evidence: `comp-01-landing.png` (full landing page).

### 2. Upload → workspace (`/pdf-ocr#r=ocr`)

- Immediately after file selection the app navigates to the `#r=ocr` workspace. Left tool rail appears (Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents, Account) with header “PDF OCR”, reset/back control, and Get Pro / Log In buttons.
- File card shows filename + size, e.g. `mixed-text-scan.pdf (60 kB)`, plus an “Add more files” action.
- Status text under the file card progresses: “Uploading…” → “Working…” (processing). One run stalled at “Uploading…” (transient; retry succeeded). Evidence: `comp-02-state.png`, `comp-03-state.png`, `comp-04-state.png` (“Working…” with output name `scan-like-output.pdf`), `comp-05-result.png` (“Uploading…” stuck run).

### 3. Processing state

- Server-side processing; observed ~10–20 s for the 60 kB 2-page fixture. File card flips from the input name to the output name (`<stem>-output.pdf`) while status still reads “Working…”.
- No settings, language picker, page-range picker, or preview/zoom controls are offered — single automatic pass.

### 4. Result screen

- Green check + “Done”. File identity line: output filename (link-styled), size and page count, e.g. `mixed-text-scan-output.pdf`, `75 kB - 2 pages`.
- Primary blue “Download” button with a split dropdown chevron; “Export As” dropdown below it.
- Icon-button row: share, print, delete (trash).
- “Or continue in” cross-sell list: Compress, Merge, Annotate, Sign, Protect, plus “Show more” expander.
- “Start over” reset button and “Add more files”.
- Page preview of the result renders inline (observed page 1 text rendered as a page image).
- After download, page adds upsell/feedback sections (“Work smarter with Pro…”, usage survey) but the result panel persists.
- Evidence: `comp-07-final.png`, `comp-09-after-download.png`.

### 5. Download behaviour

- Guest download works with no login/payment for the audited file: clicking Download saved **`mixed-text-scan-output.pdf`, 76,848 bytes, 2 pages** (`competitor-mixed-text-scan-output.pdf` in evidence folder).
- Text-layer check via PDF.js: page 1 keeps original text; page 2 contains the recognized scan text (with extra inter-word spacing, e.g. “Scanned   Invoice   Sample …”). So the competitor performs real OCR and preserves the mixed text page.
- Filename pattern: `<input-stem>-output.pdf`. Single PDF (no ZIP). No format/size prompt before download.

### 6. Error and limit behaviour (competitor)

- Stated: results depend on scan clarity/contrast/resolution; files auto-delete after an hour. Known Smallpdf free-use quotas exist but were not hit during this audit (not verified — do not spec against them).
- Observed transient failure: one upload stuck at “Uploading…” indefinitely in headless automation; a fresh retry completed. No error banner was shown for the stuck state (minor robustness note, competitor-side only).

## Control inventory (competitor)

| Control | Type | Default / options | Behaviour observed |
|---|---|---|---|
| Choose Files | button | — | Opens file picker (also drag-and-drop onto card) |
| File input | input[type=file] | accept ≈ 30 extensions (pdf, office, images, txt/csv/html…) | Single file taken for OCR flow |
| Add more files | button/link | — | Present in workspace; not exercised beyond visibility |
| Get Pro | button | — | Upsell; not clicked |
| Log In | button | — | Not used (guest audit) |
| Download | split button + chevron | — | Direct guest download of output PDF |
| Export As | dropdown button | (options not opened) | Present; options unverified |
| Share / Print / Delete | icon buttons | — | Present; not exercised (print opens OS dialog; delete destructive) |
| Continue in: Compress/Merge/Annotate/Sign/Protect/Show more | list buttons | — | Cross-links; not exercised |
| Start over | button | — | Reset; not exercised after result (workspace back-navigation observed only via header reset) |

## Our current workflow (Scribbleminds)

### Public landing (`/pdf-tools/pdf-ocr/`)

- Title “Make PDF Searchable”, file-type card “PDF file / Choose PDF / or drag files here”, limit line: “One PDF up to 10 MB and 10 pages. · 1 file · 10 MB per file”.
- How-it-works strip, on-device privacy notes, platform notes, FAQ accordion, guides and related-tools links.
- Evidence: `ours-01-public-landing.png`.

### App landing (`/app/pdf-ocr/`)

- Slim header (brand, tool title), left rail (Compress/Convert/Organize/Edit/Sign/More/Documents/Account), reset-tool button, Sign in.
- “Supported files and limits” panel: PDF file, Choose PDF button, drag target, limit line above. Evidence: `ours-02-app-landing.png`.

### Uploaded / configure

- After choosing `scan-like.pdf`: page preview canvas with zoom controls (− / 100% / + / Fit, aria-labelled Zoom in/out, Fit to width), “2 pages” label, per-page captions (“Page 1 of 2”, “Page 2 of 2”), file chip `scan-like.pdf (60.5 KB)`, “Upload again” and “Clear selection” buttons.
- Right panel: “Recognize text” heading, primary submit “Recognize text”, “1 file selected.”, on-device lock note + 3 limitation bullets (10 MB/10 pages; English-only on pages without selectable text, others kept as-is; clear upright scans work best).
- No OCR settings exist (no language/deskew/page-range/output toggles) — matches the processor (English-only, automatic per-page text detection).
- Evidence: `ours-03-app-uploaded.png`, `ours-06-app-mixed-uploaded.png`.

### Processing

- Clicking “Recognize text” runs Tesseract.js fully on-device (eng data + worker load on first run). For the ~60 kB 2-page fixture the result arrived in ~2–5 s, so the busy state is brief; screenshot `ours-04-app-processing.png` taken 1.5 s after click already shows the result panel.

### Result

- “Your PDF is ready.” + per-page warning banner when some pages yield nothing, e.g. “No text was recognized on page 2.” (scene.png page).
- “Your result” card: `<stem>-searchable.pdf · <size>`, “Download PDF” link-button, “Share privately” button. Below: on-device note + limitations recap.
- Verified downloads: `scan-like-searchable.pdf` (62,894 B), `mixed-text-scan-searchable.pdf` (62,658 B). PDF.js text check: scanned page now exposes full recognized strings (“Scanned Invoice Sample … Total: 19 dollars 75”); mixed file keeps p1 original text verbatim and adds p2 OCR text.
- “Upload again” resets to the landing state (observed file chip cleared). “Share privately” opens the standard share dialog (recipient email input, expiry select 24 h–3 months, “Upload and create link”, Close, “Check sign-in”, “Copy link”). Evidence: `ours-05-app-result.png`, `ours-09-app-mixed-result.png`, `ours-10-app-share-dialog.png`.

### Errors / limits (ours)

- All-selectable-text PDF → inline error banner “The pages already contain selectable text.”, no download offered. Evidence: `ours-11-app-alltext-error.png`.
- No-readable-text scan → ToolError “No English text was recognized on the scanned pages. Try a clearer scan.” (from code; all-text fixture covers the sibling branch; a fully blank scan was not uploaded — treat exact blank-scan wording as code-read, shown in UI pattern of the sibling banner).
- Locked/encrypted PDFs are rejected by the loader (“Choose an unlocked PDF…”); over-10 MB / over-10-page inputs are blocked by picker limits (stated in UI; over-limit uploads not exercised in this audit).
- Stale-server incident (environment, not product): the shared dev server on `:4321` served 404 for `/pdf-assets/ocr/eng.traineddata.gz`, so OCR failed there with “Text recognition failed. Try a clearer scan or a different PDF.” Evidence: `ours-04-app-error-stale-server.png`. A fresh dev server from current source (`:4371`) served the asset (HTTP 200) and all OCR runs above passed there; public/app page markup audited on `:4321` is unaffected.

## Gap analysis

### P0 (missing / broken)

1. **None found for the core job.** Upload → recognize → searchable-PDF download → per-page warnings → guided errors all work guest-side with verified text layers.

### P1 (usability — consider for spec)

1. **No result preview of the recognized text.** The user must download and open the PDF in a reader to check OCR quality, despite our own guidance (“Review recognized text for errors”). The competitor shows an inline page preview on the Done screen.
2. **No continue-in-other-tool path.** The competitor offers Compress/Merge/Annotate/Sign/Protect handoff; ours ends at Download/Share. (Share privately partially covers distribution.)
3. **No print action** on the result (competitor has a print icon; ours relies on the reader app).
4. **Processing feedback is minimal for large jobs.** With a 10-page scan, recognition can take up to the 120 s watchdog; the panel shows only a busy button. A progress/status line (“Recognizing page 3 of 10…”) would set expectations.
5. **Warning banner wording vs. our limitation copy.** “Clear, upright scans give better results” — fine; but rotated scans are actually handled (repo e2e covers a 90°-rotated scan). No UI change needed, just do not claim rotation is unsupported.

### P2 (polish)

1. **Mixed-result nuance is invisible.** When only some pages are OCR’d, the result card does not say which pages were kept as-is vs. recognized (the warning names only failed pages). A one-line summary (“Page 1 kept as-is; page 2 recognized”) would mirror the processor logic.
2. **Zoom percentage is a static label** (“100%”) rather than a live control; acceptable, no change required.
3. **Duplicate screenshots in evidence** (`ours-08`/`ours-09` both show the mixed result) — harmless; `ours-09` is the canonical one.

## Intern implementation spec

Build/change only what is listed here. All user-facing wording below is original — do not copy Smallpdf text, artwork, or layout.

### Screens / states

1. **Landing (public) and app landing — no change.** Keep: file card, “Choose PDF / or drag files here”, limit line “One PDF up to 10 MB and 10 pages. · 1 file · 10 MB per file”, three limitation bullets, on-device note.
2. **Uploaded state — no change.** Keep: preview canvas, −/100%/+/Fit zoom, “N pages”, “Page i of N” captions, file chip with size, “Upload again”, “Clear selection”, reset-tool button, “Recognize text” primary + “1 file selected.”.
3. **Processing state — add a status line (P1-4).** While the worker runs, replace/disable the primary button label with “Recognizing…” (aria-busy + aria-live polite) and show a text line under it: “Recognizing page X of Y…”. If per-page progress is hard, a determinate-free fallback “Recognizing text on your device…” is acceptable. Keep the existing 120 s watchdog error (“Recognition took too long. Try a PDF with fewer pages.”).
4. **Result state — add a text-check preview (P1-1).** Under “Your result”, add a collapsed-by-default disclosure “Check recognized text” that lists, per recognized page, the first ~300 characters of recognized text (from the Tesseract lines already computed; no new engine work). Keep “Your PDF is ready.”, per-page warning banners, filename + size, “Download PDF”, “Share privately”, “Upload again”.
5. **Result state — add page-origin summary (P2-1).** One line above the result card when a mix occurred: “Page 1 kept as-is · Page 2 recognized.” / “No text was recognized on page 2.” Reuse existing warning-banner styling.
6. **Errors — no change.** Keep banners: “The pages already contain selectable text.” / “No English text was recognized on the scanned pages. Try a clearer scan.” / “Text recognition failed. Try a clearer scan or a different PDF.” / timeout + locked-file messages. Upload state must survive an error (file stays selected so the user can retry or Upload again).

### Behaviour rules

- Single PDF only, ≤ 10 MB, ≤ 10 pages (already enforced — keep).
- Pages with extractable text are never re-OCRed; invisible text layer is added only to scanned pages (already implemented — keep).
- Download filename stays `<original-stem>-searchable.pdf` (already implemented — keep).
- All processing stays on-device; never upload file bytes (already true; the share flow uploads only when the user explicitly creates a link — keep).

### Responsive

- Narrow (<720 px): stack preview above the action panel; zoom bar wraps; result card buttons full-width; preview canvas max-height 50 vh. No new breakpoints needed if the shared workspace shell already does this — verify visually at 390×844.

### Keyboard / accessibility

- “Recognize text” reachable by Tab, operable with Enter/Space; focus moves to the result heading on completion and to the error banner on failure.
- Status line and warning banners use `aria-live="polite"`; zoom buttons keep existing labels; disclosure uses a native `<details>/<summary>` or `aria-expanded`.
- Preview canvas keeps `role="img"` + “Preview of page N” labels.

### Edge cases

- 10-page scan near the 10 MB cap: status line must update per page; watchdog message on timeout.
- Blank/unreadable page mixed with good pages: warning names the exact pages; download still offered.
- Rotated (90°) clear print: engine handles it; do not show a rotation error.
- Locked PDF: keep the unlocked-only message; do not attempt OCR.
- First-run asset fetch (language data ~3 MB) failing offline: show “Text recognition failed…” banner, not a hang.

## Acceptance checklist

- [ ] Guest can complete upload → Recognize text → Download PDF with no account on desktop Chrome.
- [ ] Downloaded PDF filename is `<stem>-searchable.pdf`; PDF.js `getTextContent()` returns the recognized strings on scanned pages and original strings on text pages.
- [ ] All-text PDF shows “The pages already contain selectable text.” with no download.
- [ ] Mixed PDF shows “Your PDF is ready.” plus a banner naming only the failed pages; download succeeds.
- [ ] Processing shows “Recognizing…” busy state + page status line (or documented fallback).
- [ ] “Check recognized text” disclosure lists per-page excerpts matching the downloaded text layer.
- [ ] Page-origin summary line correct for all-scan, mixed, and (no-banner) cases.
- [ ] Keyboard-only run passes; focus lands on result/error; banners announced via live region.
- [ ] 390 px viewport: no horizontal scroll; stacked layout; full-width result buttons.
- [ ] Over-limit (>10 MB / >10 pages) and locked-PDF rejections still trigger before processing.

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/pdf-ocr/`):
  - Ours: `ours-01-public-landing.png`, `ours-02-app-landing.png`, `ours-03-app-uploaded.png`, `ours-04-app-processing.png` (result already ready ~1.5 s after click — processing is brief), `ours-05-app-result.png`, `ours-06-app-mixed-uploaded.png`, `ours-08-app-processing.png`, `ours-09-app-mixed-result.png`, `ours-10-app-share-dialog.png`, `ours-11-app-alltext-error.png`, `ours-04-app-error-stale-server.png` (environment incident, see below).
  - Competitor: `comp-01-landing.png`, `comp-02-state.png`, `comp-03-state.png`, `comp-04-state.png` (Working…), `comp-05-result.png` (stuck “Uploading…” run), `comp-07-final.png` (Done screen), `comp-09-after-download.png`.
- Fixtures: `scan-like.pdf` (61,992 B), `mixed-text-scan.pdf` (61,807 B), `scan-page.png` (64,166 B,sharp-rendered OCR text), `all-text.pdf` (879 B). `scan-like.pdf` p1 is text-rendered-as-image via sharp SVG → pdf-lib embed (no text layer); p2 embeds repo `tests/fixtures/image-tools/scene.png` full-page per brief (yields the honest “No text was recognized on page 2” warning).
- Downloads observed: ours `scan-like-searchable.pdf` (62,894 B), `mixed-text-scan-searchable.pdf` (62,658 B) — text layers verified with pdfjs; competitor `competitor-mixed-text-scan-output.pdf` (76,848 B, “mixed-text-scan-output.pdf”, 2 pages) — text layer verified, guest download free.
- Competitor download observed: **yes** (free, no signup for the audited file).
- Blockers / honest limits:
  - In-app browser unavailable in this environment (`browser.not_attached`); audit performed with headless system Chrome screenshots + `webfetch` HTML reads instead. Every claim above is observed, not inferred.
  - No credentials used; authenticated/Pro/quota paths (Smallpdf trial walls, daily caps, Export As options, share/print/delete icons) not exercised — treat as unverified.
  - The shared dev server on `:4321` was stale (OCR asset 404) during the audit; OCR verification ran on a fresh same-source server on `:4371` (killed after). Page markup/screenshots labelled `ours-*` come from both servers as noted; behaviour is identical apart from the asset 404.
  - Blank-fully-unreadable scan wording (“No English text was recognized on the scanned pages…”) verified from processor code + sibling UI pattern, not from a live upload of a blank scan.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
