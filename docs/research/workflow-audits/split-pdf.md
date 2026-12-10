# Split PDF — Competitor workflow audit

- Slug: `split-pdf`
- Category: PDF (Viewing and page tools)
- Scribbleminds public route: `/pdf-tools/split-pdf/`
- Scribbleminds `/app/` route: `/app/split-pdf/`
- Competitor: Smallpdf
- Competitor URL actually used: `https://smallpdf.com/split-pdf` (landing page loaded successfully; no 404/redirect)
- Competitor workspace observed via: live landing-page fetch + prior cached workspace captures in `.scratch/smallpdf-pages/` (`split-pdf-before.png`, `split-pdf-after.png`, `split-pdf-extract.png`) — live interactive upload/click-through was blocked (see Blockers)
- Fixture file used: `.scratch/sample-2page.pdf` (2 pages; meets >=2-page requirement, so no PDF was generated)
- Access state: guest / logged-out on both sites. No credentials used, no account created, no payment made.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All wording below is paraphrased. Only short control labels are quoted verbatim.

### 1. Landing / upload screen (`/split-pdf`)

- Heading equivalent to "Split PDF for Free" with breadcrumb Home > Split PDF.
- Large dropzone panel (purple): document icon, primary button "CHOOSE FILES" with an adjacent dropdown chevron, sub-text "or drop files here".
- Accepted-input note lists PDF plus image and office inputs (PDF, DOC, XLS, PPT, PNG, JPG per landing copy). The workspace add-slot separately names PDF, image, Word, Excel, PowerPoint.
- Supporting trust points beside/below the dropzone (paraphrased): works on desktop + mobile OSes, no install or account needed, encrypted transfer with auto-deletion, standards/certification claims.
- "How To Split a PDF Online" ordered guide (paraphrased): (1) import/drag file, (2) use the scissor control on chosen page breaks, (3) press Split/Finish, (4) optionally edit further, (5) download or share.
- No settings are on the landing screen; upload is the only action.

### 2. Configure / workspace screen (post-upload "Organize" studio)

Upload transitions into a full studio shell (left rail + top toolbar + page canvas), not a small form panel. Two sub-modes share the shell, toggled at the top:

**Mode A — "Split" (scissor-break mode, default in `split-pdf-after.png`):**

1. File appears as paginated thumbnails (observed: 2 thumbnails for `sample-2page.pdf`, each labelled with filename + page number `1`, `2`).
2. A dashed vertical divider with a scissor icon sits between pages. Clicking it marks a break point between output documents.
3. Optional checkbox "Split after every [ - N + ] pages" with a numeric stepper (observed default `1`). This auto-creates a break every N pages.
4. Dashed "Add" slot at the end of the canvas accepts additional PDF/image/Word/Excel/PowerPoint files into the same session.
5. Toolbar also offers: mode toggle `Split | Extract`, `Add` dropdown, rotate-left, rotate-right, delete (trash), sort control, list/grid view toggle, and a prominent blue `Finish` button at top-right.
6. Left rail offers cross-tool jumps: Compress, Convert, Organize (active), Edit, Sign, AI PDF, More, Documents, Account — plus a back arrow returning to the previous screen and a "Get Pro" upsell in the header.

**Mode B — "Extract" (checkbox-pick mode, observed in `split-pdf-extract.png`):**

1. Same canvas, but each thumbnail gets a top-left checkbox and `+` insert buttons appear between pages.
2. "Select all" checkbox appears above the canvas.
3. A "Separate PDFs" toggle appears next to `Finish` (shown disabled/greyed in the cached capture with nothing selected).
4. Selecting pages then pressing `Finish` produces either one combined file or separate files depending on that toggle.

### 3. Processing state

- Landing copy shows a transient "Getting your file ready..." state after file choice (observed as text in the fetched page).
- Exact spinner/progress-bar visuals for the Split workspace were not interactively verified in this audit (browser blocked). Cached captures show only idle workspace states.

### 4. Result screen

- The guide flow ends with download-or-share of the split files plus optional continue-editing in other tools.
- Exact result-screen layout, per-file vs ZIP presentation, and continue buttons were NOT verified interactively in this audit (blocked). Not claimed here.

