# Crop PDF Pages — workflow audit

- Slug: `crop-pdf-pages`
- Category: PDF (page tools)
- Title: Crop PDF Pages
- Scribbleminds public route: `http://127.0.0.1:4321/pdf-tools/crop-pdf-pages/` (verified 200, fetched 2026-12-10)
- Scribbleminds app route: `http://127.0.0.1:4321/app/crop-pdf-pages/` (verified 200, fetched 2026-12-10)
- Competitor: Smallpdf
- Competitor URL actually used: `https://smallpdf.com/crop-pdf` (loaded OK via fetch; no 404/redirect — this is the closest and exact equivalent tool page)
- Fixture used: `.scratch/sample-2page.pdf` (2 pages, ~2 KB; meets ≥2-page requirement — no generated fixture needed)
- Access state: guest (no login; no credentials used or recorded)
- Date of audit: 2026-12-10
- Browser attached: no — in-app browser unavailable in this session (`browser.not_attached`); no file was uploaded to either site and no download was executed. Our side additionally audited via rendered HTML + source (`PdfWorkspace.astro`, `workspace.ts`, `crop-handles.ts`, `edit-pdf.ts`, `page-state.ts`, `limits.ts`).

## Competitor workflow, step by step (Smallpdf Crop PDF, guest, from page fetch — paraphrased)

1. **Landing / upload screen.** Heading equivalent to "Crop PDF". Primary control labelled "Choose Files" plus "or drop files here". Secondary file picker state ("Select files") lists accepted inputs: PDF, image, Word, Excel, PowerPoint (page lists PDF, DOC, XLS, PPT, PNG, JPG). Page copy (paraphrased): upload, trim unwanted margins on one page or the whole document, download the result; no software install, no account creation needed; works across desktop/mobile OSes.
2. **Upload / preparation state.** Transient status text equivalent to "Getting your file ready..." observed in page markup. Actual upload timing/progress bar not verified (no browser).
3. **Configure / workspace (as documented on the page itself).**
   - Page is rendered over the uploaded document; user drags to select the area to keep.
   - A toggle chooses scope: one page vs. all pages at once (page copy explicitly describes this toggle; marketed as a time-saver for scanned/multi-page files).
   - A confirm control (described as a check mark) applies the selection.
   - Supporting page sections describe precision/fast/accurate trimming, quality/layout retention, and suitability for scanned documents (shadow/edge cleanup).
4. **Processing state.** Not observed (no upload performed). Page implies fast in-browser/in-cloud handling but gives no explicit cancellable progress UI in the fetched markup.
5. **Result screen.** Instructions (paraphrased): click "Finish" to download the cropped PDF, or continue editing with the broader tool set (page mentions dozens of further tools). Post-crop navigation to edit, sign, compress, or convert without leaving the workspace is advertised.
6. **Download behaviour.** NOT observed — no download executed (see Blockers). Page wording indicates a single cropped-PDF download via "Finish". Filename pattern, file size, ZIP-vs-single, and save dialog behaviour are unverified. No share/print/continue controls were reachable from the fetched landing markup.
7. **Reset / add-more / start-over.** Not reachable from fetched markup without uploading. Expected pattern (unverified): re-upload / new file and continue-to-other-tools links. Recorded as blocked, not as fact.
8. **Errors / limits.** Explicit limits (page counts, MB caps, daily free-use caps, login walls) were not present in the fetched landing content. Page claims free use without sign-up and automatic file deletion after about an hour, TLS/GDPR/ISO handling (paraphrased). Whether cropping is truly free past the first file, or gated by account/paywall after upload, is unverified.

## Control inventory

### Competitor (Smallpdf /crop-pdf — from fetched markup only)

