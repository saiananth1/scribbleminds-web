# Workflow audit — redact-pdf (Redact PDF, PDF)

- Slug: `redact-pdf`
- Category: PDF
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/redact-pdf/
- Scribbleminds app route: http://127.0.0.1:4321/app/redact-pdf/
- Competitor: Smallpdf — actual URL used: https://smallpdf.com/redact-pdf (loaded directly, no redirect)
- Fixture: `.scratch/workflow-audits/redact-pdf/input.pdf` — 3-page text PDF generated with pdf-lib
  (labelled "Scribbleminds Redaction Fixture — Page N of 3"); pages 1–2 each contain the
  distinct string `SECRET-ALPHA-123` plus harmless contact/address filler; page 3 has no secret.
- Access state: guest (no login, no account, no payment used)
- Date of audit: 2026-12-10
- Method note: the in-app browser was not attached to this session, so the walkthrough was
  performed with headless Chromium (Playwright 1.65.2, 1440×900) plus page-markup inspection.
  All competitor claims below are observed only; anything not clicked is marked unverified.

## Competitor workflow, step by step

### 1. Landing / upload screen

- Top nav: logo, Tools menu, Compress / Convert / Merge / Edit / Sign / AI PDF links, Pricing,
  Log In, Get Pro. Breadcrumb: Home › Redact PDF.
- H1 "Redact PDF". Large teal dropzone with a "CHOOSE FILES" button plus a dropdown chevron
  and "or drop files here" hint.
- The file input accepts a broad set of types (observed `accept` attribute): PDF, images
  (JPG, GIF, BMP, PNG, TIFF, HEIC, WebP, AVIF), Office formats (DOC/DOCX, PPT/PPTX, XLS/XLSX,
  ODT/ODS/ODP, Pages), HTML, TXT, RTF, HWP, EPUB, CSV/TSV, ZIP — i.e. the landing funnels many
  formats into the editor, not just PDF.
- Supporting copy (paraphrased): redact permanently with no signup or downloads; files removed
  from servers afterwards; works on any device; trusted-by-many-years-in-business style claims.
- "How to" section (paraphrased, 5 steps): drop in a PDF → pick the redact control and mark
  text/areas → apply/finish → optionally add watermark or password → download the result.
- FAQ topics (paraphrased): what redaction is, whether it can be undone, free availability,
  metadata handling, security, when to redact, blurring vs redaction, legal standing.

### 2. Configure / workspace screen (after uploading `input.pdf`)

- Uploading the fixture navigated to `https://smallpdf.com/redact-pdf#r=redact-content` — a full
  editor studio, not a redact-only wizard.
- Layout observed:
  - Left rail: Compress, Convert, Organize, Edit (active), Sign, AI PDF, More, Documents, Account.
  - File tab showing `input.pdf` with a "Save to Smallpdf" link.
  - Mode tabs: "Edit & Annotate" (active), "Fill & Sign", "Organize Pages".
  - Tool toolbar: select cursor, pan hand, Edit Text (marked with a premium crown badge),
    Recognize text, Add text, Draw (dropdown), Highlight (dropdown), Shape (dropdown),
    Redact (highlighted/active), Image, Watermark (partially visible), undo, redo, search.
  - Left page-thumbnail strip: all 3 pages with per-page duplicate / rotate / delete icons and
    "+" add-page buttons between them.
  - Center canvas rendering page 1 at 156% zoom with bottom pager (`1 / 3`, prev/next, zoom out/in).
  - Top-right: Share button and a blue Download button with a dropdown chevron; Get Pro / Log In.
- Clicking the "Redact" toolbar control kept the same studio view with Redact in the active
  state. Drawing an actual redaction region (drag on the canvas) was **not performed** in this
  headless pass, so the redact-region interaction, region list/management, and apply/finish
  behaviour on the competitor are **unverified** — see Blockers.
- No login wall or paywall appeared up to this point as a guest.

### 3. Processing state

- Not observed. Upload opened the editor quickly; no separate progress screen was captured.
  (A "Getting your file ready..." string exists in the landing markup.)

### 4. Result screen / download behaviour

