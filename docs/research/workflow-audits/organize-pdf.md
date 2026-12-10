# Workflow audit — Reorder PDF Pages (`organize-pdf`)

- **Slug:** `organize-pdf`
- **Category:** PDF (viewing and page tools)
- **Scribbleminds public route:** `/pdf-tools/organize-pdf/`
- **Scribbleminds app route:** `/app/organize-pdf/`
- **Competitor:** Smallpdf — Organize PDF
- **Competitor URL actually used:** https://smallpdf.com/organize-pdf (page loads normally, HTTP 200; interactive workspace steps below are reconstructed from the page's own published how-to text, not from a live upload session — see Blockers)
- **Fixture:** `.scratch/sample-2page.pdf` (2 pages, verified with pypdf: Page 1 / Page 2 text present, Letter size) — satisfies the >=2-page requirement, so no generated input was needed
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus the workspace source (`src/tools/pdf/workspace.ts`, `PdfWorkspace.astro`, `page-preview.ts`, `edit-pdf.ts`, `tool-definitions.ts`, `limits.ts`). Competitor workspace internals were audited from the live landing page content (fetched 2026-12-10).

## Competitor workflow, step by step (Smallpdf Organize PDF)

How-to sequence as published on the competitor page itself (paraphrased, short labels only):

1. **Landing / upload screen** — Hero headed "Organize PDF" with a "Choose Files" button and an "or drop files here" drop zone. A "Select files" note lists accepted inputs: PDF, image, Word, Excel, and PowerPoint files (supported formats listed as PDF, DOC, XLS, PPT, PNG, JPG). Pitch line: rearrange, replace, add, delete, rotate, and reorder pages via drag and drop, no signup or downloads required.
2. **Configure / workspace screen** — After import, pages appear as thumbnails in a studio. Per the page's own instructions: drag pages to reorder; per-page icons duplicate, rotate, and delete pages; a "+" control adds new documents or blank pages. So the workspace is a multi-operation organizer (reorder + add + delete + duplicate + rotate in one screen), and it accepts non-PDF inputs by converting them.
3. **Processing state** — A "Getting your file ready..." indicator is present on the landing page markup (transient status while the file is prepared).
4. **Result screen** — Click "Finish", then optionally compress or edit the result. Download or share the newly organized PDF. (Post-Finish continue actions: compress, edit, download, share.)
5. **Download behaviour** — Download or share the organized PDF. Exact download filename pattern, file size, and format prompts were **not observed** (blocked: no interactive session; see Evidence and blockers). No evidence on the landing page of ZIP vs single file — single-file output is implied ("download your perfectly organized PDF").
6. **Reset / add-more / start-over** — The "+" control adds documents or blank pages mid-session (add-more confirmed via published instructions). No explicit "start over" label observed on the fetched content.
7. **Errors and limits** — Trust/security copy states files are TLS-encrypted, auto-deleted after one hour, GDPR-compliant, ISO/IEC 27001 certified. No explicit free-tier page/file-size caps are stated on the fetched landing content; guest quotas or paywall triggers after "Finish" were **not observed** (blocked).