| Control | Type | Default / options | What happens (observed or page-described) |
| --- | --- | --- | --- |
| Choose Files | button / file picker trigger | — | Opens file picker; page also accepts drag-drop |
| Drop zone ("or drop files here") | drop target | accepts PDF, DOC, XLS, PPT, PNG, JPG per page text | Uploads dropped file(s) |
| Scope toggle (one page vs all pages) | toggle/switch (described in how-to) | per page copy: single vs whole document | Applies crop box to current page only or every page |
| Canvas drag selection | pointer drag on page render | free rectangle | Defines area to keep |
| Confirm selection (check mark) | button | — | Commits the drawn crop box (per how-to) |
| Finish | button | — | Produces/downloads cropped PDF; entry to further tools |
| Continue to other tools (edit/sign/compress/convert) | links | — | Moves result into another tool (advertised, not verified) |
| Mobile-app promo / Get app | link | — | Opens mobile app listing |
| Language selector, footer nav, pricing/teams/login links | links | — | Site navigation; not part of crop flow |

Validation / disabled states on the competitor workspace could not be verified without upload.

### Ours (Scribbleminds — from rendered HTML + source)

Public (`/pdf-tools/crop-pdf-pages/`) and app (`/app/crop-pdf-pages/`) share `PdfWorkspace mode="crop"`; app route uses the studio layout, public route the stacked editor layout.

| Control | Type | Default / options | What happens |
| --- | --- | --- | --- |
| Choose PDF | button + hidden `input[type=file]` (`accept=".pdf,application/pdf"`, single file) | enabled on load | Opens picker; same handler as drop |
| Drop zone ("or drop a PDF here") | drop target | single PDF | `chooseFiles()` validates and opens |
| Clear selection | button (hidden until files exist) | hidden | Clears files, previews, results; focuses Choose |
| Select all / Clear (app studio: "Select all" + "Clear"; public/grid: "Select all" + "Clear page selection") | buttons | disabled states update with selection | Checks/unchecks all page checkboxes |
| Page list (`ol[data-list]`) with per-page checkbox | checkbox list + thumbnail | app-mode crop defaults ALL pages checked on open; public route default unchecked (code: `checked: appMode && mode==='crop'`) | Selects which pages receive the crop; announces "N of M pages selected" |
| Preview page (studio: thumbnail buttons in left rail; public: "Preview" per row) | buttons | — | Jumps central canvas preview to that page |
| Previous / Next page; Page number input; page count | nav buttons + number input | starts page 1 | Moves preview; input is typed page jump |
| Zoom out / Zoom in; zoom label | buttons + live % | 100%, steps of 25, range 50–250% (`page-preview.ts`) | Re-renders preview canvas |
| Preview status line | status text | e.g. file name · page count, "Opening PDF…", "Processing…" | Announces load/process state |
| Apply crop to: Selected page(s) / All pages (app studio only) | radio pair | auto-synced: shows "all" when every page checked, else "selected" | "All" checks every page; switching back to "Selected" narrows to current preview page only |
| Trim margins (%) — Top / Right / Bottom / Left (app) ; Crop margins (public) | 4× `input[type=number]`, min 0, max 95, `step="any"`, default 0, decimals allowed | % of each page's visible width/height | Live-updates dashed crop guide (`updateCrop`); clears prior results on input |
| Crop guide overlay: dashed mask + dimmed shade (app adds shade clip element) | visual overlay, pointer-draggable | hidden until margins valid (and, on public route, until viewed page is checked and at least one margin > 0) | Shows kept area; draggable body + 8 resize handles (N/NE/E/SE/S/SW/W/NW) update the % inputs |
| Reset crop | button | — | Sets all four margins to 0 |
| Crop selected pages (primary run) | submit button | disabled until a PDF is open | Validates and runs `editPdf(...,'crop',...)`; status "Processing…", then "Your PDF is ready to download." |
| Upload again (app studio) | button | — | Re-opens picker to replace file |
| Downloads section → Download PDF link | anchor with `download` attr | filename `<stem>-cropped.pdf`; label shows filename + formatted size | Downloads result blob (object URL) |
| Share (beside download, when eligible ≤10 MB) | button | — | Opens recipient-only expiring-link dialog |
| Local processing & limits (details/summary) | disclosure | collapsed | Shows processing note + 6 limitation bullets |
| Status / Error regions | `role="status"` / `role="alert"` | empty by default | Announces validation and processing errors |