- Clicking the blue "Download" button produced **no observable change**: same URL, same studio
  view, no modal, and no file download was captured in the headless session.
- Competitor download observed: **NO** — filename, format, size prompts, ZIP-vs-single, and any
  signup/paywall at export are all unverified. The Download dropdown chevron (format choices?)
  was not expanded. No credentials were used and no account was created, per audit rules.

### 5. Reset / add-more / start-over behaviour

- Partially observed: the thumbnail strip offers per-page duplicate/rotate/delete and "+" insert
  controls, and the header has undo/redo. A full reset/start-over flow was not exercised.

### 6. Error and limit behaviour

- Not observed. No oversize, encrypted, or malformed file was submitted to the competitor, and no
  free-task counter or limit notice appeared during this short guest session.

## Control inventory (competitor, guest-visible)

| Control | Type | Default / options | What happened when used |
| --- | --- | --- | --- |
| CHOOSE FILES | upload button (+ chevron dropdown) | accepts PDF, images, Office, TXT/HTML/CSV, ZIP | fixture uploaded; editor opened at `#r=redact-content` |
| Dropzone | drag target | "or drop files here" | not exercised (upload used the file input) |
| Edit & Annotate / Fill & Sign / Organize Pages | mode tabs | first active | not switched; left as-is |
| Select / Pan | canvas tools | — | not clicked |
| Edit Text (crown badge) | tool button | premium-marked | not clicked |
| Recognize text | tool button | — | not clicked |
| Add text / Draw / Highlight / Shape | tool buttons (some with dropdowns) | — | not clicked |
| Redact | tool button, active state | — | clicked; stayed in studio with Redact highlighted; region drawing unverified |
| Image / Watermark | tool buttons | — | not clicked |
| Page thumbnails + per-page duplicate/rotate/delete, "+" add | page controls | 3 pages shown | not clicked |
| Pager prev/next, page indicator, zoom out/in, % | navigation | 156% initial | not clicked |
| Undo / redo, search | header tools | — | not clicked |
| Share | button | — | not clicked |
| Download (+ chevron) | primary action | — | clicked; no visible result, no download captured |
| Get Pro / Log In | header links | — | not clicked |

## Our current workflow (Scribbleminds today)

Same workspace component serves both the public route and `/app/` route (the public page ships
the app shell markup; screenshots of the workspace show the slim header + left rail in both
contexts). Walkthrough below used the public route with the generated fixture.

### 1. Landing

- Public page: marketing header (Tools, Compress PDF, PDF Converter, Merge PDFs, PDF Viewer,
  Sign PDF, Guides, Shared files, Sign in), H1 "Redact PDF", blue dropzone with "CHOOSE PDF" and
  "or drop a PDF here", limit line ("Choose an unlocked PDF up to 10 MB and 30 pages."), benefit
  bullets, 4-step how-it-works, FAQs.
- App route (`/app/redact-pdf/`): slim header with back/reset control and Sign in, left rail
  (Compress, Convert, Organize, Edit, Sign, More, Documents, Account), empty-state panel with
  "Choose PDF" / "or drop a PDF here" and the same limit line.

### 2. Configure / workspace (after uploading `input.pdf`)

- Workspace reveals: left preview pane with toolbar (Previous page ←, page-number input,
  "of 3", Next →, Zoom out −, "100%", Zoom in +), canvas rendering the page, status line
  ("Page 1 ready."); right panel "Redaction areas".
- Panel contents: guidance sentence, "Draw boxes" toggle (`aria-pressed`), collapsed
  "Enter coordinates instead" disclosure containing Left (%)/Top (%)/Width (%)/Height (%)
  inputs and "Add redaction area", live mark-count status ("0 areas marked"), marked-areas list,
  export-consequence note (every page becomes an image up to 144 dpi; metadata, attachments,
  selectable text, links, form controls discarded), "Apply redactions" (disabled until ≥1 mark)
  + "Choose another PDF", error/status live regions, hidden-until-ready "Download PDF" link and
  "Share privately" button.