### 5. Download behaviour

- Competitor download NOT observed (no browser attached; no file was uploaded to Smallpdf in this session).
- No filename, byte size, ZIP-vs-single, share-link, or print behaviour is claimed.
- Landing copy only promises download-or-share when ready. Anything beyond that is unverified.

### 6. Reset / add-more / start-over behaviour

- Observed controls supporting this (from cached workspace captures, without click verification):
  - Back-arrow at top-left (leave workspace).
  - `Add` dropdown + dashed add-slot (add more source files mid-session).
  - Trash icon (remove pages/files).
  - Rotate icons (adjust before finishing).
  - Left-rail tool jumps (switch task without losing context — behaviour unverified).
- Whether `Finish` offers "start over" / "add more" on the result screen is unverified (blocked).

### 7. Errors / limits

- Supported inputs as listed above; encrypted/locked-file handling, oversize-file errors, page-count caps, and free-task quotas were NOT triggered in this audit (blocked — no upload).
- A "Get Pro" / Pro-banner upsell is visible in both landing and workspace chrome, indicating some limits/upsells exist, but exact gated behaviour is not claimed.
- No paywall text was copied. No login-wall step was reached.

## Control inventory (competitor, Smallpdf split workspace)

Based on landing fetch + `split-pdf-after.png` / `split-pdf-extract.png`. "Effect" for workspace controls is as visually indicated; click effects were not re-verified live in this session.

| Control | Type | Default / state observed | Effect (observed or indicated) |
| --- | --- | --- | --- |
| CHOOSE FILES | button | enabled | Opens file picker |
| Dropdown chevron next to CHOOSE FILES | dropdown button | closed | Offers alternate import sources (exact items unverified) |
| Dropzone ("or drop files here") | drag target | idle | Accepts dropped files |
| Split \| Extract | segmented toggle | Split active on split route | Switches between scissor-break and checkbox-pick modes |
| Scissor divider between thumbnails | toggle marker | unset | Marks a split point between two pages |
| Split after every [N] pages | checkbox + stepper | unchecked, N=1 | Auto-split every N pages when checked; `-`/`+` adjust N |
| Add (toolbar) | dropdown button | closed | Adds more source files |
| Dashed add-slot ("Add PDF, image, Word, Excel, PowerPoint files") | button/slot | idle | Same as Add |
| Rotate left / Rotate right | icon buttons | enabled | Rotates selected/current pages (exact scope unverified) |
| Trash | icon button | enabled | Deletes selected pages/files |
| Sort control | dropdown | default order | Reorders thumbnails (exact options unverified) |
| List / Grid view | view toggle | grid active | Switches thumbnail layout |
| Select all (Extract mode) | checkbox | unchecked | Checks all page checkboxes |
| Per-page checkbox (Extract mode) | checkbox | unchecked | Selects page for extraction |
| `+` insert buttons (Extract mode) | buttons | idle | Insert/add affordance (exact effect unverified) |
| Separate PDFs (Extract mode) | toggle | off / disabled with empty selection | Single vs separate output files (exact behaviour unverified) |
| Finish → | primary button | enabled | Commits split/extract and moves to result |
| Left rail (Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents, Account) | nav | Organize active | Jumps to other tool studios |
| Back arrow | button | — | Returns to previous screen |
| Get Pro | button | — | Upsell entry (not clicked) |

## Our current workflow, step by step

Verified via live route fetches (`/pdf-tools/split-pdf/` returns 200 with full marketing copy; `/app/split-pdf/` returns 200 app shell) plus code reads: `src/tools/definitions/split-pdf/definition.ts`, `src/tools/definitions/split-pdf/processor.ts`, `src/components/BrowserWorkflow.astro`, `src/tools/browser-workflow.ts`, `src/tools/tool-workspace.ts`, `src/tools/pdf/*`.

### 1. Landing / upload screen

Public page `/pdf-tools/split-pdf/`:

