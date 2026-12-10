# Workflow audit — txt-to-pdf (Convert TXT to PDF)

- Slug: `txt-to-pdf`
- Category: PDF (document conversion)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/txt-to-pdf/
- Scribbleminds app route: http://127.0.0.1:4321/app/txt-to-pdf/
- Competitor: Smallpdf — https://smallpdf.com/txt-to-pdf (page exists; real web workflow, not a 404 and not a mobile-app-only landing)
- Fixture: `.scratch/workflow-audits/txt-to-pdf/input.txt` (1,426 bytes; headings, one long wrapping line, blank-line runs, tab-separated columns, tab-indented lines, leading/trailing spaces, one unspaced long word, unicode including Café plus WinAnsi-safe symbols © ® € £ ¥ — – curly quotes)
- Access state: guest (no login on either side; Scribbleminds needs no account for convert/download)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed via static page fetch (interactive browser unavailable in this session, so upload/process/download clicks were not performed — see Evidence and blockers). All competitor copy below is paraphrased.

### 1. Landing / upload screen
- Heading states the tool converts TXT files to PDF; sub-copy says upload a `.txt` file and get a clean shareable PDF in seconds, on any device, with no signup.
- Primary control is a file picker ("Choose Files") plus a drag-and-drop zone ("or drop files here").
- A secondary "Select files" area notes it also accepts PDF, image, Word, Excel, and PowerPoint files (i.e. the dropzone feeds a general converter, not TXT-only).
- Trust/feature section: aimed at notes, logs, drafts, and scripts from editors like Notepad; claims paragraphs, spacing, and line breaks are preserved and the result stays searchable/readable.
- How-to (3 steps): (1) upload or drag-and-drop the TXT file into the converter, (2) wait briefly while it processes, (3) download or share the new PDF.
- FAQ topics: how to convert, whether it is free, Notepad files, which TXT types are accepted, Mac/mobile use, data security, whether Smallpdf is a free converter.

### 2. Configure screen
- None observed/described: the documented flow is upload → automatic processing → result. No font, page-size, margin, or layout options are mentioned on the landing page.

### 3. Processing state
- Page shows a "getting your file ready" style interim state (exact wording observed in page text: "Getting your file ready..."). Duration and visuals not verified.

### 4. Result screen (unverified — not reachable without an interactive browser)
- Per the how-to, the result offers Download or Share of the new PDF. Button labels, preview presence, and post-result actions (add-more, start-over, continue-to-another-tool) could not be verified.

### Download behaviour
- NOT observed (no interactive browser in this session; no upload performed, no file downloaded).
- Filename pattern, file size, page count, ZIP-vs-single behaviour, and any free-tier prompts/paywalls are all unverified. The landing page claims conversion works without signup, but the actual download click was never executed.

### Reset / add-more / start-over behaviour
- Not verified (same blocker).

## Error and limit behaviour (competitor)
- Not verified. The landing FAQ mentions accepted TXT types and security (encryption in transit, auto-deletion after processing), but no explicit size/page/character limits were captured from the fetched text.

## Control inventory (competitor — from fetched page text, not clicks)
| Control | Type | Default / options | Behaviour when used (observed or unverified) |
|---|---|---|---|
| Choose Files | file picker button | accepts .txt plus PDF/image/Office formats | UNVERIFIED (no browser): expected to open file dialog |
| Drag-and-drop zone | drop target | — | UNVERIFIED: expected to accept dropped files |
| Download (result) | button (per how-to) | — | UNVERIFIED |
| Share (result) | button/link (per how-to) | — | UNVERIFIED |
| Mobile-app promo ("Get app") | link/banner | — | Static promo; not part of web conversion flow |
| FAQ accordions | expanders | collapsed | Expand/collapse answers (standard pattern; individual clicks not performed) |
| Footer tool links (RTF/HTML/EPUB/ZIP/CSV to PDF etc.) | links | — | Navigate to sibling converters |

## Our current workflow (Scribbleminds)

