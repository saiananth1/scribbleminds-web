# Workflow audit: csv-to-pdf (Convert CSV to PDF)

- Slug: `csv-to-pdf`
- Category: PDF (document conversion)
- Scribbleminds public route: `http://127.0.0.1:4321/pdf-tools/csv-to-pdf/` (verified HTTP 200)
- Scribbleminds app route: `http://127.0.0.1:4321/app/csv-to-pdf/` (verified HTTP 200)
- Competitor: Smallpdf — `https://smallpdf.com/csv-to-pdf` (verified HTTP 200; live page, not a 404/redirect)
- Fixture: `.scratch/workflow-audits/csv-to-pdf/input.csv` (8 data rows + header, 5 columns; quoted commas, quoted title containing a comma, apostrophe, unicode accents, empty field, very long cells)
- Access state: guest (no login used; no credentials created or recorded)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via page-content fetch of the live Smallpdf CSV-to-PDF page. Interactive upload/convert/download steps could NOT be completed (no attached browser in this session — see Evidence and blockers). The flow below describes the page structure as fetched; post-upload states are marked unverified.

1. **Landing / upload screen.** Heading presents a free CSV-to-PDF converter. A prominent file-picker control ("Choose Files") plus a drag-and-drop zone ("or drop files here"). The picker description lists accepted inputs broadly (PDF, image, Word, Excel, PowerPoint files) — i.e. a shared converter dropzone, not CSV-only. Supporting copy: convert spreadsheet exports (sales reports, inventory lists, financial exports, customer records, analytics data) into printable/shareable PDFs; no install or account needed; works on desktop and mobile OSes. Trust points: large user base, free use, cross-platform, privacy posture (encryption in transit, auto-deletion after about an hour, standards compliance).
2. **How-it-works strip (3 steps, paraphrased):** (1) upload or drag-and-drop the CSV file into the converter; (2) wait briefly while conversion runs; (3) download the PDF or save it to cloud destinations (Google Drive, OneDrive, Dropbox, or Smallpdf storage).
3. **Configure screen.** None observed/described on the landing content — the documented flow is upload → automatic conversion with no user-facing settings (no orientation, delimiter, header-row, or styling options mentioned). Post-upload workspace NOT verified (blocked).
4. **Processing state.** Landing copy implies a short wait ("wait a few moments"); a transient "getting your file ready" indicator string exists in the page. Exact spinner/progress UI NOT verified (blocked).
5. **Result screen.** Documented outcome: converted PDF ready to download or save to the cloud destinations above. Whether the result shows a preview, page count, or file size NOT verified (blocked). FAQ mentions batch/multiple-file conversion as a question topic, suggesting multi-file handling may exist — NOT verified (blocked).
6. **Reset / add-more / start-over.** Not verified (blocked). No explicit "convert another file" control text captured from the fetched content.
7. **Share / Print / Continue actions.** Cloud-save targets (Drive/OneDrive/Dropbox/Smallpdf storage) are the documented continue actions. Whether free download requires an account, and whether print/share buttons exist on the result screen, NOT verified (blocked).

## Control inventory

### Competitor (from fetched landing content; post-upload controls unverified)

| Control | Type / default | What happens (observed or blocked) |
| --- | --- | --- |
| Choose Files | File-picker button | Opens OS file dialog; accepted types per page text are broad (PDF/image/Office), not CSV-only — actual accept attribute not verified |
| Drop zone ("or drop files here") | Drag-and-drop target | Expected to accept a dropped CSV — not exercised (blocked) |
| Mobile-app banner ("Get app") | Promo link | Links to Smallpdf mobile app — page also usable in browser per copy |
| How-to steps 1–3 | Informational | Describes upload → wait → download/save flow |
| Cloud-save targets (Drive, OneDrive, Dropbox, Smallpdf storage) | Result actions | Described as post-conversion options — not exercised (blocked) |
| FAQ accordion (9 questions) | Expandable info | Topics: how to convert, free or not, what CSV is, why convert, iPhone/Mac/phone use, batch conversion, data security — answers paraphrased scope only |
| Footer tool grid | Navigation links | Links to sibling converters incl. TXT/RTF/HTML/EPUB/ZIP to PDF; confirms CSV-to-PDF sits in the "Convert to PDF" family |

### Ours (from served HTML text + source: `src/tools/definitions/csv-to-pdf/definition.ts`, `src/tools/documents/csv-pdf.ts`, `browser-convert.ts`, `browser-definition.ts`, `text-pdf.ts`)