- H1 "Split PDF", marketing subtitle (original copy): breaking a multi-page PDF into single-page or custom-range documents in the browser.
- Hero dropzone: document icon, "Choose PDF" button, "or drag files here" hint, limits line "PDF (.pdf) · 1 file · 20 MB per file".
- Below: feature cards, 4-step how-to, FAQs (custom-range syntax, 30-file cap, local processing, Split-vs-Extract difference, forms/signatures caveat, locked-PDF guidance), related tools, guides.
- App page `/app/split-pdf/` renders the same form in slim workspace chrome (left rail: Compress, Convert, Organize, Edit, Sign, More, Documents, Account; header reset; no marketing sections).

### 2. Configure / workspace screen (generic form workspace, NOT a visual studio)

After a valid PDF is chosen (client-side validation: `.pdf`/PDF MIME, non-empty, ≤20 MB, total ≤20 MB):

- File appears in a selection list with name + size and a "Clear" button.
- Generic workspace reveals (`data-generic-workspace`):
  - Left: preview stage rendering up to 30 pages via local PDF.js (`Page N of M` captions), filename + size meta, zoom toolbar (`−`, `%` label, `+`, `Fit`, live region) with steps 50/75/100/125/150/200%, page-count label (`1 page` / `N pages`), "Upload again" button.
  - Right panel: `Split PDF` action heading, "Output options" settings fieldset:
    - "Split by" select: `Every page` (default) | `Custom ranges`.
    - "Page ranges" text input (max 600 chars) with hint `For custom ranges, enter 1–3; 6; 8–10. Each group becomes a separate PDF. Commas combine pages within a group.` Shown always; only required/used in `Custom ranges` mode.
  - Primary action: `Split PDF` submit button (disabled until a file is selected; disabled + `aria-disabled` while busy).
  - Status live region (`Selected N file(s)` / `Processing…` / success text), inline option errors, error summary panel with anchor links.
  - Meta box: lock-note `This tool processes files on your device.` + limitations list (single unlocked PDF ≤20 MB/100 pages; up to 30 outputs totalling ≤80 MB; forms/signatures may not carry over).
  - "Upload again" reopens the picker; header reset clears the form; changing any option clears results/errors.

No visual page thumbnails with click-to-split, no checkboxes on pages, no rotate/delete/reorder, no "every N pages" stepper, no multi-file session exist in this tool.

### 3. Processing state

- `controls` fieldset disabled, Run marked `aria-disabled`, status reads processing text, image-preview (not applicable here) notified. AbortController-backed job; `signal.throwIfAborted()` checked between outputs.
- pdf-lib path: `loadEditablePdf` → parse range groups (`;` separates outputs, `,`/`-`/`–` within a group) or one group per page → per-group `copyPdfPages` → `savePdf`.

### 4. Result screen (inline, same page)

- Success text `Your PDF output is ready to download.` in status region.
- Results list, one row per output PDF: filename + size, `Download PDF` link-button per row (`download` attribute, object URL, `aria-label` includes filename), plus `Share privately` button when the blob qualifies (`canShareResult`, outputs ≤10 MB path per marketing copy — expiring single-recipient link; upload happens only on share).
- No ZIP / download-all, no combined preview of outputs, no print button, no continue-to-next-tool buttons. Uploading a new file or editing options clears results.

### 5. Download behaviour (ours, from code — no live download executed in this audit)

- Filenames: `<stem>-page-<N>.pdf` in Every-page mode; `<stem>-part-<K>.pdf` in Custom-ranges mode (`pdfStem` strips extension, falls back to `document`).
- Format: `application/pdf`, one file per range group.
- Caps enforced in code: >30 output files → `Create up to 30 files per run…`; cumulative output >80 MB → `The output exceeds 80 MB…`.
- Each result row has its own download link; no archive bundling.

### 6. Reset / add-more / start-over

- `Clear` (per file group), `Upload again` (re-pick), header reset (full form reset + focus back to Choose). No multi-file "add more into same run" — exactly 1 PDF per run by design.
- No dedicated "Start over" result action beyond picking a new file.

### 7. Errors / limits (ours, from code + copy)

