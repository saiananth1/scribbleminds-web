# Workflow audit — Extract PDF Pages

- Title: Extract PDF Pages
- Slug: `extract-pdf-pages`
- Category: PDF (Viewing and page tools)
- Scribbleminds public route: `/pdf-tools/extract-pdf-pages/`
- Scribbleminds app route: `/app/extract-pdf-pages/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/extract-pdf-pages`
- Fixture used: `.scratch/sample-2page.pdf` (2 pages, verified with pdf-lib; meets >=2-page requirement, so no generated fixture needed)
- Access state: guest (no login, no payment; interactive competitor workspace not entered — see Blockers)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Source: Smallpdf Extract PDF Pages landing content fetched 2026-12-10 (page loads, HTTP 200). Interactive upload/workspace/result screens were NOT reached because no desktop browser was attached to this audit session, so steps 2–5 below are the documented product flow paraphrased from the page's own how-to and feature sections, not first-hand clicks.

1. Landing screen:
   - Heading equivalent to "Extract PDF Pages" with a large dropzone.
   - Primary control labelled "Choose Files" plus "or drop files here".
   - Supporting text lists accepted inputs: PDF, DOC, XLS, PPT, PNG, JPG.
   - Trust/privacy notes: free to start, no software install, TLS encryption, ISO 27001 mention.
2. Upload / getting-ready state:
   - Page shows a "Getting your file ready..."-style transitional state after file choice (per fetched copy: "Select files / Add PDF, image, Word, Excel, and PowerPoint files").
   - Single-file and multi-file extraction are both described ("Extract Pages From Multiple PDFs").
3. Configure / page-selection screen (documented flow, not clicked):
   - Document renders as page thumbnails.
   - User ticks a box on each page to keep.
   - Documented How-To (paraphrased): (1) import or drag file in, (2) tick boxes for wanted pages, (3) toggle single-file vs separate-files output, (4) press "Finish", (5) download result.
   - Output choice: save selection as one combined document OR as separate PDF per extracted page. Page also mentions converting the new file onward to JPG, Word, PowerPoint and other formats.
   - Original file is left unchanged; extraction creates a new file.
4. Processing state (not observed): implied short processing after "Finish". No timing, spinner text, or progress detail captured.
5. Result screen (not observed):
   - Download of the new PDF(s): single combined file or multiple separate files depending on the toggle.
   - Follow-on actions advertised: convert result to JPG / Word / PowerPoint / other formats via related tools.
   - Reset behaviour advertised: start free right away, return to tool for another file. Exact labels for start-over / add-more / share / print were not observed.
6. Download behaviour:
   - Filename, format, size, ZIP-vs-single, share/print/continue: NOT OBSERVED (blocked — no browser). Not recorded to avoid invention.
   - Page states the tool is free to use with usage limits possibly applying. No paywall or login wall was encountered on the landing content itself; whether download requires account/payment after N uses is unverified.

## Control inventory

Competitor controls (from landing/how-to copy; short labels only; options/behaviour marked observed vs documented):

| Label | Type | Default / options | What it does (observed or documented) | Validation |
| --- | --- | --- | --- | --- |
| Choose Files | button | — | Opens file picker (observed as landing CTA) | Documented inputs: PDF, DOC, XLS, PPT, PNG, JPG |
| Drop files here | dropzone | — | Drag-and-drop upload alternative | Not tested |
| Page checkbox / tick box | checkbox per thumbnail | unchecked | Marks a page for extraction | Documented; interaction not tested |
| Single vs Separate toggle | toggle/choice | single combined (implied default) | Chooses one combined PDF vs one PDF per page | Documented in how-to step 3; exact widget not seen |
| Finish | primary button | — | Confirms selection and builds output | Documented; not clicked |
| Download | button(s) | — | Saves result file(s) | Not observed; filename/format unknown |
| Convert result (JPG / Word / PPT / other) | links/buttons | — | Sends new PDF to conversion tools | Advertised; not tested |
| Rate this tool (4.7/5) | rating widget | — | User rating display | Observed on landing; non-workflow |