## Control inventory (competitor — from published page content; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Choose Files | button | — | Opens file picker (PDF, image, Word, Excel, PPT) | Accepts PDF, DOC, XLS, PPT, PNG, JPG per page |
| Drop zone ("drop files here") | drag-and-drop target | — | Same as Choose Files | Same formats |
| Page thumbnail grid | reorderable list | Original page order | Drag to reorder | — |
| Per-page duplicate icon | button | — | Duplicates that page | — |
| Per-page rotate icon | button | — | Rotates that page | — |
| Per-page delete icon | button | — | Removes that page | — |
| "+" (add) | button | New documents or blank pages | Appends pages/files mid-session | — |
| Finish | primary button | — | Finalizes order, moves to result/continue step | — |
| Compress / Edit (post-Finish) | continue actions | — | Sends result into Compress or Edit tool | — |
| Download | button | — | Downloads organized PDF | Not observed hands-on |
| Share | button | — | Shares organized PDF | Not observed hands-on |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through `workspace.ts` + `PdfWorkspace.astro` + `page-preview.ts` + `edit-pdf.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/organize-pdf/`)** — Drop zone with "Choose PDF" button and "or drop a PDF here" hint; formats note "Choose or drop a PDF here." File input accepts `.pdf,application/pdf`, single-file only. "Clear selection" button hidden until a file is chosen. Limits listed under "Local processing & limits": one PDF up to 20 MB and 100 pages; unlocked PDF required; document-level features (bookmarks, forms, signatures) may not carry over; output up to 80 MB.
2. **Upload validation** — Selecting more than one file shows "Choose one PDF." Empty files or files over 20 MB show "<name> must be a nonempty PDF no larger than 20 MB." Status announces "Opening PDF…" then "<name> · N pages". Password-protected PDFs fail through `openLocalPdf` with the generic processing error ("The file could not be processed. Try a smaller file or save a fresh copy.").
3. **Configure / workspace screen** — `pdf-grid-studio` layout: toolbar with "Upload again" + primary "Save page order"; ordered page list (`aria-label="Pages"`); each row shows a rendered thumbnail (PDF.js, ~0.45 scale), caption "Page N" (plus "Position M ·" prefix once moved, plus rotation badge if any), and action buttons: "Preview", "Move up", "Move down". Rows are HTML5-draggable with drop-target highlight (`data-drag-target`). Moving announces "<label> moved to position N." via `role="status"`; after a button-step move, focus follows the moved row's Move button (preferred direction, falling back to the other). No rotate/duplicate/delete/add-page controls in this mode — reorder only; moving a row preserves `checked=false`, `rotation=0` entries purely as an order array.
4. **Preview / inspection** — "Preview" jumps the preview drawer to that row's page and unhides it. Toolbar: "Previous page" / "Next page" (disabled at ends), numeric "Page" input with "of N" count (Enter commits, out-of-range input reverts), "Zoom out" / "Zoom in" in 25% steps from 50% to 250% with `aria-live` percentage readout, "Close preview" hides the drawer. Current row is marked `data-current` + `aria-current` on its Preview button. Render status announces "Rendering page N…" / "Page N ready."
5. **Processing state** — "Save page order" sets "Processing…" status, disables controls (`aria-busy`), rebuilds the PDF via `copyPdfPages` in the new order (all pages kept; no selection filtering in organize mode). Abort via pagehide only.
6. **Result screen** — "Your PDF is ready to download." Downloads section lists one row: "<stem>-reordered.pdf · <size>" with a "Download PDF" link (blob URL + `download` attribute) and, when eligible (≤10 MB), a "Share" button opening the private one-to-one share dialog. No built-in compress/edit continue actions — the marketing copy points to Delete/Rotate/Extract/Merge as separate tools.
7. **Reset / add-more / start-over** — No add-more in this mode (single file; "Upload again" reopens the picker to replace the file). "Clear selection" empties files/pages/results, announces "Selection cleared.", focuses "Choose PDF". App-shell reset button aborts any job and clears. Any reorder after a result clears the Downloads section (`afterChange` → `clearResults`).
8. **Errors and limits** — Inline `role="alert"` errors for multi-file, oversize/empty/non-PDF inputs; generic processing failure message otherwise. Hard caps: 1 file, 20 MB in, 100 pages, 80 MB out, unlocked PDFs only. One-page PDFs are accepted (move buttons both disabled; saving returns an identical-order copy).

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, drag reorder, preview render, "Save page order", and Download were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Single-PDF-only input vs competitor multi-source add** — Smallpdf accepts images/Office files and lets users append documents or blank pages mid-session ("+"). Ours rejects a second file with "Choose one PDF." Users combining scans or inserting a cover page must leave for Merge/Images-to-PDF. If scope stays reorder-only, this is by design — but it is the largest functional gap vs the competitor.
3. **No in-workspace delete/duplicate/rotate** — competitor handles the full organize job (remove, duplicate, turn a page) in one screen; our users must save, then open Delete/Rotate tools for the same job. At minimum the empty/error states should link those companions (currently only the marketing section does).

### P1 (usability)

