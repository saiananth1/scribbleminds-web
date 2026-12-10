# PDF Converter — competitor workflow audit

- Slug: `pdf-converter`
- Category: PDF (document conversion)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/pdf-converter/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/pdf-converter/
- Competitor: Smallpdf — URL actually used: https://smallpdf.com/pdf-converter
- Fixtures used:
  - `fixture-3page.pdf` (3 pages, 4.4 KB — built from repo `.scratch/sample-2page.pdf` + duplicated first page)
  - `fixture-scene.png` (120×80 RGB, 361 B — copy of `tests/fixtures/image-tools/scene.png`)
  - `fixture-image.png` (48×24 RGBA, 109 B — copy of `tests/fixtures/red-and-transparent.png`, listed for completeness)
  - `fixture-sample.txt` (67 B — copy of `.scratch/sample.txt`)
  - `fixture-unsupported.zip` (9 B dummy, for the unsupported-type check on our site only)
- Access state: guest on both sites, no login, no payment. No credentials used or recorded.
- Date of audit: 2026-12-10 (UTC).

## Competitor workflow, step by step

Competitor URL resolved with HTTP 200 and title "PDF Converter: Create & Convert PDF Files for Free". It is a full web workflow, not a 404/redirect and not a mobile-app-only landing (a mobile-app banner exists but the converter works in desktop Chromium).

### Landing / upload screen

- Heading area equivalent to "Free PDF Converter" with a large drop area: primary button "Choose Files" plus "or drop files here" hint text.
- Supporting line paraphrased: any file can be turned into a high-quality PDF, or a PDF turned back into common document/image formats, without install or account creation.
- Trust/marketing points (paraphrased, not copied): used by a very large user base; to-and-from Word/Excel/PowerPoint and images; works on desktop and mobile OSes.
- A native file input accepts many types in one control (`multiple`), including JPEG/GIF/BMP/PNG/TIFF/HEIC/WebP/AVIF/ZIP/PDF/DOC/DOCX/PPT/PPTX/XLS/XLSX/HTML/TXT/RTF/ODT/ODP/ODS/HWP/EPUB/CSV/TSV/PAGES. How-to structured data on the page describes the flow as: drop a file in, conversion starts in seconds, to-PDF is ready immediately, from-PDF asks for a target format first, then download or cloud save.

### Configure screen (differs by input type)

Observed with real uploads (guest, no login):

1. TXT (`fixture-sample.txt`): no persistent configure screen. File row shows name + byte size, status text passes through "Converting to PDF..." then "Working...".
2. PNG (`fixture-scene.png`): an assembly/configure screen appears before conversion. Visible controls: page-size selector showing "A4", orientation selector showing "Auto", margins selector showing "Small margins", output-mode selector showing "Separate PDFs", a primary "Finish" action, a "Select all" control, the staged file row, and an "Add PDF, image, Word, Excel, and PowerPoint files" hint. Conversion does not start until "Finish" is clicked.
3. PDF (`fixture-3page.pdf`): file row shows name + size ("4 kB") and "Working...", then a "Convert to:" tile list appears: Word (.docx), Excel (.xlsx), PowerPoint (.pptx), Image (.jpg), PDF OCR, PDF/A (.pdf). The user must pick one tile to continue. This audit clicked the Image tile.

### Processing state

- Short-lived status lines observed: "Converting to PDF..." (TXT), "Working..." (all three), then navigation to a `#r=result&t=<id>&i=convert` URL.
- No progress bar percentage was recorded; the transition took roughly 3–9 s for the tiny fixtures on this connection.

### Result screen

- TXT → PDF: header state "Done", result title split as `fixture-sample` + `.pdf`, summary "23 kB - 1 pages".
- PNG → PDF: header state "Done", result `fixture-scene` + `.pdf`, "7 kB - 1 pages".
- PDF → Image (Image tile): three per-page rows (`fixture-3page-images-0.jpg`, `fixture-3page-images-1.jpg`, `fixture-3page-images-2.jpg`, each marked "Done") plus one combined row (`smallpdf-convert-YYYYMMDD-HHMMSS.zip`, "3 files").
- Primary action on every result: "Download".
- Secondary actions visible: "Export As"; a "Continue in" / "Or continue in" group; "Start over"; "Add more files".
- Continue-in destinations observed: TXT result offered Compress, Merge, Annotate, Sign, Protect (plus Show more); PNG result added a tip card about working with images and offered PDF OCR, Compress, Annotate, Protect, Sign; PDF→Image result offered Compress, Merge, PDF OCR, Protect, Number Pages (plus Show more).
- PNG result also showed an "Export As" button and a tip panel; TXT/PNG results showed an "Add more files" control in the header.