Our (Scribbleminds) controls — verified in `src/tools/pdf/PdfWorkspace.astro` + `src/tools/pdf/workspace.ts` + `src/tools/pdf/edit-pdf.ts`:

| Label | Type | Default / options | What it does | Validation |
| --- | --- | --- | --- | --- |
| Choose PDF | button | — | Opens single-file picker (`accept=".pdf,application/pdf"`, `multiple` off) | Rejects non-PDF, empty, >20 MB with inline error |
| Drop zone ("or drop a PDF here") | dropzone | — | Same as Choose PDF via drag-drop | Same validation; dragover highlight via `data-over` |
| Clear selection | button (hidden until file chosen) | — | Clears files, pages, results; focuses Choose | Announces "Selection cleared." |
| Page list with checkbox per row | checkbox list | unchecked (public route); checked in crop-only appMode, not extract | Marks pages to keep; live count announced | Requires >=1 checked or run fails: "Select at least one page to continue." |
| Select all | button | enabled unless all checked | Checks every page | Disabled state toggles; moves focus on completion |
| Clear page selection ("Clear" in studio) | button | disabled when none checked | Unchecks every page | Same focus/disabled behaviour |
| Preview (per row, public route) | button | — | Jumps main preview to that page; in app grid also opens preview drawer | Sets `aria-current` on active row |
| Previous page / Next page | buttons | — | Steps preview index | Disabled at ends |
| Page number input + "of N" | number input | 1 | Direct page jump; Enter confirms | Clamped to 1..N; invalid resets |
| Zoom out / Zoom in + % label | buttons + live % | 100%, 50–250% in 25% steps | Re-renders preview canvas | Disabled at 50% / 250% |
| Preview canvas region | scrollable region (`role=region`, `tabindex=0`) | — | Shows rendered page via PDF.js | Status line announces "Rendering page N…" / "Page N ready." |
| Extract selected pages (`data-run`) | primary button | disabled until PDF loaded | Builds new PDF from checked pages in list order via pdf-lib `copyPages` | Status "Processing…", then "Your PDF is ready to download."; errors inline |
| Downloads section → Download PDF link | download link | filename `<stem>-extracted.pdf` | Downloads blob URL; label shows filename + formatted size | Output capped at 80 MB (`addResult` check in `pdf-files.ts`) |
| Share privately (per result, <=10 MB) | button | only when `canShareResult` | Opens share dialog (expiring link to one verified email) | Gated by sign-in; dialog handles upload/host flow |
| Upload again (app route) | button | — | Reopens picker | Disabled while busy |
| Local processing & limits (details) | disclosure | collapsed | Shows processing note + 4 limits | Informational |
| Header reset (`data-app-reset`, app shell) | button | — | Aborts job, resets margins/paper, clears selection | Outside workspace root; wired in `workspace.ts` |

Limits enforced (code): one PDF, <=20 MB, <=100 pages input; output <=80 MB; encrypted files rejected ("Choose an unlocked copy"); unreadable files rejected ("save a fresh copy"); bookmarks/forms/signatures not guaranteed to carry over.

## Our current workflow, step by step

Verified via code + `webfetch` of both routes (dev server HTTP 200 on `/pdf-tools/`, `/app/extract-pdf-pages/`, `/pdf-tools/extract-pdf-pages/`). Interactive clicks not performed (no browser); behaviour below is read directly from event handlers, not inferred.

1. Landing / pre-upload:
   - Public page shows hero dropzone ("Choose PDF / or drop a PDF here"), marketing copy, how-to (4 steps), FAQs (6), related tools, limits list, and an empty workflow panel (controls hidden, `data-controls hidden`, run disabled).
   - App page (`/app/extract-pdf-pages/`) shows the same dropzone in the app shell with left rail; workspace starts in `app-empty` state.