Validation (ours, from `edit-pdf.ts` + `workspace.ts`): non-PDF/empty/>20 MB file rejected; >100 pages rejected; encrypted PDF rejected with unlock guidance; zero pages checked → "Select at least one page to continue."; all margins 0 → "Enter a crop margin greater than 0%."; any margin outside 0–95 or top+bottom>95 / left+right>95 → "Enter margins from 0 to 95%. Leave at least 5% of the width and height." Guide clamps handle input to 0.1% rounding and silently clamps typed values 0–95 for display.

## Download behaviour

- Competitor: not observed (no upload, no download click). Page copy points to a "Finish → download" step; filename/format/size/prompts unverified.
- Ours (code-verified, not click-verified this session): single-file PDF download, filename `<original-stem>-cropped.pdf` (e.g. fixture would yield `sample-2page-cropped.pdf`), MIME `application/pdf`, plus human-readable size next to the link. No ZIP (single artifact). Optional Share button when `canShareResult` (≤10 MB path). No print control in crop mode (print exists only in viewer mode). No observed download because no browser upload was possible; filename/size rows above are from code, not from a clicked download.

## Errors / limits

- Competitor: no explicit numeric limits found in fetched landing content; only qualitative claims (free, no signup, auto-delete ~1 h). Post-upload caps/paywalls unverified — recorded as blocked.
- Ours (from `limits.ts` + definition copy): one PDF only ("Choose one PDF." if several picked); ≤20 MB input; ≤100 pages; unlocked PDFs only; output ≤80 MB; hidden content outside the crop frame is retained in the file (CropBox-only crop, not redaction); bookmarks/forms/signatures may not carry over; combined accounting (50 MB total) applies to multi-file modes only.

## Our current workflow, step by step

1. **Landing.** Public page headline + subhead, Choose PDF / drop zone, trust bullets, feature cards, 4-step how-to, FAQs, related tools, limits list. App page shows the same workspace chrome with left rail.
2. **Upload.** Pick or drop one PDF → "Opening PDF…" → page rows + thumbnails render, central preview shows page 1, status shows `name · N pages`. In app mode every page starts checked; on public all start unchecked.
3. **Configure.** Tick pages (or Select all), page through preview with zoom 50–250%, choose scope radio (app only), type margin % and/or drag the dashed box/handles. Guide tracks inputs live.
4. **Processing.** Click "Crop selected pages" → controls disable, "Processing…" → pdf-lib shrinks each checked page's CropBox by the margin %, rotation-aware (0/90/180/270 mapping), same margins applied to every checked page.
5. **Result.** "Your PDF is ready to download." + Downloads list with `Download PDF` (+ size) and conditional Share. New edits/inputs clear the result. Upload again / Clear selection resets.
6. **Reset/add-more.** Reset crop (margins only); Clear selection (full reset); Upload again (replace file); header reset control (app shell) also zeroes margins. No multi-file add (single-PDF tool by design).

## Gap analysis

P0 (missing/broken):
1. No interactive verification this session — upload→crop→download untested in a real browser for this tool; ship-gating risk if no other audit covers it.
2. Drag handles are pointer-only (`aria-hidden="true"`, no keyboard equivalent) — keyboard-only users cannot perform the signature drag-to-crop interaction; typed inputs are the only path.
3. Same margins forced on every checked page — no per-page margins; mixed-trim jobs (e.g. page 1 needs 10% top, page 2 needs 30%) require multiple passes.