- Wrong type → `wrongType` message with expected `PDF (.pdf)`; empty file → empty-file error; >20 MB → per-file too-large; >100 pages → page-count error; 0 pages → no-pages error.
- Encrypted PDF → `This PDF is encrypted. Choose an unlocked copy…`; unreadable bytes (no `%PDF-` header in first 1KB) → not-readable error.
- Ranges mode with blank input → `Enter at least one page or range, such as 1 or 2–4.`; malformed/out-of-range/descending group → `Use page numbers from 1 to <total> and ascending ranges, such as 1 or 2–4.`
- No login, no quota, no server errors by design (fully local except optional Share).

## Gap analysis

### P0 (missing / broken vs the reference workflow)

1. **No visual split-point or page-pick interaction.** Ours requires typing `1–3; 6; 8–10` syntax. The competitor's core loop is click scissor-between-pages or check thumbnails. Typo-prone ranges are the primary usability gap for a "split" tool.
2. **No "split every N pages" shortcut.** Users with a 60-page packet must type or accept 60 single-page outputs; competitor offers a one-click N-page stepper.
3. **No multi-output download-all.** 30 separate per-row Download clicks with object URLs is tedious and risks missed files. Reference flow implies bundled/continue download; at minimum we need Download-all-as-ZIP (client-side) or sequential naming discipline.
4. **Range field always visible but only sometimes used.** In `Every page` mode the text box is noise and invites invalid input. It should hide/disable unless `Custom ranges` is selected (code currently renders both fields unconditionally).

### P1 (usability)

5. **No per-output page-count preview.** Before pressing Split, users cannot confirm "File 2 = pages 5,7–9 (4 pages)". A parsed-group preview (chips with resolved page counts) would catch errors earlier than post-hoc filenames.
6. **No in-workspace rotate/delete/reorder.** Source PDFs with stray/mis-rotated pages force users to leave for Rotate/Delete/Organize tools. Competitor keeps these one click away in the same studio.
7. **No add-more-files session.** By design we accept 1 PDF; competitor composes several inputs then splits. Keep single-file as the local default, but cross-link Merge/Organize more prominently at the result stage.
8. **Result rows lack page-range context.** Filenames `part-1`/`part-2` do not say which pages they contain. Include resolved ranges in the row label (e.g. `name-part-2 (pages 5, 7–9)`).

### P2 (polish)

9. **No output list/grid density toggle, sort, or filename editing.** Minor for a form tool; skip unless P0 ships first.
10. **No print or continue-to-tool actions.** After splitting, users often print one part or compress it. Add `Print` for single-page outputs (existing `print-pdf` helper supports ≤30 pages) and deep links to Compress/Merge/Extract with the result carried over (currently manual re-upload).
11. **Preview caps at 30 rendered pages while inputs allow 100.** Page 31+ splits correctly but has no thumbnail. Document the cap in the preview meta or raise the render cap with pagination.

## Intern-ready implementation spec

Implement in our own code and words. Do not copy competitor text, icons, or artwork.

### Goal

Keep the existing local, single-PDF form engine (pdf-lib, 20 MB / 100 pages in, ≤30 files / ≤80 MB out) but remove the typing-only bottleneck: users can split by (a) every page, (b) every N pages, or (c) picked visual break points backed by the same `;`-group engine, with Download-all.

### Screen 1 — Upload (keep, small fixes)

- Keep hero dropzone, `Choose PDF`, drag-and-drop, `PDF (.pdf) · 1 file · 20 MB per file` limits line.
- Keep selection list + `Clear`.
- Acceptance: keyboard-focusable Choose, drag-highlight, wrong-type/empty/too-large errors inline + summarized, `aria-live` announcements unchanged.

### Screen 2 — Workspace (extend generic workspace, no new routes)

Keep left preview + right settings + primary action structure. Changes:

1. **Mode control (existing `mode` select, extended):**
   - Options: `Every page` (value `pages`, default), `Every N pages` (new value `every-n`), `Custom ranges` (value `ranges`).
   - Suggested helper wording (original): "Every page — one PDF per page." / "Every N pages — break after each N pages." / "Custom ranges — type groups like 1-3; 6."
   - When mode ≠ `ranges`, hide the ranges textbox (keep it in DOM with `hidden` + skip validation). When mode = `every-n`, show a number stepper `Pages per file` (min 1, max = page count, default 1 or last value).