2. Upload:
   - Click Choose PDF or drop one PDF. `chooseFiles()` validates type/size, then `openLocalPdf()` (PDF.js) opens it; status "Opening PDF…".
   - On success: `controls.hidden=false`, list of pages drawn (checkbox + "Page N" + Preview button + thumbnail in appMode), preview source set to page 1, status shows `"<name> · N pages"`. `Download original PDF` link is viewer-only, so absent here.
   - Multi-file drop shows "Choose one PDF." error; oversize/non-PDF/empty shows specific error; encrypted/unreadable surfaces after open attempt.
3. Configure:
   - Check wanted pages (any combination, non-consecutive allowed; order = current list order). Select all / Clear helpers. Preview each page at 50–250% with prev/next/numeric entry. App grid route uses thumbnail grid + collapsible preview drawer with Close preview; public route uses side-by-side list + always-visible preview.
   - Screen-reader announcements: selection count ("N of M pages selected."), move/status text, zoom % (`aria-live=polite`), preview status (`role=status`).
4. Processing:
   - Click "Extract selected pages". `editPdf(file, 'extract', …)` copies only checked pages (`copyPdfPages`) into a fresh `PDFDocument`, preserving checked order. Status "Processing…"; controls disabled (`aria-busy`).
5. Result:
   - Downloads section unhides with one row: `<stem>-extracted.pdf · <size>` + "Download PDF" link + "Share privately" button when eligible (<=10 MB, signed in).
   - Status "Your PDF is ready to download." Original file untouched. No add-more-files (single-PDF tool), no separate-PDFs-per-page option, no onward-convert button, no print action.
6. Reset:
   - "Clear selection" (public) or header reset / "Upload again" (app) clears files, pages, thumbnails, object URLs, results; focus returns to Choose. Changing selection clears prior results (`afterChange`).

Functional check performed: pdf-lib copy of page 2 from `.scratch/sample-2page.pdf` into a 1-page PDF succeeded (1,484 bytes, written to `.scratch/workflow-audits/extract-pdf-pages/output-sample.pdf`). This mirrors `copyPdfPages` logic but is not the full workspace UI run.

## Gap analysis

P0 (missing / broken vs competitor or spec):

- P0-1 Single combined output only. Competitor documents a single-vs-separate toggle (one PDF per extracted page). Ours always emits one `<stem>-extracted.pdf`. Users wanting per-page files must re-run or use Split PDF.
- P0-2 Single input file only. Competitor documents selecting pages across multiple PDFs in one job. Ours rejects >1 file ("Choose one PDF."). Multi-source extraction requires Merge first (not signposted in workspace).
- P0-3 No multi-format input. Competitor accepts DOC/XLS/PPT/images into the same extractor. Ours is PDF-only; Word/Excel/image users must convert first via other tools (not linked from workspace error states).

P1 (usability gaps):

- P1-1 No "Finish"-style summary/confirm before build; run is one click with no review of chosen set beyond the list. A short confirm or count on the button ("Extract 3 pages") would prevent mistakes.
- P1-2 Post-result dead end: no onward "Convert to JPG/Word/PPT" or "Continue to Split/Delete/Organize" actions, unlike competitor's convert-after-extract pitch. Only Download + Share.
- P1-3 Merge-first workaround undiscoverable: error for multi-file and multi-source need could link to Merge PDFs; currently plain error text.
- P1-4 Preview drawer (app grid) starts hidden until a row Preview is pressed; first-time users may miss that thumbnails exist below. Public route preview is visible by default — inconsistent discovery.
- P1-5 Filename is fixed `<stem>-extracted.pdf` with no rename field; extracting twice overwrites ambiguously in Downloads.

P2 (polish):

- P2-1 Zoom steps (25%) and 50–250% range are good but competitor-style fit-to-width/actual-size shortcuts absent.
- P2-2 Thumbnail fallback is text ("P.N") when render fails; no retry control.
- P2-3 Status/error region placement differs between routes (public inline vs app grid-stage); visual hierarchy unverified without screenshots.
- P2-4 Keyboard: list checkboxes and preview are keyboard-reachable, but no documented shortcut for next/previous page or check-all beyond tab order.