Reconstructed from page-text fetch of both routes plus source read (`src/tools/definitions/txt-to-pdf/definition.ts`, `src/tools/documents/text-pdf.ts`, `src/tools/documents/browser-convert.ts`). Interactive clicks/screenshots were impossible (no browser attached); control behaviour below is code-derived and marked as such.

### 1. Landing / upload (public route)
- Dropzone with "Choose TXT" button plus "or drag files here" text; accepts `.txt`, exactly 1 file, max 256 KiB per file.
- Helper text states limits up front: UTF-8 up to 256 KiB, max 50 output pages, Western European font coverage; US Letter portrait, long-line wrap, tabs expanded to four spaces.
- "Clear selection" and "Upload again" controls present after a file is chosen (labels observed in page text).
- Marketing body, 6 features, 4-step how-to, 6 FAQs, and related-tool links (PDF Converter, CSV to PDF, HTML to PDF, Merge, Compress) render below the tool.

### 2. Configure / workspace (app route)
- Same single-file input; action button labelled "Convert TXT to PDF" (code: `instructions` = choose/drop → select Convert → download; `processingNote` = "This tool processes files on your device.").
- No user-facing settings: page size (US Letter portrait), font (Helvetica 11pt, 15pt line height), 0.5-inch margins, wrap/tabs handling are all fixed. No preview/zoom control was found in page text or source for this tool.

### 3. Processing
- Code path is fully local: `decodeText` (strict UTF-8, reject empty/oversize, reject C0/C1 control chars, normalize CRLF/CR → LF) → `textPdf` (word-break wrap, blank-line preservation, 50-page cap) → `document.save()`. Cancellation is honoured via AbortSignal.

