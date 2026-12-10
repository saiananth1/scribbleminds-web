# Workflow audit — rotate-pdf-pages (Rotate PDF Pages, PDF)

- Slug: `rotate-pdf-pages`
- Category: PDF (page tools)
- Scribbleminds public route: `/pdf-tools/rotate-pdf-pages/` (verified live, HTTP 200)
- Scribbleminds app route: `/app/rotate-pdf-pages/` (verified live, HTTP 200)
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/rotate-pdf` (resolves directly, no redirect needed)
- Fixture used: `.scratch/sample-2page.pdf` (2 pages, 2,288 bytes; meets the >=2-page requirement, no fixture generation needed)
- Access state: guest on both sites (no login, no payment, no credentials used)
- Date of audit: 2026-12-10 (UTC)
- Browser method note: the in-app T3 browser was not attached to this session, so the audit was performed with headless Playwright (Chromium) screenshots plus `webfetch`/code inspection instead of the attached-browser flow. All screenshots below were captured that way.

## Competitor workflow, step by step (Smallpdf rotate-pdf, guest)

1. **Landing screen** (`07-competitor-landing.png`). Top nav (logo, Tools, Compress, Convert, Merge, Edit, Sign, AI PDF, Pricing, Log In, Get Pro). Breadcrumb Home › Rotate PDF. Large heading "Rotate PDF". Big purple dropzone with file-type illustration, a "CHOOSE FILES" button with a source-expander chevron, and "or drop files here" hint. Below: one-line description (fix misaligned pages, single or whole document) plus three trust bullets (works on major OSes, user-count claim, compliance/certification claims). Further sections: feature cards (any device, one page or whole file, layout preserved, tool count, secure processing, download corrected copy), numbered how-to (import → rotate icons → Finish → optional further edits → download), FAQ accordion, blog cards, full tool index footer.
2. **Upload.** Clicking CHOOSE FILES opens the OS picker (bypassed in automation via `setInputFiles` on the single `input[type=file]`; page exposes exactly 1 file input). Accepts PDF plus image/Word/Excel/PowerPoint per the dropzone hint ("Add PDF, image, Word, Excel, and PowerPoint files"). After selecting `sample-2page.pdf`, the page navigates to `#r=organize-rotate` and renders the workspace (`08-competitor-workspace.png`).
3. **Configure/workspace screen** (`08-competitor-workspace.png`, `13-comp-hover-rotate.png`). Header shows back arrow + "Rotate", right side "Get Pro" / "Log In". Toolbar: "Add" dropdown, rotate-left / rotate-right icon buttons (apply to whole document), delete (trash) button, and a prominent blue "Finish →" button at top right. Left rail is the Smallpdf tool switcher (Compress, Convert, Organize highlighted, Edit, Sign, AI PDF, More, Documents, Account). Canvas: one card per page (both pages rendered with content thumbnails), each card showing a checkbox (top-left), a circular rotate-arrow overlay centered on the thumbnail, a "+" insert control between cards, a filename label (`sample-2page.pdf`) and page number under each card, plus a dashed "Add PDF, image, Word, Excel, and PowerPoint files" tile at the end. "Select all" checkbox at top-left of canvas; list/grid view toggles and a sort control at top-right. Rotating: per-page circular overlay turns that page; toolbar arrows turn all pages. (Per-page overlay click was visible in screenshots; the headless run hovered thumbnails but the overlay click target did not resolve to a bounding box, so an actual per-page rotation was not executed — see blockers.)
4. **Processing state.** Clicking "Finish" transitions to `#r=result&...&i=organize-rotate` with a short spinner ("Getting your file ready..." state seen in page text). No explicit progress bar percentage was captured; the transition took ~2–5 s for the 2-page file.
5. **Result screen** (`11-comp-after-finish.png`). Left: large preview of page 1 of the output. Right panel: green check + "Done", filename `sample-2page-rotated.pdf`, "3 KB · 2 pages". Primary blue "Download" button (with split-chevron for extra options), "Export As" dropdown, icon buttons for share / print / delete. "Or continue in" list: Compress, Merge, Annotate, Sign, Protect, "Show more". Bottom: "Start over" button. Clicking Download fired a real download AND opened a promo/feedback overlay (`16-comp-download-click.png`: "Work smarter with Pro for free" trial pitch + "Share your feedback" survey + Sign.com / mobile-app cards). The overlay appears to be a post-download upsell, not a blocker — the file still downloaded.
6. **Reset / add-more / start-over.** "Add" dropdown and dashed add-tile append more files; "Start over" returns to the workspace/landing flow; trash icon deletes. Continue-in tiles chain into other tools with the current result.

