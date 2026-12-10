# Workflow audit — Delete PDF Pages (`delete-pdf-pages`, PDF)

- Slug: `delete-pdf-pages`
- Category: PDF (page organization)
- Scribbleminds public route: `/pdf-tools/delete-pdf-pages/`
- Scribbleminds app route: `/app/delete-pdf-pages/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/delete-pages-from-pdf` (lands on `#r=organize-remove` workspace after upload; result at `#r=result&...&i=organize-remove`). No redirect; exact page worked.
- Fixture used: `.scratch/workflow-audits/delete-pdf-pages/input.pdf` (copy of `.scratch/sample-2page.pdf`, 2 pages, 2,288 bytes — meets the ≥2-page requirement, so no generated fixture was needed).
- Access state: guest on both sites. No login, no paywall encountered for this tool. Competitor download worked free without signup.
- Date of audit: 2026-12-10.
- Dev server: `http://127.0.0.1:4321` reachable (both routes returned HTTP 200).

## Competitor workflow, step by step

All competitor copy below is paraphrased; only short UI labels are quoted verbatim.

1. **Landing / upload screen.** Heading paraphrased as "remove unwanted pages online free, no signup". One large dropzone panel with a "CHOOSE FILES" button, a source-dropdown chevron beside it, and "or drop files here" hint. Below: supported-formats note (PDF, DOC, XLS, PPT, PNG, JPG) and benefit bullets (individual page deletion in browser; TLS encryption; auto-deletion of server files after an hour). How-to strip (4 steps: import file → trash-icon per page → Finish → download/share) and FAQ/blog sections sit below the fold. Screenshot: `competitor-01-landing.png`.
2. **Upload.** Setting a PDF on the hidden file input navigates to `#r=organize-remove` and renders thumbnails inline (no separate interstitial observed; brief "getting file ready" state mentioned in static markup but not captured). Both pages of `input.pdf` rendered as thumbnails with filename labels. Screenshot: `competitor-02-workspace.png`.
3. **Configure / workspace.** Toolbar top-left: "Add" dropdown, undo, redo, delete-all (trash) buttons. Top-right: large "Finish →" primary button. Left of grid: "Select all" checkbox with live "N page(s) selected" counter. Right of grid: sort toggle, list/grid view toggle. Each page card shows: selection checkbox (top-left), large thumbnail, centered trash-circle button overlay, filename label + page number below. Add-slot card at the end: "Add PDF, image, Word, Excel, and PowerPoint files". Clicking a card selects it (blue highlight + checked box) and reveals a mini toolbar on the card: zoom, rotate, duplicate, trash icons. Clicking the centered trash circle **removes the page immediately** — the card disappears with no confirmation (verified: after clicking page 2's trash circle only "input.pdf 1" remained). Undo button restores. Screenshot after select-only click: `competitor-03-after-trash.png`; after true trash click: `competitor-05-trash-center.png`.
4. **Processing state.** After "Finish", a short progress state leads to `#r=result`. A distinct processing screenshot was not capturable (transition lasted ~2–4 s); the result panel appeared directly.
5. **Result screen.** Left: large rendered preview of the kept page. Right panel: "Done" check heading, output filename + "3 kB - 2 pages"-style size/page label, primary "Download" button with dropdown chevron, "Export As" dropdown, three icon buttons (share, print, delete), "Or continue in" list (Compress, Merge, Annotate, Sign, Protect, "Show more"), and "Start over" reset button. Screenshot: `competitor-04-after-finish.png` (2-page no-op run) and `competitor-06-result-1page.png` (true 1-page run).
6. **Reset / add-more / start-over.** "Add" dropdown and add-slot card accept more source files mid-session. "Start over" returns to the upload state. Undo/redo step through removals.
7. **Errors / limits.** Not probed to their limits (no oversize/encrypted fixtures uploaded to the competitor). Observed guardrails: none surfaced for the 2-page sample; deleting the last remaining page is prevented by workspace design (single-page doc shows the same trash affordance but Finish requires ≥1 page; exact message not triggered in this audit).

## Control inventory (competitor)

| Control | Type | Default / options | What happens when used |
|---|---|---|---|
| "CHOOSE FILES" | Button + file picker | Accepts PDF, image, Word, Excel, PowerPoint | Opens OS picker; upload starts workspace |
| Dropzone panel | Drag-drop target | — | Dropping files uploads them |
| Source chevron (beside Choose) | Dropdown | Device / cloud sources | Offers alternate import sources (not clicked through; guest Dropbox/Google Drive entries expected) |
| "Add" | Dropdown button | — | Adds more files to the session |
| Undo / Redo | Icon buttons | — | Steps removal/restore actions back/forward |
| Top trash (delete-all) | Icon button | — | Removes selected pages (exact scope not triggered; Select-all + trash path unverified) |
| "Select all" | Checkbox | Unchecked | Checks every page card; counter shows "N pages selected" |
| Per-card checkbox | Checkbox | Unchecked | Selects card; reveals card mini-toolbar |
| Per-card trash circle (center overlay) | Button | — | **Immediately removes that page** (verified) |
| Card mini-toolbar: zoom / rotate / duplicate / trash | Icon buttons | — | Zooms, rotates, duplicates, or deletes that page (only trash verified by click; others observed visually) |
| Sort toggle | Toggle button | — | Reorders thumbnail sort (not exercised) |
| List / grid view toggle | Toggle buttons | Grid active | Switches thumbnail layout (not exercised) |
| Add-slot card | Button/drop target | — | Adds more source files |
| "Finish →" | Primary button | — | Commits deletions; navigates to result screen |
| Result "Download" (+ chevron) | Button + dropdown | — | Downloads output PDF; chevron offers variants (observed: direct download works) |
| "Export As" | Dropdown | — | Offers other export targets (options not enumerated to avoid paywalled branches) |
| Result share / print / delete icons | Icon buttons | — | Share, print, discard result (download path verified; share/print not exercised) |
| "Or continue in": Compress, Merge, Annotate, Sign, Protect | Nav list | — | Hands result into another tool (not exercised) |
| "Start over" | Button | — | Resets to upload state |

## Download behaviour (competitor)

- Observed: **yes**, free as guest, no login or payment prompt at any step.
- Filename: `input-pages-deleted.pdf` (mirrors the uploaded stem `input.pdf` plus a `-pages-deleted` suffix — same convention as ours).
- Verified runs: (a) proper run — deleted page 2 via trash circle → Finish → `competitor-download-1page-input-pages-deleted.pdf`, **1 page, 1,762 bytes** (pdf-lib verified); (b) no-op run — Finish with a page merely *selected* (not trashed) → `competitor-download-input-pages-deleted.pdf`, **2 pages, 2,865 bytes**, i.e. selection alone does not delete. Both saved under `.scratch/workflow-audits/delete-pdf-pages/`.
- Format: single PDF (not ZIP). No size prompt, no rename prompt.
- Share/print/continue actions exist on the result panel but were not exercised (download was the verified path).

## Our current workflow, step by step

Code: `src/tools/definitions/delete-pdf-pages/` (`definition.ts`, `workspace.astro` → shared `src/tools/pdf/PdfWorkspace.astro` grid studio, `mode="delete"`; logic in `src/tools/pdf/workspace.ts` + `src/tools/pdf/edit-pdf.ts` `editPdf()`).

1. **Public landing** (`/pdf-tools/delete-pdf-pages/`): hero with "Choose PDF" button + "or drop a PDF here" hint, feature/how-to/FAQ marketing, limits list, related-tools cards. Screenshot: `ours-01-public-landing.png`.
2. **App landing** (`/app/delete-pdf-pages/`): same dropzone in app shell (left rail, slim header, "Sign in"). Screenshot: `ours-02-app-landing.png`.
3. **Upload.** Single-PDF picker (`accept=".pdf"`, `multiple` off): >1 file → "Choose one PDF." Non-PDF/empty/>20 MB → inline error. Opens via `openLocalPdf`; header status shows `input.pdf · 2 pages`. Thumbnails render per page (`P.` badge + canvas). Screenshot: `ours-03-workspace-loaded.png`.
4. **Configure.** Toolbar: "Upload again", "Select all", "Clear page selection" (bulk checkbox setters), primary "Delete selected pages" (`workspaceActions.delete`). Each row: checkbox ("Select page N"), "Page N" caption, "Preview" button opening the bottom preview drawer. Live status announces "N of M pages selected."; `Select all`/`Clear` disable at the extremes. Screenshot with page 1 checked: `ours-04-workspace-selected.png`.
5. **Preview drawer.** "Previous page" / page-number input / "of N" / "Next page"; "Zoom out" / % label / "Zoom in" / "Close preview". Zoom range per marketing copy 50%–250%. Status line "Page N ready." Screenshot: `ours-05-preview.png`.
6. **Processing.** Clicking the primary shows "Processing…" status; single-file 2-page job completed in ~1 s. No separate progress bar.
7. **Result.** Status "Your PDF is ready to download." + "Downloads" section: row `input-pages-deleted.pdf · 1.4 KB`, primary "Download PDF" link (blob URL + `download` attr) and "Share privately" button (if ≤10 MB). Verified download: `input-pages-deleted.pdf`, **1 page, 1,484 bytes**. Screenshot: `ours-06-result.png`.
8. **Reset.** "Upload again" reopens picker; header reset clears to `app-empty`; "Clear selection" file-group button + "Clear page selection" both uncheck. Original file never mutated (new file built via `copyPages` of kept indices).
9. **Errors / limits observed in-browser:** no selection → "Select at least one page to continue."; all pages selected → "Keep at least one page in the PDF." (`ours-07-error-all-selected.png`); after Clear: "0 of 2 pages selected." Code-level (not re-triggered here): >20 MB → "Choose a PDF no larger than 20 MB."; >100 pages → page-count error; encrypted → "This PDF is encrypted…"; output >80 MB → "The output exceeds 80 MB…"; unreadable → "This PDF could not be read…". Limits surfaced on-page: one PDF ≤20 MB / ≤100 pages, unlocked only, bookmarks/forms/signatures may not carry over, output ≤80 MB.

## Gap analysis

**P0 (missing / broken — fix first):**
1. No P0 breakage found: upload → select → delete → download works end to end and guards both degenerate cases (none selected, all selected). No data-loss or silent-failure path observed.

**P1 (usability — competitor parity worth building):**
1. **Deletion model mismatch.** Competitor deletes *immediately per page* via a trash affordance on the thumbnail; ours uses deferred checkbox-select + bulk action. Both are valid, but users arriving from Smallpdf will hunt for a per-page trash/remove button. Consider adding a per-row "Remove" quick action (equivalent to check + standing selection) alongside checkboxes.
2. **No undo after removal.** Competitor has undo/redo; ours has no undo — after "Delete selected pages" the only path back is re-selecting and re-running (original file is safe, but the selection state is not restorable). A lightweight "Undo last delete" (re-check removed pages) would close this.
3. **Result preview is weak.** Competitor result shows a large rendered kept-document preview; ours keeps the (now stale) selection grid + preview drawer with no rendered output preview. Add an output preview (first kept page render + page count) in the Downloads section.
4. **No continue-with-other-tools.** Competitor result offers Compress/Merge/Annotate/Sign/Protect handoff; ours offers only Download + Share privately. Related-tool links exist on the public page but not in the result panel.

**P2 (polish):**
1. "Select all" on a delete tool reads as "mark everything for deletion" and immediately leads to the keep-one error; competitor's equivalent is framed around selection then Finish. Keep the guard message (it is correct) but consider helper text near the button ("leave at least one page unselected").
2. Our row thumbnails are small badges + canvas; competitor cards are larger with filename + page number always visible — improves confidence on multi-page docs.
3. Competitor accepts images/Office files into the same session; ours is PDF-only by design (limits say so) — keep, but the "Upload again" label could clarify "Upload a different PDF".
4. Share/print parity: ours has "Share privately" (good, unique); competitor also has print — low value for a delete tool, optional.

## Intern-ready implementation spec

Scope: incremental improvements to the existing `delete` workspace only. Do not change other tools' files. All wording below is original (not competitor copy).

1. **Per-row quick remove (P1-1).**
   - In the app grid studio rows (`data-list`), alongside "Preview", add a secondary button labeled "Remove" with `aria-label="Remove Page N"`.
   - Behavior: checks that row's checkbox, announces "Page N marked for deletion. N of M pages selected.", and moves focus to the primary "Delete selected pages" button. Does not run the job by itself (keeps the two-step safety).
   - Disabled while a job is running (`job` set), like other controls.
2. **Undo last delete (P1-2).**
   - After a successful run, store the pre-run `pages` checked-state snapshot. Show a secondary "Undo last delete" button next to the Downloads heading when a snapshot exists.
   - Clicking restores checkbox states, clears results (`clearResults`), announces "Deletion undone. N of M pages selected.", focuses the first restored row's checkbox. Snapshot clears on new upload, Clear, or re-run.
3. **Result preview (P1-3).**
   - In the Downloads section, above the file row, render: heading "Result preview", first kept page rendered at modest scale (reuse `renderPage`, maxSide ≤ 900), caption "Kept N of M pages · <size>".
   - Reuse existing preview plumbing; no new dependencies.
4. **Continue-with links (P1-4).**
   - Below Downloads, add "Next steps" nav with links: Extract PDF Pages, Split PDF, Compress PDF, Reorder PDF Pages (existing `/pdf-tools/<slug>/` hrefs). Plain anchor list, no behavior change.
5. **Helper text (P2-1).** Under the toolbar add muted hint: "Tip: check the pages to remove and leave at least one unchecked." Static text, no logic.
- **States:** empty (dropzone only) → loaded (0 selected; primary enabled — clicking shows "Select at least one page…", unchanged) → partial selection (counter live) → all selected (primary click → keep-one error, unchanged) → processing ("Processing…", controls disabled via `setBusy`) → done (Downloads + preview + Undo + Next steps) → error (message in `data-error`, `role="alert"`, unchanged).
- **Responsive:** toolbar wraps (existing `.pdf-actions` flex); rows stay one-column under 768 px; preview drawer stacks below grid; result preview image `max-width:100%`.
- **Keyboard/a11y:** all new buttons real `<button>`s reachable by Tab; checkbox labeling unchanged; status announcements via existing `data-status` (`aria-live` polite region); error via `role="alert"`; focus management as specified above; visible focus rings (global `:focus-visible`).
- **Edge cases:** 1-page PDF (all rows = all selected → run always yields keep-one error; acceptable, message explains); encrypted/oversize/over-page-limit inputs (existing errors unchanged); output >80 MB (`addResult` guard unchanged); re-run after Undo (snapshot replaced); abort during processing (existing `AbortController` path unchanged).

## Acceptance checklist

- [ ] Uploading `input.pdf` (2 pages) lists 2 rows with checkboxes, Preview buttons, and the new per-row Remove buttons.
- [ ] Checking page 1 and clicking "Delete selected pages" downloads `<stem>-pages-deleted.pdf` with exactly 1 page (the kept page 2).
- [ ] Clicking run with nothing selected shows "Select at least one page to continue."
- [ ] Selecting all pages and running shows "Keep at least one page in the PDF." and downloads nothing.
- [ ] After a successful run, "Undo last delete" restores the prior selection and clears Downloads.
- [ ] Downloads panel shows a rendered first-kept-page preview with correct kept/total counts.
- [ ] "Next steps" links navigate to the four listed tool pages.
- [ ] Keyboard-only flow (Tab → Space/Enter) completes upload → select → delete → download; screen-reader announcements fire for selection counts, errors, and completion.
- [ ] Mobile 390 px: no horizontal overflow; toolbar and rows stack; preview usable.
- [ ] Original file untouched; output filename ends `-pages-deleted.pdf`.

## Evidence and blockers

- Fixture: `.scratch/workflow-audits/delete-pdf-pages/input.pdf` (2 pages, 2,288 bytes).
- Our outputs: `.scratch/workflow-audits/delete-pdf-pages/input-pages-deleted.pdf` (1 page, 1,484 bytes, pdf-lib verified).
- Competitor outputs: `.scratch/workflow-audits/delete-pdf-pages/competitor-download-1page-input-pages-deleted.pdf` (1 page, 1,762 bytes, proper trash-then-Finish run) and `competitor-download-input-pages-deleted.pdf` (2 pages, 2,865 bytes, no-op run proving mere selection does not delete).
- Screenshots (13 total, all under `.scratch/workflow-audits/delete-pdf-pages/`):
  - Ours (7): `ours-01-public-landing.png`, `ours-02-app-landing.png`, `ours-03-workspace-loaded.png`, `ours-04-workspace-selected.png`, `ours-05-preview.png`, `ours-06-result.png`, `ours-07-error-all-selected.png`.
  - Competitor (6): `competitor-01-landing.png`, `competitor-02-workspace.png`, `competitor-03-after-trash.png` (select-only state, "1 page selected"), `competitor-04-after-finish.png` (result panel with Download/Export As/share/print/continue/Start over), `competitor-05-trash-center.png` (page removed, one thumbnail left), `competitor-06-result-1page.png` (1-page result).
- Competitor download observed: **yes** — free, guest, no signup/payment; single PDF, stem-based filename, no prompts.
- Blockers / notes:
  - The harness in-app browser was not attached (`browser.not_attached`), so all browser work was done via server-side Playwright (`playwright-core`, Chromium) driven from shell — full upload/click/download flows on both sites were genuinely exercised, not inferred.
  - Competitor processing spinner was too brief to capture; documented as unobserved rather than invented.
  - One competitor run intentionally records a *missed* trash click (selection ≠ deletion) to prove the immediate-delete model; the corrected run verifies true deletion. Both downloads are kept as evidence.
  - Competitor share/print/continue, sort, list/grid, Add-sources, and limit/encrypted paths were observed but not clicked through (login-adjacent or out-of-scope branches); marked unverified, not required.
  - No credentials used, no accounts created, nothing paid.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
