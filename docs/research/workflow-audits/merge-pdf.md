# Workflow audit — merge-pdf (Merge PDFs, PDF)

- Slug: `merge-pdf`
- Category: PDF (viewing / page organization group)
- Scribbleminds public route: `/pdf-tools/merge-pdf/`
- Scribbleminds app route: `/app/merge-pdf/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/merge-pdf` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader)
- Fixture used: `.scratch/sample-2page.pdf` (verified 2 pages via pdf-lib; 2,288 bytes; meets the ≥2-page requirement, so no generated input was needed)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.list` returned `connected: false`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from the fetched static page content (landing copy, listed formats, published how-to); interactive workspace/download behaviour is marked unverified. Our-app steps come from the dev server HTML (both routes returned HTTP 200), source code (`src/tools/pdf/workspace.ts`, `src/tools/pdf/PdfWorkspace.astro`, `src/tools/pdf/edit-pdf.ts`, `src/tools/definitions/merge-pdf/`), and the Playwright spec (`tests/pdf-tools.spec.ts`).

## Competitor workflow, step by step (Smallpdf Merge PDF)

Observed from the fetched page. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "Merge PDF". Primary button "Choose Files" plus "or drop files here". Secondary prompt "Select files" with text "Add PDF, image, Word, Excel, and PowerPoint files". Supported formats listed: PDF, DOC, XLS, PPT, PNG, JPG. (So the competitor funnels mixed office/image inputs into the same merge flow, not PDFs only.)
2. **Configure / workspace screen (described on page, not interactively verified).** Page copy says uploads get thumbnail previews and the user can rearrange pages into the desired order, delete unneeded content, rotate pages, and add more files before merging. Published how-to sequence, paraphrased: (a) drop a file into the combiner; (b) add extra files (PDFs, images, or other supported types); (c) rearrange and rotate pages as needed; (d) press "Finish" to combine into one PDF; (e) download, save to Drive, or share the result.
3. **Processing state.** Not observed. Page describes processing as cloud-based ("saving your device's resources"); no spinner/progress labels captured.
4. **Result screen.** Not observed interactively. Page advertises three result actions: Download, save to Google Drive, and share the merged file. "Continue in other PDF tools" is mentioned as a follow-up path ("Need to make changes to your combined PDF? Continue in any of our 40+ secure PDF tools").
5. **Download behaviour.** NOT observed (blocked — see below). Advertised options are direct download, Google Drive save, and share. Actual filename, format, size, ZIP-vs-single behaviour, and any free-tier gating prompts are unverified.
6. **Reset / add-more / start-over.** Not observed interactively. Page copy confirms files can be added after the first upload and unwanted content removed pre-merge; exact controls unverified.
7. **Errors and limits.** Not observed interactively. Only stated policy captured: files encrypted in transit (TLS) and auto-deleted from servers after one hour. No explicit per-file size, page-count, or free-tier quota numbers were captured from the fetched copy.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means the control is named in page copy but was not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Choose Files" | Button (landing) | — | Opens file picker (unverified — not clicked). |
| Drop zone ("or drop files here") | Drop target | — | Accepts dropped files (unverified). |
| "Select files" + format list (PDF, DOC, XLS, PPT, PNG, JPG) | Hint/list | — | Communicates accepted inputs (observed in copy). |
| Page-order arrangement | Workspace control (per copy: reorder thumbnails) | — | Re-sequence pages/files (unverified). |
| Page rotate | Workspace control (per how-to) | — | Rotate pages pre-merge (unverified). |
| Delete content pre-merge | Workspace control (per copy) | — | Remove pages/files pre-merge (unverified). |
| Add more files | Workspace control (per how-to) | PDFs, images, other types | Append inputs (unverified). |
| "Finish" | Primary action (per how-to) | — | Runs the merge (unverified; label from how-to text). |
| Download | Result action | — | Saves merged file (unverified). |
| Save to Google Drive | Result action | — | Cloud save (unverified). |
| Share | Result action | — | Share merged file (unverified). |
| Continue in other tools | Cross-link | 40+ tools mentioned | Post-merge editing path (unverified). |
| FAQ accordions (format support, JPG+PDF mixing, size reduction, offline, Mac, Drive, non-PDF inputs) | Disclosure list | — | Help content (observed as headings; answers not expanded). |
| Tool rating (4.8/5) | Display | — | Social proof (observed). |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage.

1. **Landing (`/pdf-tools/merge-pdf/`).** Hero drop zone with "Choose PDFs" and (hidden until files exist) "Clear selection". Hints: "or drop PDFs here" and "Choose or drop PDFs here to add files." Below: original marketing copy, a 4-step how-to (add 2–12 unlocked PDFs; order with drag or Move up/down; "Merge PDFs"; "Download PDF" as `merged.pdf` or Share privately ≤ 10 MB), feature cards, and 6 FAQs. `<noscript>` note: "Enable JavaScript to use this tool."
2. **Upload.** Clicking "Choose PDFs" opens a multi-file picker (`accept=".pdf,application/pdf"`); drag-and-drop onto the zone works the same way (`chooseFiles`). Each added batch is validated immediately: non-PDF/empty/oversize single file → "`<name>` must be a nonempty PDF no larger than 20 MB."; >12 files or >50 MB combined → "Choose up to 12 PDFs and keep their combined size within 50 MB." Status line announces "Choose at least two PDFs to merge." (0–1 files) or "`N` files selected."
3. **Configure / order.** Fieldset legend "File order" with an ordered list; each row shows "`<position>`. `<name>` · `<size>`", "Move up" / "Move down" buttons (disabled at the ends), a "Remove" button, and full-row drag-and-drop reorder. Reorder announces "`<name>` moved to position `N`." Removal announces "`<name>` removed. …" and focuses the neighbouring Remove button (or Choose when the list empties). In `/app/` mode each row also gets a first-page thumbnail (PDF.js render, cached per File object) and an "+ Add PDFs" card; the toolbar offers "Add more files". The primary button "Merge PDFs" stays disabled until ≥ 2 files are queued.
4. **Processing.** Clicking "Merge PDFs" sets busy state (controls disabled, `aria-busy`, status "Processing…"). Engine: pdf-lib `mergePdfs` — each file is loaded, total page count checked against the 100-page cap, pages copied into one document. Encrypted input → "This PDF is encrypted. Choose an unlocked copy and try again." Unreadable input → "This PDF could not be read. Try saving a fresh copy in your PDF reader."
5. **Result.** Status "Your PDF is ready to download." plus a Downloads section: a "Download PDF" link (`aria-label` "Download PDF merged.pdf") and a "`merged.pdf` · `<size>`" caption. Filename is always `merged.pdf`. If the result is ≤ 10 MB, a "Share privately `merged.pdf`" button opens the share dialog (guest state shows a "Sign in in a new tab" link; creating the link requires sign-in). No save-to-cloud and no continue-in-another-tool actions exist on the result.
6. **Reset / start-over.** "Clear selection" empties files, results, and errors, announcing "Selection cleared." In `/app/` mode the header "Reset tool" button does the same plus resets paper/margins. There is no one-click "merge again with same files" — after merging, results persist until the file list changes (any change clears results via `afterChange`).
7. **Errors and limits (exact strings).** "Choose at least two PDFs to merge." / "Choose up to 12 PDFs and keep their combined size within 50 MB." / "`<name>` must be a nonempty PDF no larger than 20 MB." / encrypted and unreadable messages above. Stated limits: 2–12 PDFs, 20 MB per file, 50 MB and 100 pages combined, 80 MB max output; unlocked PDFs only; bookmarks/forms/signatures may not carry over. All processing is local (Playwright spec asserts zero file-traffic requests during merge; only the share-session check hits the network, and only when Share is clicked).
8. **Order correctness (test-verified).** `tests/pdf-tools.spec.ts` ("a guest merges PDFs in the chosen order") uploads `first.pdf` (Alpha, Beta) + `second.pdf` (Gamma), clicks "Move second.pdf up", merges, and asserts the download is named `merged.pdf` with pages [Gamma, Alpha, Beta]. A smoke check in this audit (pdf-lib: 2-page fixture merged with itself) produced 4 pages / ~3.8 KB, consistent with `copyPages` assembly.

## Gap analysis

P0 (missing or broken vs the competitor flow):
- P0-1 Mixed input types not accepted. Smallpdf funnels PDF + DOC/XLS/PPT + PNG/JPG into merge; we accept `.pdf` only and reject everything else with an error. If scope stays PDF-only, the landing page should say so up front; if scope expands, this is the largest functional gap.
- P0-2 No per-page operations inside merge. Smallpdf offers page-level preview/rearrange/rotate/delete before finishing; we sequence whole files only (per-row thumbnails are first-page-only, no page picker, no rotate). Users who need page surgery must merge first, then open Reorder/Rotate/Delete tools — worth stating in-page (partially done in FAQ) or closing with a continue path.

P1 (usability):
- P1-1 No combined page-count feedback before merging. Byte limits are enforced at pick time, but the 100-page cap only surfaces as an error during "Merge PDFs". Show per-file page counts in rows (the app-mode thumbnail pass already opens each file — page count is available) and a running "N files · M of 100 pages" total.
- P1-2 Result is a dead end for follow-up work. Competitor offers continue-in-other-tools; our result has Download + Share only. Add "Open in Reorder / Split / Compress" links carrying the merged blob (or clear guidance) so the P0-2 workaround is one click.
- P1-3 Filename is fixed (`merged.pdf`). Repeated merges overwrite each other in Downloads; allow keeping the fixed default but consider a rename affordance (low risk, high convenience).

P2 (polish):
- P2-1 No duplicate-file detection (same file added twice merges twice silently — arguably correct, but aPED confirm would help).
- P2-2 Public-route rows have no thumbnails (by design — thumbnails are app-mode only), so ordering long same-named files (e.g. `scan.pdf`, `scan (1).pdf`) relies on position numbers alone; showing page counts (P1-1) would mitigate this on both routes.
- P2-3 No save-to-cloud or copy-link-for-anyone path; Share is recipient-verified-only by design — keep, but make sure result copy states that plainly (it does: "recipient-only").

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Pre-merge totals (P1-1).**
   - Where: `src/tools/pdf/workspace.ts` merge branch (`draw()` / `chooseFiles`), both routes.
   - What: after each successful add, open each new file with the existing `openLocalPdf` thumbnail path, read `pageCount`, cache it in the existing `mergeThumbs` map (extend the cached record or a parallel `Map<File, number>`), and render a status line "N files · M of 100 pages · S of 50 MB". Reuse `fileSize()` for S.
   - States: while page counts load, show "Counting pages…"; if a file fails to open here, leave its count as "?" and let merge-time validation produce the authoritative error (do not duplicate error strings).
   - Edge cases: files removed before counting resolves (guard with the existing `thumbGeneration` pattern); encrypted files (count unknown until merge — show "?" and keep current merge-time error).
   - A11y: announce totals through the existing `data-status` live region only (no new live regions).

2. **Result continue links (P1-2).**
   - Where: `showResults` in `workspace.ts`, merge mode only.
   - What: under the Download row, render "Next steps:" followed by links "Reorder pages", "Split PDF", "Compress PDF" pointing at `/app/organize-pdf/`, `/app/split-pdf/`, `/app/compress-pdf/` (app route) or `/pdf-tools/...` (public route, matching current page base). Original wording: "Need page-level changes? Reorder, split, or compress the merged file next."
   - Edge cases: links are plain navigation (no blob handoff — state that in code comments so nobody tries to pass Blobs through URLs); keep Share button behaviour unchanged.

3. **Mixed-input messaging (P0-1, docs-only if scope stays PDF-only).**
   - Where: `src/tools/definitions/merge-pdf/definition.ts` limitations + hero formats line in `PdfWorkspace.astro`.
   - What: add limitation "PDF files only — Word, Excel, PowerPoint, and image files are not accepted here. Convert them to PDF first (see Images to PDF).", and link Images to PDF from the error string? No — error strings stay stable for tests; only the static limitations list and FAQ gain the pointer.
   - If scope later expands to images/Office, that is a new feature (new parsers, new tests), not part of this spec.

4. **Per-page operations (P0-2Evaluate, not build).**
   - Do NOT build page-level rearrange/rotate/delete into merge in this pass. The recommended path is item 2 (continue links) plus keeping the FAQ pointer to Reorder/Delete/Rotate tools. If product later wants parity, it needs its own design (page-list per file, rotation state per page) — flag as out of scope.

5. **Responsive / keyboard / a11y (verify, already mostly present).**
   - Verify: Move up/down buttons reachable and visible at 360 px width; drag reorder is enhancement-only (buttons are the accessible path — keep focus management: after move, focus follows the moved row's button in the same direction; after remove, focus goes to neighbour — already implemented, add regression test if missing).
   - Ordered list keeps `aria-label="File order"`; status/error regions keep `role="status"`/`role="alert"`.
   - Touch: rows ≥ 44 px targets; thumbnails `alt=""` (decorative — filename caption carries meaning).

6. **Edge cases to cover in tests.**
   - 1 file → primary disabled; clicking impossible; status text exact.
   - 12 files OK; 13th add → exact "Choose up to 12…" error and prior selection retained.
   - Encrypted PDF added (passes pick-time validation, fails at merge) → exact encrypted error.
   - Reorder then merge → output page order matches announced order (extend existing spec pattern).
   - Merge → change order → results clear (no stale download).

## Acceptance checklist

- [ ] Uploading two PDFs and clicking "Merge PDFs" downloads `merged.pdf` whose pages are the concatenation of inputs in displayed order.
- [ ] "Merge PDFs" is disabled with fewer than two files; status reads exactly "Choose at least two PDFs to merge."
- [ ] Adding a 13th file or exceeding 50 MB combined shows exactly "Choose up to 12 PDFs and keep their combined size within 50 MB." and keeps the prior selection.
- [ ] Adding a non-PDF (e.g. `.png`/`.docx`) shows "`<name>` must be a nonempty PDF no larger than 20 MB."
- [ ] Merging an encrypted PDF shows the exact encrypted-file error; no download row appears.
- [ ] Move up/down + drag reorder, Remove, Clear selection, and "+ Add PDFs"/"Add more files" all work; status announcements fire; focus lands per spec item 5.
- [ ] Result row shows "Download PDF" (`merged.pdf`) with human-readable size; Share button appears only for results ≤ 10 MB and guest dialog offers sign-in.
- [ ] No file bytes leave the device during merge (no file-traffic requests; cf. existing `watchFileTraffic` assertion).
- [ ] Pre-merge totals show files/pages/MB when implemented (item 1); continue links navigate to the right tool route (item 2).

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.list` → `connected: false`), so landing/upload/configure/processing/result screens could not be captured. No screenshot files exist under `.scratch/workflow-audits/merge-pdf/` (directory created; empty). Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** No file was uploaded to Smallpdf and no Download/Drive/Share action was executed; filename, format, size, ZIP behaviour, and any login/paywall prompts are unknown. The how-to/result claims above come from static page copy only and paraphrase it.
- Blockers: (1) in-app browser unavailable — full click-through (upload, reorder, Finish, Download) blocked on both sites; (2) Smallpdf interactive workspace is a JS app unreachable to the fetch reader — post-upload controls, processing UI, quotas, and paywalls unverified; never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source files read (`workspace.ts` incl. `mergePdfs`/`showResults`/`move`/`removeMergeFile`, `PdfWorkspace.astro`, `edit-pdf.ts`, `limits.ts`, merge definition); Playwright spec `tests/pdf-tools.spec.ts` merge test asserts order, filename, and zero network traffic; pdf-lib smoke merge of the 2-page fixture with itself → 4 pages.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Choose Files", "Finish", "Download") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