## Competitor download behaviour

- Observed: **yes** — free guest download with no login and no payment.
- Filename: `sample-2page-rotated.pdf` (original basename + `-rotated`).
- Format/size: PDF, 2,865 bytes for the unrotated test file (Finish clicked without applying rotation, so `/Rotate` is unset on both pages — verified with pypdf). This run validates the plumbing, not a turned page.
- Prompts: no filename prompt; browser download only. After the click, an upsell/survey overlay appears (Pro trial pitch, feedback question, Sign.com and mobile-app promos) with a close X. No auth wall blocked the download in this headless guest run; repeated/heavy use may hit Smallpdf's guest usage limits (not reached here).

## Competitor errors and limits

- Stated on page: supported inputs PDF/DOC/XLS/PPT/PNG/JPG; FAQ mentions file-size limits (exact quota not captured in this run).
- Not probed: encrypted PDFs, >100-page files, oversized uploads, AVIF/WebP inputs. No error states were triggered (fixture is a small clean PDF). Quota/paywall behaviour beyond one file is unverified — treat as blocked/unknown, not as a requirement.

## Competitor control inventory

| Control | Type | Default / options | What happens | Validation |
|---|---|---|---|---|
| CHOOSE FILES | button + hidden file input | — | Opens picker; `input[type=file]` present (1) | Accepts PDF/image/Office per hint |
| Dropzone | drag-drop target | — | Drop files to upload | Not tested with drag in headless run |
| Add (dropdown) | button + menu | — | Append more files | Menu items not enumerated |
| Rotate-left / rotate-right (toolbar) | icon buttons | — | Turn all pages 90° CCW/CW | Not clicked (would change fixture; overlay path blocked, see below) |
| Per-page circular arrow overlay | in-thumbnail button | — | Turn that page 90° | Visible; headless click did not resolve — unverified |
| Per-page checkbox | checkbox | unchecked | Selects page for bulk ops | Counted 2 filename labels; toggle not exercised |
| Select all | checkbox | unchecked | Selects all pages | Present; not toggled |
| Delete (trash) | icon button | — | Removes file/pages | Not clicked |
| View toggle (list/grid), sort | icon buttons | grid active | Changes thumbnail layout | Not clicked |
| Finish → | primary button | — | Processes and goes to result (`#r=result`) | Verified |
| Download (split button + chevron) | primary button | — | Downloads output PDF | Verified, free |
| Export As | dropdown | — | Alternate export targets | Not opened |
| Share / Print / Delete | icon buttons | — | Share link, print, discard | Not clicked |
| Continue-in tiles (Compress, Merge, Annotate, Sign, Protect, Show more) | links | — | Chain result into another tool | Not followed |
| Start over | button | — | Restarts flow | Not clicked |
| Get Pro / Log In | buttons | — | Upsell / auth entry | Not clicked |
| Feedback survey / promo overlay | dialog | — | Post-download upsell, closable | Observed only |

## Our current workflow, step by step (Scribbleminds, guest)