### Download behaviour (observed, guest, free)

| Input | Competitor output | Filename observed | Size observed | Format |
|---|---|---|---|---|
| `fixture-sample.txt` (67 B) | single PDF | `fixture-sample.pdf` | 23,448 bytes, header `%PDF-1.7` | PDF, 1 page |
| `fixture-scene.png` (361 B) | single PDF (after Finish) | `fixture-scene.pdf` | 7,547 bytes | PDF, 1 page |
| `fixture-3page.pdf` (3 pp) via Image tile | ZIP bundle (default Download) | `smallpdf-convert-20261210-201130.zip` | 866,214 bytes; contains 3 JPGs (~427 KB each: `fixture-3page-images-0/1/2.jpg`) | ZIP of JPGs |

- All three downloads completed with `accept_downloads` guest context, no login wall, no payment prompt, no filename prompt (browser-suggested names above were accepted as-is).
- Single vs ZIP: to-PDF results download as one PDF; PDF→Image downloads as a ZIP by default while individual JPG rows are also listed.
- Share/Print/Continue: "Export As" and cloud-save style actions were visible but were NOT clicked in this audit (to avoid creating accounts or cloud sessions), so their post-click behaviour is unverified. No Print button was observed on the converter result screens.

### Reset / add-more / start-over behaviour

- "Add more files" remains in the result header (adds to the job without leaving the page, per label).
- "Start over" returns to the converter landing state (observed as a labelled button; click-through not exercised to preserve result evidence, but its label/purpose is unambiguous from context).

### Error and limit behaviour (competitor)

- Not triggered with these tiny fixtures. Page copy (paraphrased) states transfers use TLS encryption and processed files are deleted from servers after one hour; Pro upgrade prompts ("Get Pro") are present but did not block any of the three conversions.
- Daily/quotas, oversize, password-locked, and corrupt-file paths were not exercised; treat them as unverified.

## Control inventory

### Competitor controls actually seen

- Landing: "Choose Files" (file picker, multi), drag-and-drop zone, top nav (Compress/Convert/Organize/Edit/Sign/AI PDF/More/Documents/Account), "Log In", "Get Pro", mobile-app banner ("Get app"), language selector ("English"), support/format link lists (Word/Excel/PowerPoint/HTML/TXT/JPG/PNG/HEIC converters).
- TXT flow: staged file row (name + bytes), transient status ("Converting to PDF..." / "Working..."), result header ("Done"), result title + extension, size/pages summary, "Download" (button), "Export As" (button, not clicked), continue-in tool buttons, "Show more", "Start over", "Add more files".
- PNG flow: page-size selector ("A4"), orientation ("Auto"), margins ("Small margins"), output mode ("Separate PDFs"), "Finish" (primary), "Select all", staged file row, add-files hint, then the same Download/Export As/continue set.
- PDF flow: staged file row, "Working...", "Convert to:" tiles — Word (.docx), Excel (.xlsx), PowerPoint (.pptx), Image (.jpg), PDF OCR, PDF/A (.pdf) — then per-file "Done" rows, combined ZIP row with file count, "Download", continue-in tools, "Show more", "Start over", "Add more files".
- Validation observed: none triggered; every fixture here was accepted.

### Our current workflow (Scribbleminds, verified by upload)

Public and `/app/` routes share the same converter workspace; `/app/` adds the slim app shell (left rail, slim header, app Reset).