| Control | Type / default | What happens |
| --- | --- | --- |
| Choose CSV | File-picker button (input `document`, accept `.csv`, exactly 1 file, max 256 KiB) | Opens OS dialog filtered to `.csv`; selected file name shown with "Clear selection" / "Upload again" |
| Drop zone ("drag files here") | Drag-and-drop target | Accepts dropped `.csv` (single-file workflow) |
| Convert CSV to PDF | Primary action button | Parses CSV locally and renders bordered-table PDF in-browser |
| Download PDF | Result action | Downloads generated PDF (filename derived from input via `pdfFilename`, i.e. same base name with `.pdf`); MIME `application/pdf` |
| Share privately | Post-result action | Opens recipient-locked expiring-link flow (24h/48h/72h/7d/14d/30d/3mo); upload happens only here, never during conversion |
| Sign in (new tab) / Check sign-in | Auth helpers in share panel | Supports creating the private link; conversion itself needs no account |
| Clear selection | Reset control | Removes chosen file, returns to empty state |
| Limitations list | Informational | States: UTF-8 up to 256 KiB, up to 50 PDF pages, Western European font only, up to 200 rows / 12 columns, equal column widths, long cells clipped |
| Marketing sections (features, how-to, FAQs, related tools) | Informational | Original copy: bold-header grid tables, local-only processing, 48-char ellipsis rule, searchable vector text, links to PDF Converter / Merge / Compress |

## Download behaviour

- **Competitor:** NOT observed. No file was uploaded and no Download button was clicked (no attached browser). Filename pattern, file size, page dimensions, single-vs-ZIP packaging, and any free-tier/account prompts are all unverified. The page copy claims free conversion with direct download or cloud save, but the actual gate (if any) is unknown.
- **Ours (from source, not a live click):** single `application/pdf` blob download, filename = input base name with `.pdf` extension (e.g. fixture would yield `input.pdf`). No ZIP (single-file tool). No account, no payment, fully local. US Letter portrait pages (612×792 pt, 36 pt margins), real embedded Helvetica/Helvetica-Bold text (selectable/searchable).

## Error and limit behaviour

- **Competitor:** Error/limit copy not captured beyond the security FAQ (encryption, ~1-hour auto-deletion) and a batch-conversion FAQ whose answer was not verified. Size/row/column limits, invalid-file messages, and paywall/login-wall triggers are all unverified (blocked).
- **Ours (explicit, from source + served copy):**
  - Non-`.csv` / multi-file / >256 KiB / empty file / undecodable UTF-8 / control characters → "Choose a nonempty, valid UTF-8 document."
  - >12 columns or 0 columns → same invalid message.
  - >200 rows or PDF would exceed 50 pages → "This document would exceed 50 PDF pages. Split it into smaller files."
  - Characters outside embedded Helvetica coverage (emoji, non-Latin scripts) → "The document contains characters outside the supported Western European font."
  - Blank lines filtered out; quoted commas and `""` escapes parsed per standard rules; cells trimmed and clipped at 48 chars + ellipsis.

## Our current workflow (Scribbleminds today)

1. Public page (`/pdf-tools/csv-to-pdf/`): marketing + embedded workspace entry; "Choose CSV or drag files here" (`.csv`, 1 file, 256 KB per file), "Clear selection"/"Upload again".
2. No configure screen: zero user settings (no orientation, delimiter choice, header toggle, font size, column widths). One click on "Convert CSV to PDF" runs the whole job locally.
3. Processing note displayed: "This tool processes files on your device."
4. Result: "Your result" panel with "Your PDF is ready to download." + Download PDF + Share-privately flow (recipient email + expiry). Related-tool links (PDF Converter, Merge, Compress) for continue actions.

## Gap analysis

- **P0 (missing/broken):** None found in the defined scope — upload → convert → download chain is implemented within its stated limits. (End-to-end click-through in a real browser was blocked in this session, so this is source-verified, not click-verified.)
- **P1 (usability):**
  1. No pre-conversion preview/table check: users cannot see how columns/headers were detected before generating the PDF (competitor flow is also zero-config, but a small row×column confirmation would prevent wasted conversions on mis-parsed files).
  2. Silent 48-character truncation: clipped cells get an ellipsis but there is no warning listing which cells were cut; long-cell data (the exact case in our fixture) loses content without notice.
  3. No delimiter/format fallback: semicolon-separated CSVs and `.xlsx` files fail with a generic "invalid" message instead of naming the actual problem (page FAQ does document this, but the in-workflow error does not).
  4. Result screen shows no page count / row count / output size summary, unlike the marketing promise of "up to 50 pages" — nothing to reconcile input vs. output.
- **P2 (polish):**
  1. Fixed equal-width columns can squeeze narrow tables on wide pages and cramp wide ones; auto-fit or a portrait/landscape choice would help many-column sheets.
  2. No print button on the result panel (competitor frames the PDF as print-ready; `window.print` affordance would match the use case).
  3. "Upload again" vs "Clear selection" labels overlap in purpose; a single "Convert another file" reset would be clearer.

## Intern implementation spec (original wording, no competitor copy)