Public landing (`01-ours-public-landing.png`): site header (Tools, Compress PDF, PDF Converter, Merge PDFs, PDF Viewer, Sign PDF, Guides, Shared files, Sign in), H1 "Rotate PDF Pages", blue dashed dropzone with "CHOOSE PDF" + "or drop a PDF here", "Choose or drop a PDF here." caption, marketing subtitle + three trust bullets (browser-local, per-page/batch 90° steps with preview, cross-platform), feature cards (turn selected left/right; private in-browser rotation; any device; limits + related tools; live preview + zoom + angle badges; save + share), 4-step how-to, FAQs (permanence, single-page, 180°, no upload, quality, forms/signatures), related-tool links.

App workspace (`/app/rotate-pdf-pages/`, `02-ours-app-landing.png` → `06-ours-app-result.png`):

1. **Upload.** "Choose PDF" button + "or drop a PDF here" dropzone; single-file picker (`[data-picker]`, accept `.pdf,application/pdf`). Uploading `sample-2page.pdf` renders 2 thumbnail cards with rendered page images, "sample-2page.pdf · 2 pages" status line, and "Page 1 ready." preview status. Toolbar: "Upload again", "Select all", "Clear page selection", "Rotate left", "Rotate right" (disabled until a page is checked), primary "Save rotations". Each card: rendered thumbnail, "Page N" checkbox, "Preview" button.
2. **Configure.** "Select all" checks both pages (`04-ours-app-selected.png`). "Rotate right" applies +90° to each checked page: status announces "Rotation updated. Save rotations to download the PDF.", thumbnails visibly turn, and each card gains a "+90°" angle badge (`05-ours-app-rotated.png`, `17-ours-rotated-closeup.png`, `06-ours-app-result.png`). Rotate buttons stay enabled while any page is checked; repeated clicks accumulate (90 → 180 → 270 → 0).
3. **Preview.** "Preview" per card opens the grid preview drawer (`[data-preview-drawer]`) with Previous/Next pager, page-number input, 50–250% zoom controls, "Close preview", scrollable stage, and live status text. Preview reflects the pending rotation immediately.
4. **Processing.** "Save rotations" runs locally (pdf-lib page-`/Rotate` update, no upload). No spinner timing was measured; for 2 pages it completes in ~1–2 s with "Your PDF is ready to download."
5. **Result.** "Downloads" section appears with one row: `sample-2page-rotated.pdf · 2.2 KB`, blue "Download PDF" link (blob URL + `download` attribute) and "Share privately" button (share dialog, eligible files only). Verified end-to-end: clicking the link downloads `sample-2page-rotated.pdf` (2,293 bytes), and pypdf confirms `/Rotate = 90` on both pages. Cards keep badges and checked state; "Upload again" / "Clear page selection" reset the flow. "Local processing & limits" disclosure lists: one PDF up to 20 MB / 100 pages, unlocked files only, output cap 80 MB.

## Gap analysis

**P0 (missing/broken — fix first):**
- None found for the core flow: upload → select → rotate → save → download all work as a guest, and the output rotation is verifiably written into the PDF.

**P1 (usability gaps vs competitor):**
1. Single-file only: no "add more files" — competitor accepts multiple PDFs/images/Office files and merges them into the rotate job; ours accepts one `.pdf` at a time (by design per limits, but the gap should be a conscious decision, not an accident).
2. No per-thumbnail one-click rotate: competitor turns a page with a single overlay button on the card; ours requires check-the-box THEN a separate toolbar click (two steps per page).
3. No whole-document affordance beyond Select-all + toolbar: competitor's toolbar arrows are always available; ours disables Rotate buttons with zero pages checked, with no hint text explaining why they are greyed out.
4. No post-result continue chain: competitor offers Compress/Merge/Annotate/Sign/Protect handoff; ours offers only Download + Share privately.
5. Filename collision handling: output is always `<base>-rotated.pdf`; competitor does the same, so parity is fine — but re-running overwrites nothing (blob URLs), which is correct yet unannounced.