- Verified interactions:
  - "Draw boxes" toggles drawing mode (overlay becomes crosshair target).
  - Coordinate form: filling Left 10 / Top 15 / Width 50 / Height 12 + Add created
    "Area 1 · Page 1" with a black overlay box on the preview; count updated; Apply enabled.
  - Second mark added; per-area "Remove" deleted the first entry and the count dropped back.
  - Page Next → page 2, added a mark there ("Area 2 · Page 2"); marks persist per page across
    navigation; Previous returned to page 1 with its box intact.
  - Zoom in worked (view scaled; screenshot `ours-07-zoom.png`).
  - Invalid entry (Width 0) was rejected with: "Choose an area inside the page with a width and
    height of at least 0.1%." (screenshot `ours-09-invalid.png`).

### 3. Processing state

- "Apply redactions" showed "Preparing redacted PDF…" then per-page "Exporting page N of 3…"
  status text; controls disabled while busy.

### 4. Result

- Status "Your redacted PDF is ready." Download link appeared with filename `input-redacted.pdf`
  (follows `<stem>-redacted.pdf`); "Share privately" button also appeared (requires sign-in;
  not clicked).
- Download verified via headless download event: `input-redacted.pdf`, 125,211 bytes
  (source fixture 2,192 bytes — growth is the rasterized page images), 3 pages confirmed by
  re-opening with pdf-lib. No size/format prompt, no ZIP, single file, direct anchor download.

### 5. Reset / add-more

- "Choose another PDF" reopens the picker (replaces the document). In the app shell a header
  reset control also resets the workspace. No multi-file or "add more pages" flow (single PDF
  only, by design).

### 6. Error and limit behaviour (code + observed)

- Observed: zero-size/out-of-range coordinates rejected with the ≥0.1% message; marks capped at
  100 areas ("Choose up to 100 redaction areas.").
- Declared (not triggered live): >10 MB rejected ("Choose a PDF no larger than 10 MB."),
  >30 pages rejected at open, unopenable files show "This PDF could not be opened."
  / "This PDF could not be exported." `Apply redactions` stays disabled with zero marks.

## Gap analysis

### P0 (missing / broken)

1. **No redact-all-pages helper.** A secret that repeats on every page (like the fixture's
   `SECRET-ALPHA-123` on pages 1–2) must be boxed separately on each page. There is no
   "copy this box to all pages" action, so full-document secrets are tedious and easy to miss.
2. **No whole-document review before export.** Marks are only visible on their own page canvas;
   the list labels ("Area N · Page M") are the only cross-page summary and show no location or
   size. A user cannot scan every marked region at once before clicking Apply.
3. **No output verification aid.** The tool promises true redaction via pixel rebuild, but after
   export the user only sees a status sentence. There is no built-in confirmation (e.g. page
   count + mark count restated, note that text is no longer selectable) to check before sharing.

### P1 (usability)

1. **Coordinate entry hidden by default.** The precise-entry form lives inside a collapsed
   disclosure; keyboard/assistive-tech users and anyone who cannot drag accurately must discover
   it. The disclosure also collapses out of sight on small screens below the canvas.
2. **Draw mode is opt-in and silent.** Dragging on the preview with "Draw boxes" off does
   nothing, with no hint. First-time users may think dragging is broken.
3. **No edit/resize of placed boxes.** A slightly misplaced box can only be removed and redrawn;
   no nudge, resize handles, or coordinate prefill-for-edit.
4. **No "clear all" for many marks.** With up to 100 allowed areas, removing them one by one is slow.
5. **Page-number input feedback is thin.** Typing an out-of-range page has no clamped/error message
   observed; prev/next at the ends simply do nothing visible.
6. **Touch drawing untested.** Pointer events are wired, but small handles-free dragging on phones
   was not verified in this pass.

### P2 (polish)

1. Fixed filename `<stem>-redacted.pdf` with no rename field.
2. Always-black boxes; no redaction fill-style choice (competitor pattern studios typically offer
   at least a dark fill; unverified here, listed as polish only).
3. No page thumbnails — locating secrets in a 30-page document means paging one by one.
4. Success message does not restate what was done (e.g. "3 pages, 2 areas blacked out").
5. "Draw boxes" toggle has no visible keyboard shortcut or on-canvas hint text.

## Intern implementation spec

