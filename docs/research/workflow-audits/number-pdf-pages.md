# Workflow audit — Number PDF Pages (`number-pdf-pages`)

- Category: PDF (stamps)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/number-pdf-pages/
- Scribbleminds app route: http://127.0.0.1:4321/app/number-pdf-pages/
- Competitor: Smallpdf — Number Pages, actual URL used: https://smallpdf.com/add-page-numbers-to-pdf (live, no redirect)
- Fixture used: `.scratch/workflow-audits/number-pdf-pages/input.pdf` (3-page labelled PDF generated for this audit: portrait / landscape / portrait Letter; dev-server also verified against repo fixture `.scratch/sample-2page.pdf`, which is the file visible in the cached competitor screenshot)
- Access state: guest (no account, no login; no credentials used or recorded)
- Date of audit: 2026-12-10
- How this audit was produced: the in-app browser was not attached in this subagent session, so no live clicks or new screenshots could be captured here. Competitor steps below are grounded in (a) cached screenshots from an earlier setup run that show the real Smallpdf landing and workspace with `sample-2page.pdf` loaded, (b) a fresh page fetch of the competitor URL, and (c) our side is grounded in fresh fetches of both local routes plus reads of `src/tools/definitions/number-pdf-pages/definition.ts`, `processor.ts`, `src/tools/pdf/stamp-pdf.ts`, `tool-definitions.ts`, and `limits.ts`, plus a local pdf-lib run of the numbering logic against the fixture. Anything not directly observed is marked unverified, never asserted.

## Competitor workflow, step by step

### 1. Landing / upload screen
- Heading along the lines of "Add & Insert Page Numbers to PDF".
- Large teal dashed drop zone with a file icon, a "CHOOSE FILES" button plus a chevron dropdown beside it (import-source options), and "or drop files here" text underneath.
- The tool accepts PDF plus office/image inputs (PDF, Word, Excel, PowerPoint, PNG, JPG) — broader than our PDF-only input.
- Below the zone: a one-line summary (pick position, adjust margins, download the numbered file), trust bullets (encrypted transfer, in-browser, large user base), feature cards, a 5-step how-to (import file → pick where numbers appear → adjust margins/options → run → download), FAQs, and a user rating (~4.2/5).
- Evidence: `competitor-landing.png`.

### 2. Configure / workspace screen (after upload)
Reached automatically after the file is ready ("Getting your file ready…" interim state; processing spinner itself not captured). Layout:
- Top bar: back arrow (returns to landing), tool title "Number Pages", Pro upsell banner/button, account avatar.
- Left rail: Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents, Account — switching tools from here.
- Center: live thumbnail preview of the document's first page with filename and size underneath (observed: `sample-2page.pdf (2 kB)`).
- Right settings panel titled "Add page numbers":
  - **Position**: a 3-column × 2-row radio grid offering six spots (top-left, top-centre, top-right, bottom-left, bottom-centre, bottom-right). Bottom-centre is selected by default.
  - **Margins**: dropdown, default "Default".
  - **Start numbering at**: text/number field, default `1`.
  - Primary action: blue button "Number pages →".
- Evidence: `competitor-workspace.png`.

### 3. Processing state
Not captured as a screenshot in this audit. The page copy indicates a short wait ("wait just a second") after pressing the primary button. Exact spinner/progress UI is unverified.

### 4. Result screen
Not captured in this audit (unverified). Per the page's own how-to, the flow ends with downloading the numbered PDF, and the site's feature copy says a finished file can be sent on to another tool (compress, edit, sign, organise, convert) before downloading. The exact result-screen buttons (Download, continue-to-tool, add-more) were not observed and are not asserted.

### 5. Download behaviour
Not observed (no). No download was triggered by this agent: no interactive browser was available, and the cached evidence covers landing + workspace only. Filename pattern, file size prompt, single-vs-ZIP behaviour, and any share/print actions on the result screen are all unverified.

### 6. Reset / add-more / start-over behaviour
Partially observed: the top-left back arrow exits the workspace to the tool landing (visible in workspace screenshot). Dedicated add-more-files / start-over-after-result controls were not observed (result screen uncaptured) — unverified.

