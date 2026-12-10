# Workflow audit — PDF Viewer (`pdf-viewer`)

- **Tool:** PDF Viewer — open, inspect (zoom/paging), and print a PDF locally
- **Slug:** `pdf-viewer` · **Category:** PDF viewing
- **Scribbleminds public route:** `/pdf-tools/pdf-viewer/`
- **Scribbleminds app route:** `/app/pdf-viewer/`
- **Competitor:** Smallpdf — landing actually used: `https://smallpdf.com/pdf-reader`
  (page loads fine; after upload the app navigates to `https://smallpdf.com/edit-pdf#r=annotate`,
  i.e. the reader opens inside Smallpdf's editor studio — documented below)
- **Fixture used:** `.scratch/sample-2page.pdf` (2 pages, 2,288 bytes — met the ≥2-page rule, no generation needed)
- **Access state:** guest on both sites (no login, no payment, no accounts created)
- **Date of audit:** 2026-12-10
- **Dev server:** `http://127.0.0.1:4321` reachable (200 on both routes)

## Competitor workflow, step by step (Smallpdf, guest)

### 1. Landing / upload screen (`/pdf-reader`)

- Heading along the lines of "PDF Reader Online", breadcrumb Home › PDF Reader.
- Large upload panel: a "CHOOSE FILES" button with a dropdown chevron (import-source options),
  plus "or drop files here". The file input accepts a very broad list (PDF, images, ZIP, Word,
  PowerPoint, Excel, HTML, TXT, RTF, ODT/ODS/ODP, ePub, CSV, Pages, …) — the reader ingests
  non-PDFs by converting first.
- Below: short bullets paraphrased as "works on any device, no install", "free, simple reading",
  "no registration needed", plus sections on editing/markup, TLS transfer + 1-hour deletion,
  offline desktop app, mobile support, a 4-step how-to (import → read → optionally edit/annotate →
  export/download), and FAQs.
- Top nav: Tools, Compress, Convert, Merge, Edit, Sign, AI PDF, Pricing, Log In, Get Pro.

### 2. Configure screen

- None — there are no reader settings. Uploading goes straight to the workspace.

### 3. Processing state

- None observable: the 2-page fixture opened essentially instantly (upload → workspace redirect,
  no progress bar captured).

### 4. Workspace / result screen (`/edit-pdf#r=annotate`)

Observed with `sample-2page.pdf` uploaded as guest (screenshots `07`, `17`):

- **Left rail:** Compress, Convert, Organize, Edit (active), Sign, AI PDF, More, Documents, Account.
- **Top bar:** filename `sample-2page.pdf`, "Save to Smallpdf" link, mode tabs "Edit & Annotate"
  (active) / "Fill & Sign" / "Organize Pages", "Share" and "Download" buttons (Download has a
  format-dropdown chevron), "Get Pro" / "Log In" at top right.
- **Annotation toolbar:** select cursor, pan hand, "Edit Text" (marked with a Pro crown icon),
  "Recognize text" (OCR), "Add text", "Draw" (dropdown), "Highlight" (dropdown), "Shape" (dropdown),
  "Redact", "Image", "Watermark", overflow chevron, undo, redo, document search (magnifier).
- **Page thumbnails (left):** one card per page with hover actions duplicate / rotate / delete,
  page numbers, "+" tiles between/after pages, and a dashed "add more files" tile at the bottom
  ("Add PDF, image, Word, Excel, and PowerPoint files").
- **Canvas:** full-page rendering with selectable text (unlike ours — see gaps).
- **Bottom-center floating bar:** `< 1 / 2 >` pager plus zoom-out, `156%` label, zoom-in
  (default zoom was 156%, i.e. fit-to-width style default, not 100%).
- No separate "result" step: the workspace IS the result; Download/Share act on the current document.

### 5. Download behaviour

- Clicked **Download** as guest → a real file download started with **no login or payment prompt**:
  - filename: `sample-2page.pdf` (original name preserved)
  - size: 3,542 bytes, magic `%PDF-` (valid PDF; larger than the 2,288-byte original, so it is a
    server-regenerated file, not a byte echo)
  - saved as evidence: `.scratch/workflow-audits/pdf-viewer/16-competitor-downloaded.pdf`
- The split-button chevron next to Download suggests export-format options; not clicked open
  (stayed on the free path; no credentials used).

### 6. Share / continue actions

- Clicked **Share** as guest → blocked by a **"Create your account" modal**: Continue with Google,
  Continue with Microsoft, or Email field, plus a "With Smallpdf Pro, you get:" upsell panel
  (unlimited downloads, text editing, compression, OCR, batch, sharing, storage, signatures,
  AI tools) and an X close button (screenshot `15`). No credentials entered; modal closed.
- "Save to Smallpdf" similarly implies an account. Continue/export-to-Drive/Dropbox links are
  mentioned in marketing copy but were not exercised (account-gated).

### 7. Reset / add-more / start-over

- "+" tiles and the dashed bottom tile add more files (PDF/image/Office) into the same workspace.
- Per-page duplicate/rotate/delete on thumbnails; undo/redo present. No separate "start over"
  button observed — the rail/back control serves that role.

### 8. Errors / limits (competitor)

- Not probed with invalid/oversized/encrypted files (guest flow kept to the happy path; no
  misleading claims recorded). Known from on-page copy only: TLS transfer, auto-delete after
  one hour unless saved to an account. Advanced actions (Edit Text, OCR, Share, unlimited
  downloads) are Pro/account-gated.

## Control inventory (competitor, guest-visible)

| Control | Type | Default / options | What happens (observed) |
| --- | --- | --- | --- |
| CHOOSE FILES | button + dropdown | — | Opens file picker; chevron offers other import sources |
| Drop zone | drag target | — | "or drop files here"; upload worked via file input |
| Edit & Annotate / Fill & Sign / Organize Pages | mode tabs | Edit & Annotate active | Switches studio mode (stayed in Edit & Annotate) |
| Edit Text (crown) | tool button | Pro-gated | Not clicked (Pro marker) |
| Recognize text | tool button | — | Not clicked (OCR, likely Pro) |
| Add text / Draw / Highlight / Shape / Redact / Image / Watermark | tool buttons, several with dropdowns | — | Present; not exercised (annotation is out of viewer scope) |
| Share | button | — | Opens create-account modal (blocked, screenshot `15`) |
| Download (+ chevron) | split button | — | Downloads regenerated `sample-2page.pdf`, free, no login |
| Undo / redo | icon buttons | — | Present; disabled initially |
| Document search | icon button | — | Present; not exercised |
| Page pager `< 1 / 2 >` | buttons + label | page 1 of 2 | Present; navigation implied (not clicked — pager verified on our side) |
| Zoom out / `156%` / zoom in | buttons + live label | 156% on load | Present; label observed (clicks not needed — zoom verified on our side) |
| Page thumbnails + per-page duplicate/rotate/delete | cards + icon buttons | — | Visible on hover; not clicked |
| Add-files "+" tiles + dashed tile | buttons | — | Adds PDF/image/Office files |
| Save to Smallpdf | link | — | Account-gated (not clicked) |

## Our current workflow, step by step (Scribbleminds, guest, local)

### 1. Public landing (`/pdf-tools/pdf-viewer/`)

- Title "PDF Viewer", blue dropzone with "CHOOSE PDF" + "or drop a PDF here", formats line,
  marketing/feature/FAQ sections. Screenshot `01`. (The workspace below behaves like the app
  route when JS runs; primary audit target was `/app/`.)

### 2. App landing, pre-upload (`/app/pdf-viewer/`)

- App shell: left rail (Compress, Convert, Organize, **Edit** active, Sign, More, Documents,
  Account), slim header with logo + "Sign in". Dropzone + "Choose PDF" / formats hint.
  Screenshot `02`. File input: `accept=".pdf,application/pdf"`, single-file.

### 3. Upload + workspace (verified with the 2-page fixture)

- `setInputFiles` with `sample-2page.pdf` → studio layout appears (screenshot `04`):
  - **Thumbnail rail (left):** "Page 1" / "Page 2" rendered previews; current page highlighted.
  - **Canvas (center):** crisp page-image render of the sample (title bar, body lines, footer all legible).
  - **Floating toolbar (bottom):** Previous-page icon button, page-number `input` (`aria-label="Page number"`,
    `type=number`, value `1`) + "of 2", Next-page icon button, divider, Zoom-out (−), zoom label
    (`aria-live=polite`, starts `100%`), Zoom-in (+).
  - **Sidebar (right):** tool title, primary **"Print PDF"** button, **"Download original PDF"** link,
    **"Upload again"** secondary button, `sample-2page.pdf · 2 pages` status line, "Local processing
    & limits" disclosure, live `status` (`Page 1 ready.`) and `error` regions.
- Zoom verified: clicked + → label `100%` → `125%` (screenshot `05`); code clamps 50–250% in 25% steps
  with the buttons disabling at the ends (`page-preview.ts`).
- Paging verified: clicked Next → status `Page 2 ready.`, input value `2` (screenshot `09`).
- No configure step and no processing spinner for a small file; rendering is per-page via PDF.js.

### 4. Print (primary action)

- Clicking **Print PDF** builds a print layout node (`[data-pdf-print-root]`, confirmed present after
  click, screenshot `12`) of JPEG page images and calls the native print dialog. Engine
  (`print-pdf.ts`): up to 30 pages, JPEG q0.92, pixel budget shared across pages; over-limit files
  get a `ToolError` telling the user to download/split instead. The native dialog itself cannot be
  captured in headless automation — verified up to the dialog call.

### 5. Download behaviour (ours)

- **"Download original PDF"** is an anchor with `download="sample-2page.pdf"` + object URL:
  - filename: `sample-2page.pdf` (original name preserved), size **2,288 bytes — byte-identical
    to the upload** (true original echo, no regeneration)
  - no prompts, no login, guest OK; saved as `10-ours-downloaded.pdf`

### 6. Reset / add-more

- **"Upload again"** (sidebar) and **"Clear selection"** (hero) reset the workspace (screenshot `11`
  shows the cleared state). Single-document viewer: no add-more/multi-file (by design).

### 7. Errors / limits (ours, observed + code-confirmed)

- Non-PDF upload (`notapdf.txt`) → inline error region: `"notapdf.txt must be a nonempty PDF no
  larger than 20 MB."` (screenshot `13`).
- Encrypted PDF → `"This PDF is encrypted. Choose an unlocked copy and try again."` (`local-pdf.ts`).
- Limits surfaced in UI: one PDF, ≤20 MB, ≤100 pages; print ≤30 pages as images (≤144 dpi-class
  output); preview is page images — no text selection, forms, or links; embedded images ≤24 MP.

## Gap analysis (ours vs competitor, viewer scope only)

### P0 — missing / broken (viewer-critical)

1. **No P0 breakage found** — open → page → zoom → print/download/reset all work as guest with
   evidence. Nothing in the viewer happy path is missing or broken.

### P1 — usability gaps worth fixing

1. **No find-in-document.** Competitor has document search; ours renders page *images* with no text
   layer, so browser Ctrl+F cannot match words. (Architectural: adding a text layer is a project,
   not a tweak — recorded here so scope stays honest.)
2. **No selectable text / link / form fidelity.** Same root cause; competitor canvas keeps text
   selectable. Our limitation copy already discloses it — keep the disclosure wherever the preview
   appears.
3. **Zoom starts at 100%, no fit-to-width.** Competitor defaulted to a fit-style 156%; on small
   screens our 100% canvas can feel oversized. A fit-width default (or fit button) would help mobile.
4. **No in-workspace share.** Competitor offers Share (account-gated); our viewer template
   deliberately omits the share dialog (`{!viewer && <ShareResultDialog />}`) and only mentions
   Shared files in marketing copy. Either wire the eligible-file share path into the viewer sidebar
   or keep it absent consciously.
5. **Single-format intake.** Competitor converts Office/images/ZIP on import; ours is PDF-only with
   a good error message. Fine for scope, but the public page should keep pointing image/Office
   users at Images-to-PDF / the converter (mostly already linked).

### P2 — polish

1. Zoom is fixed 25% steps with no preset dropdown or keyboard shortcut hints; competitor exposes
   −/label/+ only too, so parity is close — presets would exceed it.
2. Pager is icon-only chevrons + number input; text "Previous/Next" labels (as on the public-route
   variant) would be friendlier at narrow widths.
3. `multiple` is set on the viewer file input though only one file is used — harmless but worth
   aligning to single-file.
4. Print path has no visible progress for a 20–30-page file beyond the status line; a determinate
   "Preparing page N of M" state already exists in code — confirm it is visible in the sidebar
   during long prepares.

## Intern-ready implementation spec (original wording — do not copy competitor text)

### Screens / states to build or change

1. **Empty state (default):** keep dropzone + "Choose PDF" + formats hint. No change needed.
2. **Rendering state:** keep per-page `Page N ready.` status; ensure it is visible while large pages
   rasterize (do not leave a blank stage silently).
3. **Error state:** keep inline `[data-error]` messages; cover: non-PDF type, empty (0-byte) file,
   >20 MB, >100 pages, encrypted PDF, corrupt/unparseable PDF, print >30 pages. Each message must
   name the file and the next step (e.g. "…is encrypted. Unlock it first, then open it here.").
4. **Print-preparing state:** while building print images show `Preparing page N of M for printing…`
   in the sidebar status; on `window.print()` failure or abort, clean up the print node and restore
   the workspace (already in engine — add a regression test).
5. **Fit control (new, small):** add a "Fit width" button next to the zoom controls that sets zoom so
   the page width matches the stage; keep 50–250% clamps and the `N%` live label. Default to fit on
   first load for narrow (<720 px) stages, 100% otherwise.

### Copy suggestions (original, short)

- Fit button label: `Fit width` (aria-label `Fit page width`).
- Keep: `Choose PDF`, `or drop a PDF here`, `Previous page`, `Next page`, `Zoom out`, `Zoom in`,
  `Print PDF`, `Download original PDF`, `Upload again`, `Page N ready.`, `Local processing & limits`.

### Responsive

- ≤720 px: stack sidebar below the stage; thumbnail rail becomes a horizontal strip above the
  canvas; floating toolbar wraps without overlapping the canvas; zoom label stays readable.
- Touch: all toolbar buttons ≥44 px targets; number input keeps `inputmode="numeric"`.

### Keyboard / accessibility

- All controls are real buttons/inputs with visible focus; stage is a focusable `region` with
  `aria-label="Scrollable PDF preview"`.
- Zoom label + page status use `aria-live="polite"`; errors use `role="alert"`.
- Keyboard: Tab reaches prev/pager/next/zoom/print/download in logical order; ArrowLeft/ArrowRight
  on the focused stage move pages; `+`/`-` adjust zoom (add if absent); Esc closes no dialogs here
  (none exist) — keep print to the native dialog.
- Number input clamps to 1..pageCount; out-of-range typing reverts with a polite status note.

### Edge cases to handle (and test)

- 1-page PDF (pager shows "of 1", prev/next disabled); 100-page PDF (allowed) vs 101 (rejected with
  limit message); exactly 20 MB (allowed) vs over (rejected); exactly 30 print pages (allowed) vs
  31 (print error, download still works).
- Encrypted/locked PDF; 0-byte file; `.pdf` extension with non-PDF bytes; uppercase `.PDF`.
- Re-upload same file twice; Upload-again mid-render aborts cleanly (no orphan object URLs).
- Text-heavy page at 250% renders without stage overflow; portrait + landscape mixed pages.

## Acceptance checklist

- [ ] Guest opens a 2-page PDF: thumbnails, canvas, `Page 1 ready.`, `name · 2 pages` all shown.
- [ ] Zoom +/− steps 25% between 50–250%, buttons disable at ends, label announces politely.
- [ ] Prev/Next + typed page number navigate; status updates (`Page 2 ready.`); input clamps.
- [ ] Print PDF opens the native dialog for ≤30 pages; >30 pages shows the split/download guidance.
- [ ] Download original PDF returns byte-identical file with the original filename, no login.
- [ ] Upload again / Clear selection resets to the empty state with no console errors.
- [ ] Non-PDF, empty, oversize, over-page, encrypted, and corrupt files each show a specific inline error.
- [ ] Fit-width control works at 1440 px and 390 px widths; layout stacks cleanly on mobile.
- [ ] Keyboard-only run (Tab/arrows/+/-) reaches and operates every control; focus always visible.
- [ ] No competitor copy, artwork, or assets in the implementation.

## Evidence and blockers

### Screenshots / files (under `.scratch/workflow-audits/pdf-viewer/`)

| File | Shows |
| --- | --- |
| `01-ours-public-landing.png` | Our public landing: dropzone, Choose PDF, feature sections |
| `02-ours-app-landing.png` | Our app pre-upload shell (rail, header, dropzone) |
| `03-competitor-landing.png` | Smallpdf `/pdf-reader` landing: CHOOSE FILES panel, bullets |
| `04-ours-app-uploaded.png` | Our workspace page 1 @100% (thumbs, canvas, toolbar, sidebar) |
| `05-ours-app-zoomed.png` | Our workspace after zoom+ (125%) |
| `07-competitor-uploaded.png` | Smallpdf editor studio with our file (toolbar, thumbs, 156%, 1/2) |
| `09-ours-app-page2.png` | Our workspace on page 2 (`Page 2 ready.`) |
| `10-ours-downloaded.pdf` | Our download echo (2,288 bytes, identical to fixture) |
| `11-ours-app-reset.png` | Our cleared state after Upload again |
| `12-ours-after-print-click.png` | Our workspace right after Print PDF (print node prepared) |
| `13-ours-invalid-file.png` | Our inline error for `.txt` upload |
| `14-competitor-download-click.png` | Smallpdf workspace right after Download click (no modal) |
| `15-competitor-share.png` | Smallpdf create-account modal after Share click (login wall) |
| `16-competitor-downloaded.pdf` | Competitor download (3,542 bytes, `%PDF-`, regenerated) |
| `17-competitor-page1-zoom156.png` | Smallpdf workspace detail (156% zoom, pager) |

### Download observations

- Competitor download observed: **yes** — `sample-2page.pdf`, 3,542 bytes, valid PDF, free as guest.
- Our download observed: **yes** — `sample-2page.pdf`, 2,288 bytes, byte-identical echo, free as guest.

### Blockers / unverified (honest)

- The harness in-app browser was not attached, so all browser work ran via Playwright driving
  installed Chrome (headless) instead — full upload/click/download evidence still obtained.
- Native OS print dialog cannot be screenshotted in headless automation; verified up to the print-layout
  node + `window.print()` call.
- Competitor Pro/account-gated steps (Edit Text, OCR Recognize text, Share, Save-to-account,
  export-format dropdown options, over-limit/error behaviour) were **not** exercised — no credentials
  used, no accounts created, nothing paid. Treat those steps as unverified, not requirements.
- Competitor marketing/FAQ copy is paraphrased in this file; only short UI labels are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