Build/change exactly the screens and states below. Use original Scribbleminds wording (suggestions
in quotes); do not copy competitor text.

### Screen 1 — Landing (no change needed)

- Keep: dropzone, "Choose PDF" button, limit line, steps, FAQs. No spec change.

### Screen 2 — Workspace additions

1. **Duplicate-to-all-pages action.** In each marked-area row, add a small secondary button
   "Same box on every page". Clicking copies that area's percentages to all pages (skipping pages
   where it would be out of bounds — boxes are page-relative so this is always valid). Cap the
   total at the existing 100-area limit; if duplicating would exceed it, show:
   "Copying this box to every page would pass the 100-area limit. No boxes were added."
   Suggested row layout: `Area 2 · Page 2 — 20%,30% · 40×10% [Same box on every page] [Remove]`
   (include the percentage summary in each row — this also feeds the review need).
2. **Review strip.** Above the actions, add a "Review all marks" disclosure (collapsed by default)
   listing every mark as `Page 2 — left 20%, top 30%, 40% wide, 10% tall` with a "Go to" button per
   row that jumps the preview to that page. Wording for the section:
   "Check every page below before applying. The exported file cannot be undone."
3. **Clear-all control.** Next to the mark count, when ≥2 marks exist show "Remove all" (secondary,
   danger-tinted). Clicking asks inline confirm: replace the button with "Confirm remove all /
   Keep marks" for one step (no `confirm()` dialogs).
4. **Draw-mode hint.** When the preview stage is focused or hovered while drawing is off and at
   least one page is loaded, show a one-line hint under the toolbar:
   "Turn on Draw boxes, then drag on the page — or enter coordinates instead."
   Hide the hint once the first mark exists.
5. **Result summary.** Change the success status to restate the work, e.g.:
   "Your redacted PDF is ready — 3 pages, 2 areas blacked out. Open the download and check every
   page before sharing." Keep the existing Download PDF + Share privately buttons unchanged.

### States and validation (keep existing messages, add two)

- Keep: ≥0.1% size message, 100-area cap message, 10 MB / 30-page messages, disabled Apply at
  zero marks, busy disabling, per-page "Exporting page N of M…".
- Add: out-of-range page-number entry shows "Enter a page from 1 to 3." (N = loaded page count)
  instead of silently ignoring.
- Add: coordinate values outside 0–100 or left+width/top+height > 100% show:
  "Keep the box inside the page: use 0–100% and keep left + width and top + height at 100 or less."

### Responsive

- ≤720 px width: stack preview above panel (preview first); toolbar wraps; coordinate grid stays
  2×2; mark rows wrap with buttons full-width-aligned right; canvas max-height 60vh with its own
  scroll so the panel stays reachable without losing place.
- Touch: drawing via touch drag must create a box ≥0.1% or show the size message; ensure the
  overlay has `touch-action: none` while drawing (already present) and a 44 px minimum tap target
  for Remove / Go to buttons.

### Keyboard / accessibility

- "Draw boxes" stays a real toggle button with `aria-pressed`; add shortcut hint in its label
  title only (do not hijack keys globally): `title="Shortcut: D"`, pressing `d` while focus is
  inside the preview stage toggles it.
- Canvas region keeps `tabindex="0"` + label; after adding a mark via coordinates, move focus to
  the new list item's Remove button; after Remove, focus the next Remove (or Draw boxes if empty)
  — the current focus handling already does this; extend it to the new "Go to" buttons.
- All status/error text stays in `role="status"` / `role="alert"` live regions; the new review
  strip uses a native `<details>`/`<summary>` so it works without JavaScript extras.
- Black-on-white boxes already meet contrast; ensure focus rings are visible on overlay and list buttons.

### Edge cases

- Encrypted/locked PDF: keep current "could not be opened" path; if the message can name the
  cause, prefer "This PDF is locked with a password. Unlock it first, then try again."
- 30+ page file: reject before rendering with the page-limit message; do not partially load.
- Zero marks + Apply: button disabled (already); also disable the coordinate Add while busy.
- Re-upload mid-work: choosing another PDF discards marks (current behaviour) — add one-line
  confirm text near the button? No: keep current immediate replace, but clear the result status
  when a new file is picked (already cleared via updateMarks).