- Drop zone: icon, "Choose file" button, "or drag files here" hint, formats line ("PDF, JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, SVG, PSD, DNG, CR2, TXT, CSV, HTML · 1 file · 10 MB per file"), hidden native input with matching `accept`, single-file only (`maxFiles: 1`).
- Selection state: file list with name + size, "Clear selection" button, status line ("1 file selected."), workspace reveals post-upload.
- Workspace preview: toolbar with Zoom out (−), live zoom label (default 100%), Zoom in (+), Fit control; page-count readout for PDFs ("3 pages"); PDF pages render as canvases with "Page N of M" captions; images render inline; TXT/CSV/HTML show a placeholder panel with filename + "Ready to process on this device." Zoom controls disable at ends; TXT placeholder disables zoom.
- Workspace meta: `name (size)` line (e.g. `fixture-3page.pdf (4.4 KB)`).
- Type panels (exactly one visible): `data-panel="pdf"` / `"image"` / `"document"`, synced to hidden selects:
  - PDF input → "Convert to:" tiles: "Image (.jpg) — JPG images (one per page)" and "PNG image (.png) — PNG images (one per page)"; tiles use `aria-pressed` and drive hidden `pdf-output` select (jpg/png, default jpg).
  - Image input → tiles: "A4 portrait", "US Letter", "Fit to image" driving hidden `paper-size` select (a4/letter/fit, default a4).
  - Document (TXT/CSV/HTML) input → static note: "This file will be turned into a searchable PDF on your device. Click convert when you are ready." (no per-type options).
- Actions: "Convert file" submit (disabled until JS enables/valid file), "Upload again" (reopens picker), app-header Reset (clears form/workspace), status line (`role="status"`), error summary panel with alert + field links.
- Results: "Your result" list; each row shows output name + size and two buttons: "Download converted file <name>" (anchor with `download` attr, blob URL) and "Share privately <name>" (opens share dialog; dialog explains the file is uploaded only on link creation, recipient-email restricted, with expiry select, email field, "Upload and create link", "Copy link", "Close", and a sign-in gate: "Sign in in a new tab ... Check sign-in").
- Download behaviour observed (guest, free, local): PDF→JPG produced 3 files (`fixture-3page-page-1/2/3.jpg`, ~186–187 KB each, no ZIP); PNG→PDF produced `fixture-scene.pdf` (4.2–4.3 KB, `%PDF-1.7` verified via download); TXT→PDF produced `fixture-sample.pdf` (947 B). JPG vs PNG tile selection was verified to flip the hidden select; Fit tile click verified for image→PDF.
- Error behaviour observed: dropping `fixture-unsupported.zip` shows inline group error: ""fixture-unsupported.zip" is not a supported file type. Choose PDF, JPG, ...". Processor messages defined in code (not all triggered live): unlocked-PDF check, UTF-8/CSV/HTML validity, Western-European font coverage, 50-page / 200-CSV-row cap, 30 exported pages cap, password-locked PDF redirect to Unlock, 10 MB per-file cap.

## Gap analysis

### P0 (missing / broken relative to the audited flow)

1. Single-file only. Competitor input is `multiple` with "Add more files" / "Select all" / "Separate PDFs" semantics. Ours rejects a second file by design (`maxFiles: 1`); multi-image or multi-document bundles must use Images-to-PDF/Merge instead. At minimum the UI should say this before the user tries.
2. PDF→Office/OCR/PDF-A gap. Competitor PDF input offers Word, Excel, PowerPoint, Image, OCR, and PDF/A tiles. Ours offers only JPG/PNG export. Users dropping a PDF expecting "converter" breadth hit a dead end for Office paths (correct per scope — Office outputs are explicitly unaudited/unpublished — but the tile wall should set that expectation).
3. No ZIP bundle for multi-output. Competitor PDF→Image returns per-page files plus one ZIP; ours returns N loose downloads with no "download all". With 30 exportable pages this is a real usability gap.
4. Image→PDF has no orientation/margins/combine controls. Competitor exposes page size + orientation + margins + separate/combined PDFs + explicit Finish step. Ours has only A4/Letter/Fit and converts immediately.

### P1 (usability)