1. **No touch-friendly drag affordance** — rows rely on HTML5 drag-and-drop (no touch/keyboard reorder beyond Move buttons) and have no visible grip handle; on mobile the Move up/down buttons are the only path, which is tedious for long documents. Consider a drag handle with `aria-roledescription="sortable"` plus long-press/touch fallback.
2. **No "Reset order" action** — once pages are shuffled there is no one-click return to original sequence short of re-uploading. Original source numbers are retained per row (`Page N` source labels), so a "Reset to original order" sort is cheap to add.
3. **Current-page tracking is one-way** — Preview buttons jump the canvas to a row, but scrolling/stepping the preview does not reveal or scroll the corresponding row into view in a 100-row list. Sync highlight + `scrollIntoView` on preview navigation.
4. **Result filename is fixed-pattern** — always `<stem>-reordered.pdf` with no rename option; users organizing repeated revisions get colliding downloads (`file-reordered.pdf` overwritten silently by the browser's dedup naming).
5. **No page-count guard messaging before render** — a 100-page PDF renders up to 100 thumbnails eagerly; no progress indication ("Loading page M of N") during thumbnail generation, only per-preview "Rendering…" text.

### P2 (polish)

1. **No multi-select move** — moving a 5-page block takes five individual moves; competitor thumbnails imply multi-select drag. Consider checkbox multi-select + "move block" later (note: organize mode currently hides checkboxes entirely).
2. **No zoom persistence complaint** — zoom resets to 100% on every file/preview-source change by design; acceptable, no change needed unless users ask.
3. **Post-save continue actions absent** — competitor offers Compress/Edit after Finish; ours could offer "Open in Delete/Rotate/Merge" deep links carrying the result forward (currently impossible without re-upload since results are blob URLs — would need a handoff mechanism).

## Intern implementation spec (original wording, buildable without re-reading Smallpdf)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose PDF" + "or drop a PDF here" + formats note. **Do now:** no change.
2. **Loading state** — status "Opening PDF…" (keep). **Do now:** no change.
3. **Workspace (file loaded)** — ordered list, one row per page: thumbnail, "Page {original}" caption, "Position {current} ·" prefix when out of original order, buttons Preview / Move up / Move down, draggable row. **Do now:**
   - Add a visible drag grip (e.g. "⠿⋮⋮" icon, `aria-hidden`) at each row start with `cursor: grab`, keeping the whole row draggable as today.
   - Add a "Reset order" secondary button in the studio toolbar (next to "Upload again"), disabled when the order already matches the original. Clicking sorts rows back to source order, announces "Page order reset to the original sequence.", keeps preview on the same underlying page.
   - Keep focus-follows-move behaviour exactly as today; extend it to Reset (focus stays on "Reset order").
   - When preview steps (Previous/Next/page-number/Preview-button), add `row.scrollIntoView({ block: 'nearest' })` for the matching row so the list tracks the canvas.
4. **Preview drawer** — keep Previous/Next/number/zoom/Close exactly as today (50–250%, 25% steps). **Do now:** no functional change; ensure the drawer opens automatically on file load for ≤10-page PDFs (faster first impression) — file-load auto-open only, never on reorder.
5. **Processing** — "Save page order" → "Processing…", controls disabled + `aria-busy`, then "Your PDF is ready to download." **Do now:** no change.
6. **Result** — keep "Download PDF" + conditional Share. **Do now:** append a "Start over" secondary button beside the Downloads heading that clears results + pages and returns focus to "Choose PDF" (same handler path as "Clear selection"). Also add companion links under Downloads: "Need changes? Delete pages · Rotate pages · Extract pages" (plain links to the three app routes).
7. **Error states** — keep all current messages verbatim. **Do now:** add one new message for encrypted files: detect the PDF.js `PasswordException` in `chooseFiles` and show "This PDF is password-protected. Unlock it first, then try again." (replacing the generic message for that case only).

### Copy (original wording — do not copy competitor text)

- Reset button label: "Reset order", aria-label "Reset pages to original order".
- Start-over button label: "Start over".
- Companion line: "Need changes? Delete pages · Rotate pages · Extract pages".
- Protected-file error: "This PDF is password-protected. Unlock it first, then try again."
- Grip has no text label (aria-hidden, row keeps its accessible name).

### Responsive

- ≤640 px: rows stack caption above actions; Move up/down remain ≥44 px touch targets; preview drawer becomes full-width below the list (it already renders under the list in grid layout — keep DOM order, just verify no horizontal overflow at 360 px).
- Thumbnails cap at 220 px side (already); keep eager render but lazy-render offscreen thumbs with `IntersectionObserver` when pages exceed 20.

### Keyboard / accessibility

- Rows keep `draggable` for pointer users; Move up/down buttons remain the keyboard path (Tab + Enter/Space), preserving today's focus-follows-move and `role="status"` announcements ("{label} moved to position {n}.", "Page order reset to the original sequence.").
- Reset button disabled state must use `disabled` + visible dimming, with `aria-disabled` parity.
- Preview tracking highlight uses existing `data-current`/`aria-current`; `scrollIntoView` must use `block: "nearest"` to avoid page jumps and must not move focus.
- Status and error live regions unchanged (`role="status"`, `role="alert"`).

### Edge cases

- 1-page PDF: Reset disabled, both Move buttons disabled (already true); saving yields identical copy — allowed, no new warning.
- Reorder → Save → reorder again: saving works repeatedly; each reorder clears stale Downloads (already true).
- Re-upload mid-session: replaces file, clears results, resets zoom to 100% (already true).
- Protected PDF: new targeted error (see above); no partial page list left behind (`clearDocument` path).
- 100-page PDF: toolbar + list remain usable; offscreen thumbs lazy-render (new); preview navigation still instant.

## Acceptance checklist

- [ ] Upload `.scratch/sample-2page.pdf`, swap pages via Move down, Preview shows swapped content, "Save page order" downloads a 2-page PDF in the new order.
- [ ] Drag-and-drop reorder via the grip works with mouse; status announces the new position.
- [ ] "Reset order" restores original sequence, is disabled when already original, announces via status.
- [ ] Preview Previous/Next/number scrolls the matching row into view (`block: "nearest"`), no focus theft.
- [ ] Password-protected PDF shows the new unlock-targeted error, no page list rendered.
- [ ] "Start over" clears to the empty state with focus on "Choose PDF".
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only full run (upload → reorder → save → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, workspace, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/organize-pdf/` was created and is empty.
- **Competitor download observed: no.** Workspace/Download steps for Smallpdf are reconstructed from its published how-to copy, not from a live upload. Guest quotas, paywalls, exact download filename, and post-Finish behaviour are unverified — treat them as blocked, not as requirements.
- **Our download observed: no (hands-on).** "Save page order" → `<stem>-reordered.pdf` output is verified in source (`edit-pdf.ts` suffix `reordered`, `showResults` "Download PDF" link) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Fixture:** `.scratch/sample-2page.pdf` (2 pages, Letter, text-extractable) — meets the ≥2-page rule; no generated input needed.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, drag/button reorder, Preview/zoom, Save/Finish, Download capture with filename + size) from a browser-attached session, save captures to `.scratch/workflow-audits/organize-pdf/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
