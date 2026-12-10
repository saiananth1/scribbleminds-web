# Workflow audit — Convert HTML to PDF (`html-to-pdf`)

- **Slug:** `html-to-pdf`
- **Category:** PDF (document conversion)
- **Scribbleminds public route:** `/pdf-tools/html-to-pdf/`
- **Scribbleminds app route:** `/app/html-to-pdf/`
- **Competitor:** Smallpdf — HTML to PDF
- **Competitor URL actually used:** https://smallpdf.com/html-to-pdf (page loads normally, HTTP 200; interactive upload/convert/download steps below are reconstructed from the page's own published how-to text, not from a live upload session — see Blockers)
- **Fixture:** `.scratch/workflow-audits/html-to-pdf/input.html` (self-contained: title, h1/h2 headings, paragraph, 3-item list with accented chars, 3x3 table, link; ~0.7 KiB, UTF-8, Western European only)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus tool source (`src/tools/definitions/html-to-pdf/definition.ts`, `src/tools/documents/browser-definition.ts`, `browser-convert.ts`, `text-pdf.ts`, `BrowserWorkflow.astro`). Competitor workspace internals were audited from the live landing page content (fetched 2026-12-10).

## Competitor workflow, step by step (Smallpdf HTML to PDF)

How-to sequence as published on the competitor page itself (paraphrased, short labels only):

1. **Landing / upload screen** — Hero headed "Convert HTML to PDF" with a "Choose Files" button and an "or drop files here" drop zone. A "Select files" note lists accepted inputs as "PDF, image, Word, Excel, and PowerPoint files" with supported formats shown as PDF, DOC, XLS, PPT, PNG, JPG. Pitch line: upload an HTML file and turn it into a clean shareable PDF fast, on any device, no signup required. Note: the fetched widget text does not list `.html` among the supported-format chips even though the page is the HTML-to-PDF page — the page-level how-to explicitly says to upload the `.html` file, so the widget is likely a shared converter component.
2. **Configure screen** — None described. The published how-to goes straight from upload to "Click Convert to start converting" (step 2). No settings panel (page size, orientation, margins, scale) is mentioned anywhere in the fetched content.
3. **Processing state** — Step 3: "Wait a moment while your file processes." The landing markup also contains a transient "Getting your file ready..." indicator while the file is prepared.
4. **Result screen** — Step 4: "Download your new PDF document." Described output qualities (paraphrased): clean professional-looking document, easy to share or archive; layout kept organized so headings, paragraphs, and sections stay readable. Post-result continue actions stated on the generic converter page: download instantly or save to cloud storage (Google Drive, Dropbox, OneDrive, or Smallpdf storage).
5. **Download behaviour** — Download the converted PDF (single file implied; no ZIP mentioned). Exact download filename pattern, file size, and any format/size prompts were **not observed** (blocked: no interactive session; see Evidence and blockers).
6. **Reset / add-more / start-over** — No explicit start-over, add-more, or reset labels observed in the fetched content.
7. **Errors and limits** — Trust/security copy: TLS encryption on transfer, files auto-deleted one hour after processing, GDPR compliant, ISO/IEC 27001 certified. Free-use framing: "no signup required" on the hero; the sibling converter page notes free conversion with a basic account and a Pro tier for unlimited conversions — whether HTML-to-PDF specifically hits a guest quota or paywall after conversion was **not observed** (blocked).