2. **Visual break editor (new, progressive enhancement above the ranges box):**
   - After preview renders, render a compact break list: for a P-page PDF show P−1 toggle buttons labelled `Break after page 1` … `Break after page P−1`, `aria-pressed` false by default.
   - Toggling breaks derives range groups and mirrors them read-only into a preview line: e.g. `Outputs: 3 files — File 1: pages 1–3 (3) · File 2: pages 4–6 (3) · File 3: page 7 (1)`.
   - Manual edits to the ranges box clear visual breaks (single source of truth = derived groups at submit; visual breaks win if both set — document choice in code comment).
   - Cap: hide the break editor when P > 30 (preview cap) and fall back to typed ranges with a note.
3. **Live group preview (new):**
   - On every mode/N/break/range change, parse with existing `pageNumbers()` and show `K files · pages (…)`. Parse failures show the existing inline error immediately (do not wait for submit).
4. **Primary action:** keep `Split PDF` full-width button. While busy: disable controls, show processing status, allow abort semantics unchanged.
5. **Results (extend):**
   - Keep per-row `Download PDF` + filename/size + conditional `Share privately`.
   - Add resolved-range context per row: `part-2 — pages 5, 7–9 (4 pages)`.
   - Add `Download all (.zip)` secondary button when >1 output (client-side ZIP; filenames unchanged; if ZIP lib unavailable, fall back to sequential multi-download with a note — decide in implementation, do not ship a broken button).
   - Add continue links: `Extract pages`, `Merge PDFs`, `Compress PDF` (plain links; no file handoff in v1).

### States

- Empty (no file): action disabled; settings visible but inert; preview placeholder.
- Ready (file + valid config): action enabled; preview line shows file count.
- Busy: controls disabled; status announces processing; options edits blocked (current behaviour: submit guard `if (active) return`).
- Success: success status, results visible, per-row + ZIP actions.
- Error: inline field error + summary with anchor links; workspace stays open with input preserved. Known messages to preserve: encrypted-file, unreadable-file, page-count, blank-ranges, bad-range (`Use page numbers from 1 to N…`), >30-files, >80 MB output.

### Responsive

- Mobile (<768px): preview stacks above settings (current `.converter-workspace-grid` single column); break toggles wrap; stepper ≥44px touch target; results rows full-width buttons (already the case).
- Desktop (≥768px): two-column preview/settings; settings grid 2-up for mode + N.
- Preview canvases max 100% width, max-height 260px thumbnails unchanged; break list scrolls independently (`max-height` + `overflow:auto`) so a 100-page file does not push the action below the fold.

### Keyboard / accessibility

- All break toggles are real `<button aria-pressed>`; stepper is `<input type=number>` with label; mode is native `<select>`.
- Focus order: preview → mode → N/ranges/breaks → Split → results. Move focus to error summary on validation failure (existing `reportError` focus behaviour) and to results heading on success.
- Live regions: keep `role=status` status + `role=alert` error; zoom label `aria-live=polite` unchanged.
- Contrast/touch: reuse existing `.button` / `.button.secondary` styles; no colour-only break state (pressed = filled + check + label change).

### Edge cases