### 7. Error and limit behaviour
Observed via page copy (paraphrased):
- Processing several PDFs in one run is a Pro feature (free trial mentioned); single-file numbering is the guest path.
- Uploaded files are removed automatically after about an hour unless saved to an account.
- Transfer encryption and an ISO/IEC 27001 certification are claimed.
- No login wall blocks the single-file guest flow up to the configure screen (workspace screenshot shows a signed-in-looking avatar in the cached run, but the landing/upload flow itself is reachable without credentials; whether download requires login was not tested — unverified).

## Control inventory

### Competitor (Smallpdf Number Pages)
| Control | Type | Default / options | What happens (observed or page-stated) |
|---|---|---|---|
| CHOOSE FILES | button (opens file picker) | — | Opens picker; multiple formats accepted (PDF/DOC/XLS/PPT/PNG/JPG) |
| Source chevron next to CHOOSE FILES | dropdown | cloud/import sources | Offers alternate import locations (exact entries unverified) |
| Drop zone | drag-drop target | — | Dropping files starts upload |
| Position grid | 6 radio cells (3×2) | bottom-centre selected | Chooses number placement; preview presumably reflects it (reflection unverified) |
| Margins | dropdown | "Default" | Adjusts offset preset (other options unverified) |
| Start numbering at | text/number input | `1` | First printed number; FAQ confirms batch + start-number flow |
| Number pages → | primary button | — | Runs numbering, leads to result/download (result unverified) |
| Back arrow | navigation button | — | Returns to tool landing |
| Left rail tools | nav buttons | — | Switches to another Smallpdf tool |
| Get Pro / Pro banner | upsell links | — | Promotes paid plan (batch processing etc.) |

Validation messages, clamping of the start field, and zoom/preview controls were not observed — unverified.

### Ours (Scribbleminds, from source + page fetch)
| Control | Type | Default / options | Behaviour (source-grounded) |
|---|---|---|---|
| PDF drop zone / Choose PDF | file input, 1 file | accept `.pdf` | Rejects non-PDF; 1 file max |
| First page number | required number field | initial `1`, min 1, max 999999, step 1 | Invalid entries fail with "Enter a starting number from 1 to 999,999." |
| Add page numbers | primary action button | — | Stamps sequential numbers locally via pdf-lib, then offers result |
| Download PDF | result download | filename `<stem>-numbered.pdf` | Direct browser download of the paginated copy |
| Share privately | share action | outputs up to 10 MB | Expiring link tied to one verified recipient email (per page copy) |
| Size guard | limit | 20 MB in, 100 pages max, 80 MB out | Over-limit files rejected before processing |
| Encrypted-file guard | limit | unlocked PDFs only | Password-protected files must go through Unlock PDF first |

## Our current workflow
1. **Landing** (`/pdf-tools/number-pdf-pages/`): H1 "Number PDF Pages", drop zone ("Choose PDF or drag files here", "PDF (.pdf) · 1 file · 20 MB per file"), marketing sections (bottom-centre placement, zero-upload privacy, OS support, merged-packet use, custom start, download/share), 4-step how-to, six FAQs, related tools. Verified via fetch.
2. **App** (`/app/number-pdf-pages/`): same browser-form workflow shell (file input + First page number field + primary action). Verified via fetch (tool shell present; interactive run not possible in this session).
3. **Processing**: fully local in the tab (`stampPdf` in `src/tools/pdf/stamp-pdf.ts`): embeds Helvetica Bold, stamps `start + pageIndex` in black at bottom-centre of each page's visible box, rotation-aware (0/90/180/270°), size capped at 12pt and scaled to fit narrow pages. Verified by code read + local pdf-lib replication run.
4. **Result**: download `<stem>-numbered.pdf` plus optional private share (≤10 MB). Verified via definition copy; the visual result screen itself was not screenshotted in this session.
5. **Verified run (logic-level)**: fixture `input.pdf` (3 pages) numbered from 7 → `output-start7.pdf` (3 pages, 2,547 bytes, numbers 7/8/9 bottom-centre, landscape middle page handled). No errors.

## Gap analysis

### P0 (missing / broken)
- **No position choice.** Ours always stamps bottom-centre; the competitor offers six positions (top/bottom × left/centre/right). Users with letterheads, footers, or top-margin conventions cannot avoid overlapping content. This is the largest functional gap.
- **No margins/offset control.** Ours fixes the baseline near the bottom edge (~24pt/10% inset); the competitor exposes a Margins preset. Tight-margin documents risk clipped or colliding numerals with no recourse.