## Control inventory (competitor — from published page content; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Choose Files | button | — | Opens file picker | Page says upload `.html`; widget chips list PDF/DOC/XLS/PPT/PNG/JPG |
| Drop zone ("drop files here") | drag-and-drop target | — | Same as Choose Files | Same formats |
| Convert | primary button | — | Starts HTML-to-PDF conversion (per how-to step 2) | — |
| Download | button | — | Downloads converted PDF | Not observed hands-on |
| Save to cloud storage | continue action(s) | Drive / Dropbox / OneDrive / Smallpdf storage (per sibling converter page) | Sends result to cloud | Not observed hands-on for this tool |
| Mobile-app banner ("Get app") | link/banner | — | Routes to mobile app | Page remains a web workflow; not a mobile-only landing |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; behaviour below is traced through `browser-definition.ts` + `BrowserWorkflow.astro` + `text-pdf.ts` + `definition.ts` copy (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/pdf-tools/html-to-pdf/` and `/app/html-to-pdf/`)** — Drop zone with "Choose HTML" button (`data-choose`, file input `accept=".html,.htm"`, single file) and "or drag files here" hint; formats note ".html, .htm · 1 file · 256 KB per file". "Clear selection" and "Upload again" secondary buttons hidden until a file is chosen. Limits listed under "Local processing & limits": UTF-8 file up to 256 KiB; PDF up to 50 pages; built-in font supports Western European text; extracts page title and body text; styling, scripts, and remote images are not preserved.
2. **Upload validation** — Single-file input (`multiple="false"`). Oversize/empty/non-UTF-8 content fails through `decodeText` with "Choose a nonempty, valid UTF-8 document." Control-character content fails the same way. These surface as inline `role="alert"` errors via the shared browser workflow.
3. **Configure screen** — None. No page-size, orientation, margin, font-size, scale, or image toggles — output is fixed: US Letter portrait, Helvetica 11pt, 36pt margins, word-boundary wrap. This matches the tool definition (deterministic local text extraction).
4. **Processing state** — Primary "Convert HTML to PDF" submit button (`data-run`, disabled until a valid file is selected). On submit the shared converter parses the markup in-memory (title pulled to top of page 1, body copy extracted, 3+ blank-line runs collapsed), then lays out text via `textPdf`. Status/progress announced through the shared workflow status region; controls disable while busy (`aria-busy`).
5. **Result screen** — "Your PDF is ready to download." Downloads section lists one row with a "Download PDF" link (blob URL + `download` attribute; filename from `pdfFilename`: input stem + `.pdf`, sanitized, max 120 chars). When the result is ≤10 MB, a "Share" button opens the private one-recipient share dialog (recipient email + expiry 24h/48h/72h/7d/14d/30d/3mo, "Upload and create link", "Copy link"). No print button, no compress/merge continue actions in the workspace — the marketing section links PDF Converter, Merge PDFs, and Compress PDF as plain links.
6. **Reset / add-more / start-over** — No add-more (one file per run). "Upload again" reopens the picker to replace the file; "Clear selection" empties files/results and returns focus to "Choose HTML". App-shell reset button aborts any job and clears. Any new selection/conversion clears stale results.
7. **Errors and limits** — Inline errors: "Choose a nonempty, valid UTF-8 document." (empty/oversize/bad-encoding/control chars/no readable text); "The document contains characters outside the supported Western European font." (non-Latin scripts, emoji, or any glyph missing from Helvetica); "This document would exceed 50 PDF pages. Split it into smaller files." Hard caps: 1 file, 256 KiB in, 50 pages out, `.html`/`.htm` only.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert, and Download were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Layout-fidelity gap vs competitor promise** — Smallpdf promises a polished document where headings, paragraphs, and sections stay organized; ours deliberately outputs title + plain body text only (no CSS layout, tables flattened to wrapped text lines, images dropped, links as text). For receipts/articles/documentation this is acceptable and documented, but a user expecting a visually faithful page render will see a downgrade. If scope stays extraction-only, the empty-state and pre-convert copy must set that expectation harder (it mostly does today); do not silently widen scope to full page rendering.

### P1 (usability)

1. **No pre-convert preview of what will be extracted** — users discover dropped tables/images/characters only after converting (or via an error). A short read-only "Will convert: title + N text lines" line after file selection would prevent wasted runs.
2. **Character-set failure is all-or-nothing late** — a single emoji or CJK character anywhere in the file fails the whole conversion with the Western-European error. Reporting the first offending line/character would help users fix files instead of guessing.
3. **Result filename is fixed-pattern** — always `<stem>.pdf` with no rename option; converting `report.html` twice collides with browser dedup naming. Consider a rename field or a `-text` suffix so users can tell extraction PDFs apart from print-rendered ones.
4. **Widget/label mismatch risk on competitor parity docs** — none on our side; noted only so implementers do not copy Smallpdf's widget chips (which omit `.html`) as a format list.

### P2 (polish)

1. **No print action on result** — competitor frames the PDF as ready to view/download/print/store; ours offers Download + Share only. A `window.print`-style print link for the result blob is a cheap addition.
2. **No continue actions in workspace** — after conversion, users who want to bundle several pages must go to Merge manually and re-upload. Deep-link handoff carrying the blob is a larger feature; for now keep the marketing links, but add them to the result panel too, not just the landing copy.
3. **Table readability in plain-text output** — tables become sequential wrapped lines with no column separators; adding a simple ` | ` cell separator or tab stop in extraction would improve the most common structured-content case without changing scope.

## Intern implementation spec (original wording, buildable without re-reading Smallpdf)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts. Do not add full page rendering (CSS/images/canvas) — this tool stays a safe text extractor.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose HTML" + drag hint + ".html, .htm · 1 file · 256 KB per file" + limits list. **Do now:** add one plain sentence under the drop zone: "Produces title plus readable text only. Page design, pictures, and buttons are left out." (original wording; do not copy competitor copy).
2. **File-selected state (before Convert)** — keep "Clear selection" / "Upload again" / "Convert HTML to PDF" exactly as today. **Do now:** add a read-only summary line in the status region after successful parse-precheck: "Ready: {title or filename} · {N} text lines · about {M} of 50 pages." Compute cheaply from the extracted text (lines ÷ ~46 lines/page); never execute scripts or fetch remote assets to compute it.
3. **Processing** — "Convert HTML to PDF" → busy status, controls disabled + `aria-busy`, then "Your PDF is ready to download." **Do now:** no change.
4. **Result** — keep "Download PDF" + conditional Share. **Do now:**
   - Add a "Print" secondary button beside Download that opens the result blob in a print view (`<embed>` + `print()`), labelled "Print".
   - Add a "Start over" secondary button beside the Downloads heading using the same handler path as "Clear selection" (focus returns to "Choose HTML").
   - Add a companion line under Downloads: "Next steps: combine files · shrink a PDF · convert text or tables" linking to `/app/merge-pdf/`, `/app/compress-pdf/`, `/app/txt-to-pdf/` + `/app/csv-to-pdf/`.
5. **Error states** — keep all three messages verbatim. **Do now:** extend the characters error to include the first offending excerpt: append " First unsupported character: "{char}" near line {n}." where `{char}` is the literal character and `{n}` is the 1-based source line. Fall back to the bare message when position is unknown.

### Copy (original wording — do not copy competitor text)

- Pre-convert explainer: "Produces title plus readable text only. Page design, pictures, and buttons are left out."
- Ready line: "Ready: {title} · {N} text lines · about {M} of 50 pages."
- Print button: "Print".
- Start-over button: "Start over".
- Companion line: "Next steps: combine files · shrink a PDF · convert text or tables".
- Extended charset error: "The document contains characters outside the supported Western European font. First unsupported character: "{char}" near line {n}."

### Responsive

- ≤640 px: drop zone stacks button above hint; action row (Convert / Clear) wraps with ≥44 px touch targets; Downloads rows wrap filename above Download/Print/Share buttons; no horizontal overflow at 360 px.
- Share dialog unchanged (already full-width on mobile).

### Keyboard / accessibility

- "Choose HTML" remains a real button opening the native picker (already true); drop zone stays keyboard-equivalent (focus + Enter opens picker).
- Ready-line summary uses `role="status"`; errors keep `role="alert"`.
- New Print/Start-over buttons are native `<button>`s with visible focus rings; Print must not steal focus into the embed.
- Extended error message keeps the `role="alert"` container; the offending character is rendered as text (escape HTML), never injected as markup.

### Edge cases

- Empty body / markup without readable text: keep "Choose a nonempty, valid UTF-8 document." (already true via `!text.trim()`).
- File >256 KiB: same invalid message before any parsing (already true).
- Non-Latin/emoji input: new extended error with first offending char + line; no partial PDF produced.
- >50 pages of extracted text: keep pages error; the ready-line estimate must cap its display ("over 50 pages — shorten the file") instead of allowing a doomed Convert click, but Convert still validates server-side.
- `<title>` missing: ready line falls back to filename; PDF starts directly with body copy (already true).
- Re-convert after result: clears stale Downloads first (already true via shared workflow).
- Share still gated on sign-in as today; Print/Download/Start-over work for guests.

## Acceptance checklist

- [ ] Upload `.scratch/workflow-audits/html-to-pdf/input.html`, see the ready line with title and line count, Convert, and Download produces a 1-page searchable PDF named `input.pdf`.
- [ ] Empty `.html` file shows "Choose a nonempty, valid UTF-8 document."
- [ ] File with one emoji shows the extended charset error naming the character and its line; no PDF is produced.
- [ ] File that would exceed 50 pages shows the pages error; ready line warns "over 50 pages" before Convert.
- [ ] Print button opens a printable view of the result without losing the Downloads list.
- [ ] Start over clears to the empty state with focus on "Choose HTML".
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only full run (choose → convert → download → print) completes with accurate status/error announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, configure, processing, result) could not be captured for either site. The screenshot folder `.scratch/workflow-audits/html-to-pdf/` holds only the input fixture.
- **Competitor download observed: no.** Convert/Download/filename/cloud-save steps for Smallpdf are reconstructed from its published how-to copy, not from a live upload. Guest quotas, paywalls, exact download filename, and result-screen controls are unverified — treat them as blocked, not as requirements. Competitor page was NOT a 404/redirect/mobile-only landing: https://smallpdf.com/html-to-pdf serves a real web workflow (Choose Files + drop zone + Convert + Download).
- **Our download observed: no (hands-on).** Convert → `<stem>.pdf` output is verified in source (`pdfFilename`, `textPdf`, "Download PDF" link, 256 KiB / 50-page caps) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Fixture:** `.scratch/workflow-audits/html-to-pdf/input.html` (self-contained, ~0.7 KiB, title + headings + list + table + link, Western European only) — created for this audit.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, Convert, Download capture with filename + size, error probes with empty/emoji/oversize files) from a browser-attached session, save captures to `.scratch/workflow-audits/html-to-pdf/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/document-conversions.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