- 1-page PDF: Every-page and every-N yield 1 output; break editor hidden (no gaps); note `This file has 1 page.`.
- Encrypted / unreadable / 0-page / >100-page / >20 MB inputs: existing errors, no preview render, no partial outputs.
- Ranges referencing pages beyond count, descending (`5-2`), empty groups (`1;;3`), non-numeric: existing `pageNumbers` error; live preview shows error, submit blocked.
- >30 implied files (e.g. Every-page on 31+ pages, or 31 `;` groups): block with existing 30-file message before any `copyPages` work.
- Output total >80 MB: `addResult` throws mid-loop — surface message, keep any already-built blobs unlisted (all-or-nothing), do not leave half a results list.
- `document` fallback stem for extensionless names; filename sanitisation already rejects `/\` + control chars.
- Preview render failure (PDF.js throws): existing placeholder `Preview unavailable. You can still process this file.` — break editor hidden in that path, typed ranges still allowed.

### Non-goals (do not build)

- Multi-source sessions, drag-reorder, in-tool rotate/delete, list/grid/sort chrome, account/Pro flows, server-side conversion, result-file printing beyond existing helpers.

## Acceptance checklist

- [ ] 2-page fixture splits in `Every page` mode into 2 PDFs named `<stem>-page-1.pdf`, `<stem>-page-2.pdf`, each opening with the correct single page.
- [ ] `Every N pages` with N=1 matches Every-page; N ≥ page count yields exactly 1 file.
- [ ] `Custom ranges` `1; 2` on the 2-page fixture yields 2 one-page files; `1-2` yields 1 two-page file; `2, 1` still errors as descending/invalid per parser (or dedupes deterministically — record chosen behaviour).
- [ ] Blank ranges in `ranges` mode blocks with the blank-ranges message; bad tokens show `Use page numbers from 1 to N…` naming the actual count.
- [ ] Ranges box hidden unless mode is `Custom ranges`; switching modes clears stale results/errors.
- [ ] Break toggles (when implemented): pressing `Break after page 1` on the 2-page fixture previews `2 files`, and outputs match typed `1; 2`.
- [ ] 31-group input (or 31-page every-page run) blocks with the 30-file message before download links appear.
- [ ] Each result row shows filename, size, Download, and page-range context; `Download all (.zip)` appears only for >1 file and produces a ZIP containing exactly the listed PDFs (or is omitted with recorded rationale).
- [ ] Encrypted PDF shows the unlocked-copy message; oversize (>20 MB) and >100-page inputs are rejected with existing messages.
- [ ] Keyboard-only run (Tab → Choose → mode → ranges → Split → Downloads) works; error summary receives focus; status/success announced via live regions.
- [ ] Mobile 360px: no horizontal scroll; action + downloads reachable without passing 100 stacked page captions (break list scrolls internally).
- [ ] No competitor copy/assets introduced; filenames/labels above match this spec.

## Evidence and blockers

- Our routes verified live (dev server, 2026-12-10): `http://127.0.0.1:4321/pdf-tools/split-pdf/` → 200 (full marketing + form copy); `http://127.0.0.1:4321/app/split-pdf/` → 200 (app shell). Full HTML captured via fetch (JS workspace hydrates client-side, so field HTML below the dropzone is rendered at runtime — verified in `BrowserWorkflow.astro` + `tool-workspace.ts` rather than static HTML).
- Competitor landing verified live via fetch: `https://smallpdf.com/split-pdf` → 200 with `Choose Files` / `or drop files here` / multi-format note / 5-step how-to. No redirect.
- Prior workspace captures consulted (not newly taken): `.scratch/smallpdf-pages/split-pdf-before.png` (landing), `.scratch/smallpdf-pages/split-pdf-after.png` (Split mode with `sample-2page.pdf` thumbnails + scissor divider + `Split after every 1 pages` + `Finish`), `.scratch/smallpdf-pages/split-pdf-extract.png` (Extract mode with checkboxes + `Separate PDFs` + `Select all` + `Finish`). Descriptions in this audit derive from re-reading those files on 2026-12-10.
- New screenshots taken in this session: **0**.
  - Intended paths (directory created, empty): `.scratch/workflow-audits/split-pdf/landing-upload.png`, `configure-workspace.png`, `processing.png`, `result.png`, `competitor-*.png`.
  - Reason: no browser is attached to this agent session (`tabs.list` → `connected:false` — "No browser is attached… No action ran"), so page opens, file uploads (`files.upload`), control clicks, and `screenshot` captures were impossible. No Chromium/Playwright fallback exists in this environment (`which chromium/google-chrome` empty).
- Competitor download observed: **no** (upload + Finish + Download never executed; exact blocker above; no paywall/login wall was reached, so no wall text is claimed).
- Our-tool upload + Download clicks: **not executed** (same browser blocker). Processor/download claims above come from code reads (`processor.ts`, `browser-workflow.ts` render/download path) and are marked as such, not as observed runs.
- No credentials used or recorded; no accounts created; no payments made; no files uploaded to any third party.
- Competitor text in this file is paraphrased; only short control labels (`CHOOSE FILES`, `Split`, `Extract`, `Add`, `Finish`, `Split after every`, `Separate PDFs`, `Select all`) are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