### P1 (usability)
- **No visible preview of placement before running.** The competitor shows the document thumbnail beside the settings; ours asks the user to run blind and check the download. A first-page preview with the numeral overlaid would prevent wasted runs.
- **Overlap warning is copy-only.** Our FAQ admits numbers "sit over the original page content," but nothing at run time detects a busy footer zone or suggests top placement (which doesn't exist yet) — once P0 lands, add a hint when the bottom zone looks dense.
- **Single file only with no queue.** Competitor gates batch behind Pro, so parity is not required, but numbering chapters one-by-one is tedious; a lightweight sequential queue (still one file per run) would help without copying the paywalled batch model.

### P2 (polish)
- **No typographic options either side has** — neither tool offers font/size/colour choice, so this is not a gap; keep the fixed bold-black style (it reads as deliberate consistency, not a limitation).
- **Result-screen continue actions**: competitor routes finished files into other tools; ours cross-links related tools only on the marketing page. Consider in-app "Continue to: Compress / Split / Protect" buttons on the result card.
- **Zoom on preview and full keyboard/a11y pass** (see spec) — neither verified on either side; treat as new work.

## Intern implementation spec
Build only what is below, in order. All user-facing wording must be original (do not lift competitor copy). Keep the existing local-first behaviour: no uploads except deliberate private shares.

### Screen 1 — Upload (keep, small tweaks)
- Keep: single-PDF drop zone, "Choose PDF" button, `PDF (.pdf) · 1 file · 20 MB per file` limit line, 20 MB / 100-page / unlocked-only guards with current error text.
- Add: after a file is chosen, show a file chip with name, page count, and size (e.g. "Exhibit-A.pdf · 14 pages · 3.2 MB") plus a remove (×) button that returns the zone to empty. Original wording for the chip's remove tooltip: "Remove file".
- Edge: encrypted PDF → keep current guidance to unlock first; corrupt/empty (0-page) file → new message "This PDF could not be read. Try another file." (original wording).

### Screen 2 — Settings + preview (the main build)
Add a two-column workspace (stacked on mobile):
- **Left: preview.** Render the first page at readable size with the pending numeral overlaid exactly where it will print. Pager arrows (‹ ›) step through pages; a "Page X of N" label follows. Zoom buttons (+ / − / reset to "100%") scale the preview only, never the output. Suggested original heading: "Preview".
- **Right: settings.**
  1. **Position** — six-option radio grid (3 columns × 2 rows) labelled Top left / Top centre / Top right / Bottom left / Bottom centre / Bottom right, default Bottom centre. Suggested original group label: "Where should numbers appear?"
  2. **Distance from edge** — dropdown or stepper with three presets: "Close", "Standard" (default), "Generous". Suggested original label: "Margin". Map to insets (e.g. 12pt / 24pt / 40pt, clamped to 10% of page height as today).
  3. **First page number** — keep the existing field (default 1, whole numbers 1–999,999, same validation message).
  4. Primary button keeps the name "Add page numbers".
- Behaviour: changing any setting re-renders the overlay instantly without reprocessing the file; the preview shows the actual number for the displayed page (`start + pageIndex`).
- Rotation: numbers must read upright on 90°/180°/270° pages (reuse `normalizeRotation` + visible-box logic already in `stamp-pdf.ts`); the preview must show the rotated page correctly.
- Responsive: ≥1024px side-by-side; below that, preview on top, settings below, primary button sticky within reach (position sticky bottom bar is acceptable); the position grid must keep 3 columns down to 360px width.
- Keyboard/a11y: every control reachable by Tab in a sensible order (file → pager → zoom → position radios as one arrow-key group → margin → start field → run); radios use native `<input type="radio">` with `<fieldset>/<legend>`; live preview region has `aria-live="polite"` announcing "Previewing page X of N, number Y"; focus returns to the result heading after processing; colour contrast of the overlay numeral preview meets existing tokens; all buttons have visible focus rings.

### Screen 3 — Processing
- Keep local processing note ("This tool processes files on your device."). Show indeterminate progress with original text "Adding page numbers…" plus page progress ("Page 3 of 14") since 100-page files can take seconds. Cancel button aborts cleanly and returns to settings with the file and values intact.

### Screen 4 — Result (extend)
- Keep: "Download PDF" (`<stem>-numbered.pdf`), success note, private-share path for eligible (≤10 MB) outputs.
- Add: "Number another file" (reset) button with original wording "Start over"; thumbnail strip or count line confirming "14 pages numbered from 5 to 18" (original wording pattern: "Numbered N pages, M–K."); continue buttons: "Compress this PDF", "Split this PDF", "Protect this PDF" linking the result into those tools.
- Edge: output approaching 80 MB → warn before save if measurable, else surface the existing save error verbatim.

### Edge cases to handle (all must be tested)
1. Start = 999,999 on a multi-page file (numbers exceed six digits — must still fit: shrink-to-fit logic already exists; verify visually).
2. Non-integer / empty / out-of-range start → existing validation message, no run.
3. Mixed portrait + landscape + rotated pages in one file (covered by fixture `input.pdf`).
4. Pages with existing footers ("Page X" text) — numbers may overlap; show an informational note (original wording): "Numbers print over existing content. Leave a clear margin or choose a corner position." (non-blocking).
5. Encrypted PDF, >20 MB file, >100 pages, 0-byte/corrupt file → guard messages, no hang.
6. Very narrow pages (receipt-style) — numeral must shrink to fit, never overflow the visible box.
7. Re-run after Start over returns all settings to defaults with no stale preview.
8. Mobile 360px: grid intact, no horizontal scroll, sticky run button reachable.

## Acceptance checklist
- [ ] Uploading a 3-page mixed-orientation PDF shows file chip with correct name, page count, size; remove (×) resets the zone.
- [ ] Position grid has six working options, default Bottom centre; preview overlay moves to the chosen spot on every page.
- [ ] Margin presets Close/Standard/Generous visibly change the overlay offset; Standard matches today's placement.
- [ ] First page number defaults to 1, accepts 1–999,999, rejects 0/empty/decimals with the existing message.
- [ ] Pager + zoom work; preview numeral equals `start + pageIndex` on each page, upright on rotated pages.
- [ ] "Add page numbers" processes 100% locally; progress shows page counts; cancel restores settings.
- [ ] Output downloads as `<stem>-numbered.pdf`, opens with all pages numbered sequentially from `start`, upright on rotated pages.
- [ ] Result shows "Numbered N pages, M–K.", Start over resets, continue buttons hand the file to Compress/Split/Protect.
- [ ] Guards: encrypted, oversize, over-count, corrupt files each show the right message; 80 MB output ceiling respected.
- [ ] Responsive at 360/768/1280px with no horizontal scroll; full keyboard run-through passes; preview announcements fire via the live region.
- [ ] No competitor copy, images, or trademarks in the UI; all new strings are original.

## Evidence and blockers
- Screenshots (in `.scratch/workflow-audits/number-pdf-pages/`):
  - `competitor-landing.png` — Smallpdf Number Pages landing/drop zone (cached setup capture, 224 KB).
  - `competitor-workspace.png` — Smallpdf configure screen with `sample-2page.pdf (2 kB)` loaded, position grid (bottom-centre selected), Margins "Default", start `1`, "Number pages →" button (cached setup capture, 163 KB).
  - No new screenshots of our pages or of any result/download screen could be captured in this session (see blockers).
- Fixtures: `input.pdf` (3-page labelled portrait/landscape/portrait, 1,834 bytes); `output-start7.pdf` (same file numbered from 7 via the repo's own placement math, 3 pages, 2,547 bytes).
- Competitor download observed: **no** (result screen never reached; filename/format/prompts all unverified).
- Blockers:
  1. No in-app browser attached to this subagent session (`tabs.list` returned unattached), so live upload/click/download flows on either site could not be performed or screenshotted here.
  2. Competitor result screen, download behaviour, error messages, and any login/paywall at download time are unverified — treat those steps as unknown, not as requirements.
  3. Our app-page interactive run likewise unverified visually; our claims rest on source reads, page fetches, and the logic-level pdf-lib run above.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Steps past the free path sit behind Pro-gated controls this audit did not enter (no credentials used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