P1 (usability):
4. Scope radios auto-rewrite themselves on every selection change, and switching back to "Selected page(s)" collapses the selection to the current page only — surprising/destructive; users ticking a careful subset see the radios flip without touching them.
5. Public vs app mask-visibility rules differ (public hides guide unless viewed page is checked and some margin > 0; app shows it whenever margins are valid) — same tool behaves differently by route, confusing for guide QA and docs.
6. Competitor accepts office/image inputs into the crop flow; ours accepts PDF only — pasted scans saved as JPG/PNG/DOCX must be converted first (mitigated by Images-to-PDF link, but an extra trip).
7. No numeric readout of resulting kept-area size (points/px or %) on the canvas; users must mentally sum margins.
8. Error for over-constrained margins appears only at submit; inputs allow typing top+bottom > 95 with no inline warning and the guide just hides.
9. No "apply to all" confirmation preview count ("will crop N pages by T/R/B/L%") before the destructive-feeling run.

P2 (polish):
10. Zoom is ±25 steps with buttons only, no slider/fit-width; tight inspection on dense scans is coarse.
11. Thumbnail rail shows generic `P.N` badges until async render resolves; failure leaves text fallback with no retry affordance.
12. Result label shows size but not page count or applied margins; returning users can't confirm what was applied without re-opening.
13. No preset chips (e.g. "Trim 5% all sides", "Trim 10% margins") for the common whitespace-cleanup case competitor markets for scans.

## Intern-ready implementation spec (original wording — do not copy competitor text)

Build/keep three states on `/app/crop-pdf-pages/` (mirror on public route with stacked layout):

1. **Empty state.** Drop zone + "Choose PDF" focused, formats note ("One PDF, up to 20 MB and 100 pages."), limits disclosure collapsed. Primary run disabled.
2. **Ready state (file open).** Left: page checklist with thumbnails, "Select all" / "Clear". Center: page canvas with dashed kept-area guide + dimmed outside shade, floating prev/page-number/next + zoom 50–250%. Right sidebar: "Apply crop to" radios, "Trim margins (%)" four decimal inputs (Top/Right/Bottom/Left, 0–95), "Reset crop", primary "Crop selected pages", "Upload again", live status + error regions, Downloads hidden.
3. **Done state.** Status "Your PDF is ready to download.", Downloads list with one row: "Download PDF <filename> · <size>" + optional Share. Any margin/selection/file change returns to Ready and clears Downloads.

Behaviour details:
- Keep single-PDF, browser-local processing; never upload bytes except via explicit Share dialog.
- Keep CropBox semantics: shrinking the visible area only; surface the existing caution that hidden content stays in the file and must not be trusted for redaction.
- Keep rotation-aware math and decimal %; clamp display 0–95, require ≥5% kept in each axis, require at least one margin > 0 and ≥1 page checked.
- Add: (a) keyboard-operable margin editing is already present — add arrow-key stepping on focused inputs (native) and document it; make drag handles at minimum focusable with arrow-key equivalents (1% steps, Shift+arrows 5%) and an accessible name per handle; (b) inline margin-sum warning when top+bottom or left+right exceeds 95 ("Keeps less than 5% — reduce a margin."); (c) pre-run summary line ("Will crop N page(s) by T% top, R% right, B% bottom, L% left."); (d) sticky result summary recording applied margins + page count.
- Scope radios must never destroy selection silently: changing to "Selected page(s)" when all are checked should keep all checked and just move focus to the page list, with status "All N pages still selected — uncheck pages to narrow." Only narrow on explicit user uncheck.
- Unify guide-visibility rule across routes: show guide whenever margins are valid AND the viewed page is checked AND some margin > 0; otherwise show hint text stating why ("Check this page to preview its crop guide." / "Enter a margin above 0% to preview.").
- Responsive: ≥1024 px three-column studio; 768–1023 px rail above canvas, sidebar below canvas; <768 px single column, canvas min-height ~240 px, margin grid 2×2, floating toolbar wraps without covering page content. Touch drag on mask must work with `touch-action: none` on handles and not hijack page scroll outside the mask.
- Keyboard/a11y: full flow operable by keyboard (picker → list checkboxes → margin inputs → run → download link); `role="status"`/`role="alert"` live regions; visible focus on thumbs, handles (once focusable), radios, run; number inputs labelled "Top (%)" etc.; canvas region labelled "Scrollable PDF preview"; Esc closes Share dialog and returns focus to Share button.
- Edge cases: 1-page PDF (scope radios hidden or disabled with note); encrypted PDF (unlock guidance + link to Unlock PDF); >100 pages / >20 MB (size/page error before render); 95/95 opposed pairs (reject with inline + submit error); decimal inputs ("12.5"); rotated source pages (margins follow displayed orientation); replacing file mid-draft resets margins + results; abort during long save leaves prior state intact.