**P2 (polish):**
- Toolbar rotate buttons give no pressed/animation feedback beyond the thumbnail turning; competitor's overlay spins the thumbnail in place.
- No keyboard shortcut for rotate (e.g. `R` / `Shift+R`); pager input exists but rotation is pointer-only.
- Angle badge (`+90°`) appears only after rotating; a `0°` / "upright" state label would make "no rotation yet" explicit.
- Preview drawer zoom range (50–250%) is stated in copy but the control limits were not boundary-tested in this audit.

## Intern implementation spec (original wording — build to this, no need to re-read Smallpdf)

**Goal:** keep the current local-first flow (it works), and close the P1 gaps with small, additive changes only. Do not add uploads, accounts, or file merging.

**States to build/keep:**
1. `empty`: dropzone + "Choose PDF" + hint "Choose or drop a PDF here." + limits line. Keep as-is.
2. `ready`: after parse, show "〈name〉 · 〈N〉 pages", N cards each with rendered thumbnail, checkbox ("Page N"), "Preview" button, and angle badge area (empty at 0°). Toolbar: Upload again | Select all | Clear page selection | Rotate left | Rotate right | Save rotations. Rotate buttons disabled when selection count is 0, with `aria-disabled` + tooltip "Select at least one page to rotate".
3. `rotated-pending`: after any rotate click, show per-card badge (`+90°`, `+180°`, `+270°`; hide at 360°/0°), announce via `role=status` "Rotation updated. Save rotations to download the PDF." Thumbnail CSS-transforms immediately; preview drawer (if open) re-renders at the new angle.
4. `done`: "Your PDF is ready to download." + Downloads section: one row per output with filename, human size, "Download PDF" (blob + `download` attr), "Share privately" (only when eligible). Keep "Upload again" and "Clear page selection" as the reset path.
5. `error`: invalid type / encrypted / over 20 MB / over 100 pages / output over 80 MB → message in `role=alert` + keep the previous good state (do not clear thumbnails on a failed re-upload).

**New/changed behaviour (P1 fixes):**
- Add a per-card rotate button: two small icon buttons on each thumbnail ("Turn left", "Turn right") that check the card (if unchecked) and apply ∓90° in one click. Keep the toolbar buttons as the bulk path. Both paths must update badges, status text, and preview identically.
- Keep single-PDF scope but say so at the dropzone: "One PDF per job — to combine files, use Merge PDFs first." (link to merge tool).
- Add continue links under Downloads: "Next: Compress PDF · Merge PDFs · Delete PDF Pages" (existing related slugs) as plain links, not auto-chaining.
- Announce selection count changes ("2 of 2 pages selected.") — already implemented via `updateSettings(true)`; keep and ensure it fires for per-card button clicks too.

**Responsive:**
- ≤640 px: cards become a single column; toolbar wraps (already flex-wrap); pager + zoom stack above the stage; Downloads row stacks filename above buttons. No horizontal scroll at 360 px width.

**Keyboard/accessibility:**
- All rotate/select/preview controls are native `<button>`/`<input type=checkbox>`; keep tab order: toolbar → cards (checkbox, turn-left, turn-right, preview) → pager → Save → Downloads.
- `aria-label`s: "Turn page N left", "Turn page N right", "Preview page N", "Download PDF 〈filename〉". Status uses `role=status`; errors use `role=alert`. Focus returns to the triggering card's checkbox after a per-card rotation so keyboard users don't lose place.
- Visible focus rings on all controls; rotate buttons convey disabled state by `disabled` + reduced opacity (keep, add tooltip text).