1. Result header lacks a summary. Competitor shows "Done" + `<name> + extension` + `size – N pages`. Ours shows per-row name/size only, no total/page count.
2. No continue-in cross-links on result. Competitor routes onward (Compress/Merge/OCR/Protect/Number Pages/Sign/Annotate). Ours offers only Download + Share privately.
3. "Convert to:" heading is static whileTiles change meaning per type; the document panel note ("searchable PDF") is shown for plain TXT/CSV/HTML and overpromises OCR-like behaviour.
4. Processing state is a single status line; competitor narrates stages ("Converting…/Working…/Done") and keeps the staged file row (name + bytes) visible throughout.
5. "Upload again" vs header Reset vs "Clear selection" overlap: three reset paths with subtly different scopes (picker reopen vs form reset vs selection clear) and no "Start over" equivalent label users recognise from the competitor.

### P2 (polish)

1. Zoom toolbar and Fit are PDF/image-only; document inputs get a disabled zoom group with no explanation.
2. Share dialog sign-in gate copy is long and procedural; competitor defers sharing to "Export As" without inline auth instructions.
3. No print affordance on either side (parity — not a gap), but competitor at least keeps cloud-save options in one "Export As" place rather than mixing Share into every result row.
4. Tile chevron icons imply navigation where the control is actually a radio-like select; `aria-pressed` is correct but the visual metaphor suggests drill-in.

## Intern implementation spec

Build/change exactly the screens below. Keep all user-facing wording original (do not lift competitor sentences); short labels such as Download, Start over, or format names may match by necessity.

1. Scope banner (public + app, above drop zone or in formats line):
   - Add one line: "One file per conversion. For bundles, use Images to PDF or Merge PDFs." Link both names to their tool pages.
2. PDF input panel (when a PDF is staged):
   - Keep the two tiles (JPG / PNG). Add a muted note under them: "PDFs export as page images here. Word, Excel, PowerPoint, OCR, and PDF/A exports are not offered in this browser converter." No new buttons.
   - Result: when outputs > 1, add a third row at top: "All pages (ZIP)" with a "Download all (.zip)" button that zips the already-generated blobs client-side. Keep individual per-page Download buttons. Name the ZIP `<input-stem>-pages.zip`.
3. Image input panel:
   - Keep A4 / US Letter / Fit tiles. Add an orientation segmented control (Portrait / Auto) and a margins select (Small / Normal) — layout-only options plumbed into the existing PDF assembler; both default to current behaviour (Portrait-equivalent, small margins) so current outputs do not change.
   - Rename the static heading to "Convert to PDF:" for image/document inputs (keep "Convert to:" for PDF inputs) so the heading matches the outcome.
4. Document (TXT/CSV/HTML) panel:
   - Replace the note with: "This file becomes a PDF on your device. Choose Convert file when you are ready." Keep behaviour identical.
5. Staged-file + progress states:
   - Keep the staged row visible from selection through result: `name — size`. During processing set status to "Working…" and disable Choose/Convert/Upload-again. On success set status to "Done — <N> file(s), <M> pages." Derive pages from the preview (PDF page count) or result count; never invent counts.
6. Result header:
   - Above the list, render: "Done" + output title + total size. Keep per-row name/size/Download/Share rows unchanged.
   - Add a "Continue in" row of plain links (no new processing): Compress PDF, Merge PDFs, Protect PDF. These link to tool pages, not to prefilled jobs.
7. Reset semantics:
   - Rename workspace "Upload again" to "Add a different file" (same behaviour: reopen picker). Keep header Reset and "Clear selection" as-is. After any reset, focus the Choose button and announce via the status line.
8. Responsive:
   - ≤720 px: tiles stack full-width; preview toolbar wraps (− / % / + / Fit on one row, page count below); result rows stack with full-width Download buttons; share dialog fits viewport with scrollable content.
   - ≥1024 px: keep current two-column workspace (preview left, panel right).
9. Keyboard / accessibility:
   - Tiles remain real `<button>`s with `aria-pressed`; arrow keys optional, Tab + Enter mandatory. Hidden selects stay in sync (already true — preserve).
   - Status line keeps `role="status"`; error summary keeps focus management; result heading keeps `tabindex="-1"` focus on appearance.
   - Zoom buttons keep labels (Zoom out / Zoom in / Fit to width) and disabled states; live region announces the percentage.
   - All actions reachable without drag-and-drop (picker + buttons only — already true).