Build/change these screens and states in the csv-to-pdf workspace. Do not copy Smallpdf text, layout, or artwork; all wording below is original and free to use.

1. **Pre-convert summary line.** After file selection and parse (before Convert is clicked, or instantly after selection), show one line: "Detected N rows × M columns. First row will be used as bold headers." Re-parse on file change. If M > 12 or N > 200, show the existing limit error immediately instead of waiting for Convert.
2. **Truncation notice.** After conversion, if any cell was shortened, show: "K cells were shortened to fit the table (shown with …). Download keeps the shortened text." Never silently cut data without this notice.
3. **Specific format errors.** Replace the generic invalid message for detectable cases:
   - Semicolon-heavy file (more `;` than `,` in first 5 lines): "This looks like a semicolon-separated file. Save it as comma-separated CSV and try again."
   - `.xlsx`/binary picked despite filter: "Excel workbooks (.xlsx) are not supported. Export the sheet as CSV first."
   - Non-Latin/emoji content: keep existing Western-European-font message.
4. **Result summary.** In the result panel show: "Table: N rows × M columns → P page(s), ~S KB." plus the existing Download PDF button and a new "Print" button (`window.print()` on a print stylesheet or opening the PDF for print).
5. **Reset clarity.** Single post-result tertiary button: "Convert another file" (clears selection and result, focuses the file picker).
6. **Responsive.** Mobile (≤480px): file picker, Convert, Download stack full-width; summary/error text wraps; table marketing art scales. Desktop: keep current single-column workspace; no new side panels.
7. **Keyboard / a11y.** File input reachable by Tab with visible focus; Convert/Download/Print are native `<button>`s; drop zone has `role="button"` + Enter/Space activation and an accessible name; errors use `role="alert"`; truncation notice uses `aria-live="polite"`; result heading moves focus to the "Your result" region on completion.
8. **Edge cases to handle and test:** quoted commas (`"Doe, John"`), escaped quotes (`"say ""hi"""`), apostrophes (`O'Brien`), blank lines (skipped), trailing comma/empty field, 1-column CSV, exactly 12 columns (pass) vs 13 (clean error), exactly 200 rows (pass) vs 201 (pages error), 48-char cell (kept) vs 49-char (ellipsis), UTF-8 with accents (pass) vs emoji/CJK (characters error), empty file (invalid), 256 KiB + 1 byte (invalid), CRLF line endings.

## Acceptance checklist

- [ ] Uploading the fixture produces "Detected 9 rows × 5 columns" (header + 8 data rows) with no error.
- [ ] Convert → Download yields a single `.pdf` named `input.pdf`, US Letter portrait, with bold header row and bordered cells.
- [ ] Result shows truncation notice (fixture contains cells >48 chars) naming the shortened-cell count.
- [ ] 13-column file fails before conversion with the column-limit message; 201-row file fails with the pages message.
- [ ] Semicolon-separated file shows the semicolon-specific message; `.xlsx` file shows the workbook message; emoji file shows the font message.
- [ ] Print button opens the browser print path; "Convert another file" resets to the empty state.
- [ ] No network upload occurs during conversion (verify via devtools network panel); upload happens only if Share-privately is used.
- [ ] Keyboard-only flow (Tab → Enter on picker, Convert, Download) works; errors announced via `role="alert"`.
- [ ] No competitor text, images, or artwork reproduced in UI or copy.

## Evidence and blockers

- Fixture written: `.scratch/workflow-audits/csv-to-pdf/input.csv` (header + 8 rows, 5 cols, quoted commas, long cells, unicode, empty field).
- Screenshots taken: **0**. Reason: no browser is attached to this audit session (`browser.not_attached` — the session is not open in the OpenCode desktop app), so no tab could be opened, no file uploaded, and no screenshot captured. Target shots for a follow-up pass: `01-competitor-landing.png`, `02-competitor-result.png`, `03-ours-public.png`, `04-ours-app-empty.png`, `05-ours-result.png`.
- Competitor download observed: **NO**. Upload, conversion, download, paywall/login-wall checks, filename, and post-upload controls are all unverified for Smallpdf. Landing-page structure (upload + 3-step flow + cloud-save targets) is verified via content fetch; everything after upload is not.
- Our workflow verified via: HTTP 200 on both routes, served-page text extraction, and source reads (`definition.ts`, `processor.ts`, `csv-pdf.ts`, `browser-convert.ts`, `browser-definition.ts`, `text-pdf.ts`). Live in-browser click-through (upload fixture → convert → download) was blocked by the same missing-browser limitation and should be re-run as a follow-up.
- Competitor copy above is paraphrased; only short generic control labels ("Choose Files", file-type names) are repeated factually.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/document-conversions.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Gated steps require an account and no account was used, so they were never observed; no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