**Edge cases:**
- 1-page PDF: Select all == the single page; badges and save identical.
- 100-page PDF: list virtualises via existing scroll container; rotation applies per checked page; save stays under the 80 MB cap or surfaces the output-size error.
- Encrypted PDF: route to Unlock PDF with message "This PDF is locked. Unlock it first, then rotate." Do not attempt rotation.
- Non-PDF drop: "Please choose a PDF (.pdf) file." and keep prior state.
- Double rotate (180°): badge shows `+180°`; thumbnail renders upside-down flipped; saving writes `/Rotate 180`.
- Four rotates (360°): badge clears, thumbnail upright, save writes no-op (or normalised 0°) — must still produce a valid identical-orientation PDF.
- Re-upload mid-job: clears badges, results, and status (existing `clearDocument` path); confirm no blob-URL leaks.

**Copy (original, do not lift competitor text):** dropzone hint "Choose or drop a PDF here."; disabled-rotate tooltip "Select at least one page to rotate."; pending status "Rotation updated. Save rotations to download the PDF."; done heading "Your PDF is ready to download."; multi-file note "One PDF per job — to combine files, use Merge PDFs first."

## Acceptance checklist

- [ ] Upload 2-page fixture as guest: 2 cards render, status shows "〈name〉 · 2 pages".
- [ ] With nothing checked, Rotate left/right are disabled with the "Select at least one page" hint.
- [ ] Select all → Rotate right once → both cards show `+90°`, thumbnails turn, status announces the pending-save message.
- [ ] Save rotations → Downloads row `〈base〉-rotated.pdf` appears; clicking Download PDF saves a PDF whose pages both carry `/Rotate 90` (verify with pypdf or a reader).
- [ ] Rotate twice → `+180°`; four times → badge clears and output orientation matches input.
- [ ] Per-card turn buttons (new): one click on an unchecked card checks + rotates it and announces correctly.
- [ ] Preview button opens drawer with pager + zoom; preview matches pending rotation; Close preview returns focus.
- [ ] Upload again / Clear page selection resets badges, results, and status without console errors.
- [ ] Encrypted PDF shows the unlock-first message; oversize/over-limit files show the `role=alert` error and preserve prior state.
- [ ] 360 px viewport: no horizontal scroll; toolbar and Downloads stack cleanly.
- [ ] Keyboard-only run (Tab → Space/Enter) completes select → rotate → save → download; focus is never lost.
- [ ] No network upload during rotate/save (DevTools: no file-bearing requests; processing is PDF.js + pdf-lib locally).

## Evidence and blockers

Screenshots (`.scratch/workflow-audits/rotate-pdf-pages/`, 16 PNGs):
- Ours: `01-ours-public-landing.png`, `02-ours-app-landing.png`, `03-ours-app-workspace.png`, `04-ours-app-selected.png`, `05-ours-app-rotated.png`, `06-ours-app-result.png`, `17-ours-rotated-closeup.png`.
- Competitor: `07-competitor-landing.png`, `08-competitor-workspace.png` (= `09`, `10`, `12` duplicates of the workspace state), `11-comp-after-finish.png` (result), `13-comp-hover-rotate.png` (hover state), `15-comp-result2.png`, `16-comp-download-click.png` (post-download upsell overlay).
- Downloads: `download-ours-sample-2page-rotated.pdf` (2,293 bytes, `/Rotate 90` both pages — verified), `download-competitor-sample-2page-rotated.pdf` (2,865 bytes, unrotated run — verifies plumbing only).

Blockers / unverified (do not treat as requirements):
- In-app T3 browser was not attached; automation ran via headless Playwright instead. In-app visual behaviour should be spot-checked when the desktop app is available.
- Competitor per-page overlay rotation was not executed (overlay click target did not resolve headlessly), so per-page rotation and its badge/undo behaviour on Smallpdf are unverified.
- Competitor error/limit paths (encrypted, oversized, >100 pages, guest quota exhaustion) were not probed; no credentials were used and no accounts created.
- Competitor download was free for this single small file; whether repeat/guest-quota use triggers a login/paywall later is unknown.
- Our zoom-boundary (50–250%), 100-page performance, and screen-reader announcements were asserted from code/copy, not measured in this run.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