- Export failure mid-loop: keep partial state discarded, show "This PDF could not be exported.",
  leave marks intact so the user can retry.
- 100-area cap with duplicate-to-all: pre-compute, refuse atomically (no partial copies).

## Acceptance checklist

- [ ] Uploading the 3-page fixture shows 3-page pager, "Page 1 ready.", Apply disabled.
- [ ] Enabling Draw boxes and dragging draws a visible black box; a mark row appears with
  percentage summary; count reads "1 area marked"; Apply enables.
- [ ] Coordinate entry (without using the mouse drag) creates a box at the right relative position.
- [ ] "Same box on every page" on a 3-page file yields 3 marks total (or refuses cleanly at the cap).
- [ ] Review strip lists all marks with page + percentages; each "Go to" jumps to that page.
- [ ] Remove deletes one mark; Remove-all (≥2 marks) clears with inline confirm.
- [ ] Out-of-range page number shows "Enter a page from 1 to N."; invalid box shows the
  inside-the-page message.
- [ ] Apply shows per-page progress, then the ready summary with page + area counts; Download
  yields `<stem>-redacted.pdf` with all pages present and every marked region blacked out.
- [ ] Downloaded file contains no selectable/searchable text under the boxes (spot-check by
  trying to select text in a PDF viewer) and the secret string is not recoverable from the export.
- [ ] Keyboard-only run (Tab to Draw boxes, Space to toggle, coordinates via form, Enter to add,
  Apply via keyboard) completes without a mouse.
- [ ] Mobile-width (≤720 px) layout stacks cleanly; touch drag creates a box; no horizontal scroll.

## Evidence and blockers

Screenshots (all under `.scratch/workflow-audits/redact-pdf/`):

- Competitor: `competitor-01-landing.png` (landing/dropzone), `competitor-02-after-upload.png`
  + `competitor-03-workspace.png` (same editor state right after upload — files kept as captured),
  `competitor-04-redact-mode.png` (studio with Redact active, fixture page 1 rendered),
  `competitor-05-download-click.png` (after clicking Download — no visible change).
- Ours: `ours-01-public-landing.png` (public landing), `ours-08-app-landing.png` (app empty state),
  `ours-02-workspace.png` (workspace after upload), `ours-03-draw-mode.png` (draw mode on),
  `ours-03b-coords-open.png` (details closed state), `ours-03c-coords-open2.png` (details opened),
  `ours-03d-coords-filled.png` (coordinates filled), `ours-04-mark-added.png` (1 mark + overlay),
  `ours-04b-two-marks.png` (2 marks), `ours-04c-after-remove.png` (after Remove),
  `ours-04d-page2.png` (page 2), `ours-05-result.png` (2 marks incl. page-2 mark, ready status),
  `ours-07-zoom.png` (zoomed), `ours-09-invalid.png` (zero-width validation message).
- Files: `input.pdf` (2,192 bytes, 3 pages, contains SECRET-ALPHA-123 on pp. 1–2),
  `output-redacted.pdf` (125,211 bytes, 3 pages, downloaded from our tool as `input-redacted.pdf`).

Download observations:

- Competitor: **not observed** (Download click → no modal, no file, no URL change; dropdown
  chevron unexpanded; guest flow showed no paywall up to that point).
- Ours: **observed** — `input-redacted.pdf`, single PDF, 125,211 bytes, no prompts, plus optional
  "Share privately" (sign-in-gated, not exercised).

Blockers / unverified (do not treat as requirements):

1. In-app browser tab unavailable (`browser.not_attached`); used headless Playwright instead —
   no user-visible tab was driven.
2. Competitor redaction-region drawing, apply/finish, export result, download gating, error/limit
   messaging, and mobile behaviour are unverified (pointer-drag drawing and Download dropdown not
   exercised; no accounts created, no credentials used).
3. Our touch-draw path and Share-privately flow were not exercised; >10 MB / >30-page rejections
   were read from code, not triggered live.
4. `competitor-02` and `competitor-03` are near-identical captures (upload opened the editor
   immediately); both retained as evidence.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