10. Edge cases:
    - 0-byte file, >10 MB file, unsupported extension, encrypted PDF, >30-page PDF export, >256 KiB or >50-page document, non-UTF-8 text, characters outside the supported font: each shows the existing inline message; workspace does not open for rejected files.
    - Cancelling the picker (no file) leaves prior state untouched.
    - Converting twice without re-upload replaces prior blob URLs (revoke old ones — already true) and moves focus to the result heading.
    - Share dialog: closing returns focus to the invoking Share button; without sign-in the dialog stays explanatory and never uploads bytes.

## Acceptance checklist

- [ ] Dropping one PDF shows only the JPG/PNG tiles; dropping one image shows only the paper-size tiles; dropping TXT/CSV/HTML shows the revised document note.
- [ ] Converting the 3-page PDF fixture with JPG selected yields one download per page named `<stem>-page-N.jpg` plus an "All pages (ZIP)" row producing `<stem>-pages.zip` containing exactly those files.
- [ ] Converting the PNG and TXT fixtures each yields exactly one PDF download with the current names/sizes (scene ≈ 4 KB, sample ≈ 1 KB) and valid `%PDF` headers.
- [ ] Banner links to Images to PDF and Merge PDFs exist on both routes.
- [ ] Result header shows "Done", output title, total size, and page/file counts; "Continue in" links navigate to Compress/Merge/Protect pages.
- [ ] "Add a different file" reopens the picker; header Reset and "Clear selection" both return to the empty state with focus on Choose.
- [ ] Unsupported file shows the supported-formats error and does not open the workspace.
- [ ] Keyboard-only run (Tab/Enter, no mouse) completes PDF→JPG, image→PDF, and TXT→PDF; screen-reader run announces selection, "Working…", "Done", zoom %, and errors.
- [ ] 360×800 viewport: no horizontal scroll; tiles, toolbar, results, and share dialog all usable.

## Evidence and blockers

Screenshots saved under `.scratch/workflow-audits/pdf-converter/` (27 PNG screenshots; fixture/download/ZIP files excluded from count):

- Ours: `ours-public-landing.png`, `ours-public-pdf-workspace.png`, `ours-public-pdf-tile-png.png`, `ours-public-pdf-result.png`, `ours-public-pdf-result-full.png`, `ours-public-pdf-preview-zoom.png`, `ours-public-image-workspace.png`, `ours-public-image-result.png`, `ours-public-txt-workspace.png`, `ours-public-txt-result.png`, `ours-app-landing.png`, `ours-app-image-workspace.png`, `ours-app-image-result.png`, `ours-public-share-dialog.png`, `ours-public-unsupported-error.png` (15).
- Competitor: `competitor-landing.png`, `competitor-txt-after-upload.png`, `competitor-txt-result.png`, `competitor-txt-result2.png`, `competitor-pdf-choose.png` (= `competitor-pdf-step1.png` / `competitor-pdf-result.png` duplicates of the tile screen), `competitor-pdf-image-option.png`, `competitor-pdf-images-result.png`, `competitor-png-configure.png`, `competitor-png-result.png` (= `competitor-png-after-finish.png` state), `competitor-png-after-finish.png` (11 unique states).
- Downloads captured: ours `dl-fixture-scene.pdf` (4,326 B, `%PDF-1.7`); competitor `competitor-dl-fixture-sample.pdf` (23,448 B), `competitor-dl-png.pdf` (7,547 B), `competitor-dl-3page-images.zip` (866,214 B, 3 JPGs).

Download observed without signup/payment: ours yes (all three fixtures, local blob downloads); competitor yes (all three flows, guest, no login wall).

Blockers / unverified (no invention):

- The OpenCode in-app browser API reported no attached desktop browser (`tabs.list` → `connected: false`), so this audit drove a local Playwright Chromium instead. All screenshots/downloads above are real captures, not mockups.
- Competitor "Export As" / cloud-save targets, Pro-gated paths (e.g. OCR tile), quotas, oversize/corrupt/encrypted inputs, and "Start over"/"Add more files" click-throughs were not exercised; treat those steps as unverified.
- Our share flow was opened only to the pre-sign-in dialog; no authenticated link was created and no bytes were uploaded.
- Paraphrase rule kept: competitor marketing explanations are summarised above; only short control labels are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/document-conversions.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