## Intern implementation spec

Build/change only the Extract PDF Pages workspace; do not touch other tools. All copy below is original — do not paste Smallpdf text.

Screens/states:

1. Keep existing states: Empty (dropzone + limits), Loading ("Opening PDF…", controls disabled + `aria-busy`), Ready (list + preview + enabled run), Processing ("Processing…", disabled), Result (Downloads with one combined file + Share when eligible), Error (inline `role=alert` with recovery hint).
2. ADD output-mode choice (closes P0-1):
   - Add a radio group above the run button, visible once a PDF is loaded:
     - Legend: "Output files"
     - Option A (default, checked): "One PDF with all chosen pages"
     - Option B: "Separate PDF for each chosen page"
     - Help text: "Separate files are named <name>-page-2.pdf, <name>-page-5.pdf and download together."
   - Behaviour A: current single-file path unchanged (`<stem>-extracted.pdf`).
   - Behaviour B: emit one PDF per checked page via existing `copyPdfPages` per page; filenames `<stem>-page-<sourceNumber>.pdf`; Downloads lists each row with its own Download link + Share button. If >10 files, cap at current `exports` limit (30) and show "First 30 pages saved; choose fewer pages for the rest." Reuse `addResult` size checks per file and total.
   - Validation: same "Select at least one page" error; disable radios while processing.
3. ADD multi-source hint (lightweight close for P0-2 without changing single-file engine):
   - When >1 PDF is dropped/ chosen, replace "Choose one PDF." error with: "Extract works on one PDF at a time. Merge PDFs first, then extract. [Go to Merge PDFs]". Link to `/pdf-tools/merge-pdf/`.
   - Do not implement multi-file extraction in this pass.
4. ADD result follow-ons (closes P1-2):
   - Under Downloads, add a "Next steps" row with three links: "Split these pages", "Delete pages", "Convert pages to images". Point to `/pdf-tools/split-pdf/`, `/pdf-tools/delete-pdf-pages/`, `/pdf-tools/pdf-converter/`. Original wording only.
   - Suggested heading: "What next?" with body "Send the file you just made to another tool. Your download stays on this device."
5. IMPROVE run-button clarity (closes P1-1):
   - Change run label dynamically: default "Extract selected pages"; when N>0 checked, "Extract N page(s)" (e.g., "Extract 3 pages"). Keep `data-run` hook. Announce count change via existing status region, not a new live region.
6. IMPROVE rename (closes P1-5):
   - Add optional text field "File name (optional)" above run, `maxlength=60`, default empty = current `<stem>-extracted` stem. Sanitize to `[a-z0-9-_]+`, fallback to stem on empty. Apply stem to both output modes.

Responsive:

- Mobile (<768px): radio group stacks vertically; page list rows wrap checkbox + label above Preview button (existing `.pdf-actions` wrap already does this — keep); preview canvas max-height 60vh; Downloads rows stack link above Share.
- Desktop: keep public side-by-side list/preview and app grid+drawer layouts; output radios sit in the settings column (public) / studio toolbar row (app) without widening the rail.

Keyboard / accessibility:

- Radio group is a real `<fieldset><legend>` with arrow-key navigation; error region keeps `role=alert`; status keeps `role=status`.
- Maintain focus behaviour: after Select all/Clear keep existing focus moves; after run completes move focus to Downloads heading (`tabindex=-1`); after "separate files" build announce "N files ready." via status.
- All new buttons/inputs meet 44px touch target (`--touch`) and visible focus ring per design tokens.
- Thumbnails keep `alt=""` (decorative); row checkbox `aria-label="Select page N"` stays the source of truth.

Edge cases:

- 1-page PDF: allow extract (output = 1-page copy); hint "This file has one page. Extraction will save a copy of it."
- All pages checked: allowed (copy of whole file); do not block.
- Zero checked: block with existing error; keep prior result cleared.
- Encrypted PDF: existing "Choose an unlocked copy" error; add link to Unlock PDF tool.
- >100 pages or >20 MB: existing limit errors unchanged.
- Separate mode with 30+ pages checked: build first 30, warn remainder (see above); never freeze UI — reuse AbortSignal path.
- Rotation/crop state: extract ignores `rotation`/`margins` (current `editPdf` only uses `source` for extract); do not apply them silently. If rotate/crop tools later share state, document that extract uses original orientation.
- Share: per-file share buttons only when `canShareResult` (size + auth); never pre-upload bytes before user clicks Share (existing dialog flow).

Non-goals: multi-PDF single-job extraction, Office/image inputs, OCR, server processing, changing the 20 MB/100-page/80 MB ceilings.

## Acceptance checklist

- [ ] Load `/pdf-tools/extract-pdf-pages/` with no file: Choose PDF enabled, controls hidden, limits list visible.
- [ ] Drop `.scratch/sample-2page.pdf`: status shows name + "2 pages", two rows with checkboxes, preview shows page 1 at 100%.
- [ ] Check only page 2, click run (or "Extract 1 page"): one result `<sample-2page>-extracted.pdf` downloads and opens as a 1-page PDF.
- [ ] Select output mode "Separate PDF for each chosen page", check both pages, run: two results `<stem>-page-1.pdf`, `<stem>-page-2.pdf`, each opens with correct content.
- [ ] Zero checked + run: inline error "Select at least one page to continue.", no download.
- [ ] Drop two PDFs: error suggests Merge PDFs with link; no crash.
- [ ] Drop a `.txt` renamed `.pdf` or oversize file: specific validation error, controls stay hidden.
- [ ] Zoom out to 50% and in to 250%: buttons disable at ends, % label updates, canvas re-renders.
- [ ] Keyboard only: tab Choose → list checkboxes → Select all → run → Downloads link; focus lands on Downloads heading after build.
- [ ] Share button appears for <=10 MB result when signed in; clicking opens expiring-link dialog, no upload before click.
- [ ] Mobile 360px: radios stack, rows wrap, preview usable, no horizontal scroll.
- [ ] Original file unchanged: re-open source PDF after extract, page count identical.

## Evidence and blockers

- Fixture: `.scratch/sample-2page.pdf` (2 pages). Engine sanity check: extracted page 2 to `.scratch/workflow-audits/extract-pdf-pages/output-sample.pdf` (1,484 bytes) via pdf-lib `copyPages` — PASS.
- Code read: `src/tools/definitions/extract-pdf-pages/definition.ts`, `src/tools/definitions/extract-pdf-pages/workspace.astro`, `src/tools/pdf/PdfWorkspace.astro`, `src/tools/pdf/workspace.ts`, `src/tools/pdf/edit-pdf.ts`, `src/tools/pdf/page-preview.ts`, `src/tools/pdf/limits.ts`. Dev server reachable (HTTP 200 on all three routes).
- Screenshots taken: 0. Paths: none under `.scratch/workflow-audits/extract-pdf-pages/` except `output-sample.pdf`.
- Competitor download observed: NO.
- Blockers:
  1. No desktop browser attached to this session (`browser.not_attached`), so competitor upload, workspace interaction, processing/result capture, Download click, and our own upload screenshots were impossible. Competitor steps 2–5 and download behaviour above are documented-flow summaries, explicitly marked unverified — do not treat as requirements.
  2. Smallpdf interactive tooling (thumbnail UI, Separate-PDF toggle widget, Finish/download gating, login/paywall after free uses) could not be verified. Landing page states free use with possible usage limits; any post-limit gate is unknown.
  3. Our post-upload/result visuals likewise unverified in a live browser; control table is code-verified only. Re-run with an attached browser before implementation to capture the six required screenshots (our landing, our workspace, our processing, our result; competitor landing, competitor workspace, competitor result).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