Copy (original, suggested): title "Crop PDF Pages"; empty hint "Choose or drop a PDF here."; sidebar heading "Trim margins (%)"; help "Drag the box handles on the page or enter percentages."; run "Crop selected pages"; done "Your PDF is ready to download."; scope labels "Selected page(s)" / "All pages".

## Acceptance checklist

- [ ] Guest can open app + public routes, upload `.scratch/sample-2page.pdf`, see 2 checked (app) / unchecked-then-checkable (public) pages and page-1 preview.
- [ ] Typing margins updates the dashed guide live; dragging handles/mask updates the four inputs to 0.1% precision.
- [ ] Zoom 50–250% in 25 steps; prev/next + page-number jump work; status announces selection counts.
- [ ] Scope "All pages" checks all; returning to "Selected page(s)" does not silently drop pages (warns/keeps).
- [ ] Submit with no pages checked and with all-zero margins shows the two distinct errors above.
- [ ] Opposed sums >95 blocked inline and at submit; typed values outside 0–95 rejected.
- [ ] Run on the 2-page fixture downloads exactly one PDF named `sample-2page-cropped.pdf` with visibly trimmed checked pages and untouched unchecked pages.
- [ ] Hidden content outside the frame remains in the file (spot-check by expanding CropBox); caution text visible near limits.
- [ ] Keyboard-only path (Tab → inputs → run → download) succeeds; handles operable via arrows once implemented.
- [ ] Mobile 360 px: no horizontal scroll, toolbar wraps, mask draggable without trapping page scroll.
- [ ] Encrypted, >20 MB, and >100-page PDFs each show the correct guidance error and never enable run.

## Evidence and blockers

- Screenshots taken: **0**. No screenshots captured — the in-app browser is not attached in this subagent session, so landing/workspace/processing/result screens could not be photographed. Target paths (unused, directory created): `.scratch/workflow-audits/crop-pdf-pages/01-competitor-landing.png`, `02-ours-public-landing.png`, `03-ours-app-empty.png`, `04-ours-workspace.png`, `05-ours-result.png`.
- Competitor download observed: **no**. No file uploaded, no workspace reached, no Download/Finish clicked, no filename/size recorded. Download step above is page-copy inference only.
- Blockers: (1) `browser.not_attached` — all interactive steps (upload to smallpdf.com/crop-pdf and to both Scribbleminds routes, control clicks, download observation) were impossible; (2) consequently competitor configure/processing/result/error/limit behaviour past the landing page is unverified and must be treated as such; (3) our download/filename evidence is code-derived (`edit-pdf.ts` suffix `-cropped.pdf`, `showResults` label), not click-observed.
- Evidence that WAS verified: competitor landing content via `webfetch` of `https://smallpdf.com/crop-pdf`; our public + app routes via HTTP 200 + `webfetch`/curl of rendered markup; crop math/validation via `src/tools/pdf/edit-pdf.ts` (CropBox shrink, rotation map, margin guards, `-cropped.pdf` naming); overlay/drag via `src/tools/pdf/crop-handles.ts` + `PdfWorkspace.astro`; zoom bounds via `src/tools/pdf/page-preview.ts` (50–250%); limits via `src/tools/pdf/limits.ts`; fixture `.scratch/sample-2page.pdf` confirmed 2 pages.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