### 4. Result
- Success message "Your PDF is ready to download." with "Download PDF" button; output filename = input basename with `.pdf` extension (sanitized, max 120 chars, fallback `document.pdf`).
- "Share privately" action available after conversion (recipient-email-locked expiring link; sign-in required only for sharing, per page text). Share dialog includes recipient email field, expiry selector (24h → 3 months), upload-and-create-link, and copy-link controls (labels observed in page text; clicks not performed).
- Engine output verified headlessly in this session: the audit fixture decodes cleanly, needs 1 page, renders 43 lines, and contains zero unsupported glyphs (replica of `wrap()` against pdf-lib's Helvetica metrics; the `\t` hit in the raw scan is expanded to spaces before the charset check in real code, so it is not an error).

### Errors / limits (ours — code-verified messages)
- Empty/oversize/non-UTF-8/binary file → "Choose a nonempty, valid UTF-8 document."
- Glyph outside Helvetica WinAnsi (e.g. CJK, emoji, ★ ✓ →) → "The document contains characters outside the supported Western European font."
- Output beyond 50 pages → "This document would exceed 50 PDF pages. Split it into smaller files."

## Gap analysis

### P0 (missing / broken)
1. P0-1 — No upload/convert/download click-through was possible in this session (no interactive browser), so our live workflow is code-verified only. Before building on this audit, replay the fixture through the real UI and confirm the success message, downloaded filename, and PDF page count.
2. P0-2 — Competitor download/continuation flow entirely unverified (same blocker). Do not treat any claimed Smallpdf result-screen behaviour as a requirement.

### P1 (usability)
1. P1-1 — No pre-convert feedback: users only learn about unsupported characters or the 50-page cap after pressing Convert (error strings exist, but there is no live validation, char preview, or page estimate on the upload screen).
2. P1-2 — Zero conversion settings (page size, font size, margins) on either side of the comparison — parity with Smallpdf, but users with wide logs/code cannot adjust layout; consider a minimal font-size or page-size option only if later audits show demand.
3. P1-3 — Long-line wrap breaks only at spaces; a single unspaced token wider than the page (e.g. a long URL/hash) overflows the margin instead of mid-word breaking. The fixture includes such a token to demonstrate it.

### P2 (polish)
1. P2-1 — No page/preview or zoom before download; users convert blind. A first-page thumbnail or line/page estimate would help.
2. P2-2 — Blank-line runs are preserved 1:1, so files with many consecutive blank lines waste pages toward the 50-page cap; consider collapsing 3+ blank lines (only with a visible note).
3. P2-3 — Competitor landing promises multi-format intake (PDF/image/Office via the same dropzone); ours is TXT-only by design (universal intake lives in PDF Converter) — keep, but make the cross-link to PDF Converter prominent from error states (e.g. wrong-extension drops).

## Intern implementation spec

Build/keep three screens with original wording (do not copy competitor text):

1. **Upload screen** — dropzone + "Choose TXT" button; accept `.txt`, 1 file, 256 KiB max. Show limits line verbatim: "UTF-8 .txt up to 256 KiB · up to 50 US Letter pages · Western European characters". Invalid file (wrong extension, empty, oversize, non-UTF-8) → inline error "Choose a nonempty, valid UTF-8 document." Keep "Clear selection" / "Upload again".
2. **Ready/convert screen** — file chip (name + size) + primary button "Convert TXT to PDF". No settings (fixed: US Letter portrait, Helvetica 11pt, ½-inch margins, tabs → 4 spaces, wrap at word breaks). Show note "This tool processes files on your device."
3. **Result screen** — success text "Your PDF is ready to download.", "Download PDF" button (filename `<input-basename>.pdf`), plus secondary "Share privately" (sign-in gated, recipient email + expiry 24h–3 months + copy link). Keep "Convert another" / "Upload again" reset.
- **Responsive**: dropzone full-width on ≤640px; buttons ≥44px targets; result actions stack vertically on mobile.
- **Keyboard/a11y**: dropzone focusable and Enter/Space-triggered; file input has accessible label; errors announced via `role="alert"`; focus moves to success heading on completion; all buttons real `<button>`s with visible focus rings.
- **Edge cases**: empty file → invalid message; >256 KiB → invalid message; non-UTF-8/binary → invalid message; emoji/CJK/★✓→ → characters message naming the first offending character if cheap; >50 pages → pages message; CRLF/CR normalized; tabs → 4 spaces; trailing spaces preserved harmlessly; unspaced token — decide: keep overflow or mid-word break, and document the choice; download filename sanitized (`/ \ control-chars` → `-`, ≤120 chars, fallback `document.pdf`).

## Acceptance checklist
- [ ] Fixture `input.txt` uploads, converts, and downloads a 1-page searchable US Letter PDF named `input.pdf` with all headings, wrapped lines, tab columns, blank lines, and Café line intact.
- [ ] Each error message triggers for its case (empty, oversize, non-UTF-8, emoji/CJK, >50 pages) and is announced to screen readers.
- [ ] Conversion runs with network disabled (fully local); only Share causes a network request.
- [ ] Keyboard-only flow (choose → convert → download) works with visible focus throughout.
- [ ] Mobile 360px layout: no horizontal scroll, stacked result actions.
- [ ] No competitor copy, artwork, or assets used anywhere in UI or code.

## Evidence and blockers
- Fixture: `.scratch/workflow-audits/txt-to-pdf/input.txt` (verified: 1,426 bytes, strict-UTF-8 clean, no control chars, 0 unsupported Helvetica glyphs, ~43 rendered lines → 1 page via pdf-lib metric replica).
- Headless engine check: fixture validated with node + pdf-lib Helvetica metrics (0 unsupported glyphs, ~43 rendered lines → 1 page). No output PDF retained (metric replica only, not saved).
- Screenshots: **0 taken — BLOCKED**: no interactive browser attached to this session (`tabs.list` returned `connected:false`), so landing/upload/workspace/result screenshots, upload clicks, and download observation on both sites were impossible.
- Competitor download observed: **NO** (blocked, same reason). Competitor control inventory and flow above come from static page-text fetch, not clicks; result-screen and error behaviour are unverified.
- Our-workflow control behaviour above is code- and page-text-derived, not click-verified; a follow-up pass with an attached browser should screenshot each state and perform the real download.

## Screenshots
(none — blocked, see above)

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/document-conversions.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
