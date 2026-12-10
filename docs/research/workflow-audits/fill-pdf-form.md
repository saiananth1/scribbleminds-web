# Fill PDF Form — workflow audit

- Title: Fill PDF Form
- Slug: `fill-pdf-form`
- Category: PDF (stamps, forms, redaction, signing group)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/fill-pdf-form/
- Scribbleminds app route: http://127.0.0.1:4321/app/fill-pdf-form/
- Competitor: Smallpdf — actual URL used: https://smallpdf.com/pdf-form-filler (live, no redirect)
- Fixture used: `.scratch/workflow-audits/fill-pdf-form/input.pdf` (generated 2-page AcroForm via pdf-lib: text fields `full_name`, `email`, multiline `notes`, checkbox `subscribe`, dropdown `country` with USA/Canada/UK/Germany/India, radio group `plan` with Basic/Pro; 8,050 bytes). Plain-PDF no-form check used `.scratch/workflow-audits/unlock-pdf/sample-3page.pdf` (3 pages, no form).
- Access state: guest on both sites, no login, no payment. No paywall encountered on either side.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

### Landing / upload screen

- Page heading is the tool name with a large file-drop panel offering a "Choose Files" button and "or drop files here" hint.
- The picker accepts a very broad set of inputs (PDF plus images, Office docs, text, HTML and others) and allows multiple files. A "Select files" line lists supported formats.
- Below the drop panel, short benefit blurbs explain the tool: fill forms without printing or scanning, typed entries for text/dates/checkboxes/signatures, works on any device, encrypted transfer with hourly file deletion.
- A 4-step how-to strip reads as: upload the form, add text/dates/ticks, add a signature if needed, download or share the finished PDF. (Paraphrased.)
- FAQ states the tool is free to try with usage limits for free users; full unlimited use plus 40+ tools requires the paid plan. (Paraphrased.)

### Configure / workspace screen

- After dropping `input.pdf`, the page stays on the same URL with a `#r=fill-form` hash and opens an editor studio. The uploaded filename (`input.pdf` + `.pdf` badge) shows in a top bar beside "Save to Smallpdf", "Share" and "Download" buttons.
- Mode tabs across the top: "Edit & Annotate", "Fill & Sign" (the form-filling mode), "Organize Pages".
- "Fill & Sign" panel exposes: "Detect fields", "Signatures", "Add signees", "Date", "Add text", "Shape". This is an overlay-annotation model: the user places text/date/signature objects onto the page rather than editing native AcroForm widgets. The fixture's dropdown options (USA, Canada, UK, Germany, India) were visible in the workspace, i.e. native field content is rendered/readable.
- Page navigation shows current/total pages ("1 / 2" for the 2-page fixture) with a zoom indicator (observed at 141%). An "Add PDF, image, Word, Excel, and PowerPoint files" control allows adding more source files.
- Left rail lists other tool groups (Compress, Convert, Organize, Edit, Sign, AI PDF, More) plus Documents and Account entries.

### Processing state

- A brief "Getting your file ready..." indicator appears right after upload, then the workspace renders. No separate configure-then-process split: annotation is live on the canvas.

### Result / download behaviour

- Clicking "Download" as an anonymous guest immediately produced a file download with no login prompt, no payment prompt and no dialog: filename `input.pdf` (original name preserved), 7,640 bytes, 2 pages (verified the saved `competitor-result.pdf` opens with 2 pages).
- No format choice, no rename prompt, no ZIP (single file), no quality settings.
- Adjacent result actions: "Share" button and "Save to Smallpdf" (account save; not exercised as guest).

### Reset / add-more / start-over behaviour

- "Add PDF, image, Word, Excel, and PowerPoint files" control adds more files to the session (observed as a control; multi-file merge behaviour not exercised).
- No explicit "start over / reset" button was identified in the visible workspace text. Do not treat one as verified.

### Error and limit behaviour

- Free-tier usage limits are disclosed in the FAQ (paraphrased: free users get limited use; unlimited use needs the paid plan). No exact per-day count was surfaced on the tool page during this audit.
- No error states were triggered (valid PDF uploaded; invalid-file and oversize cases not exercised to avoid hammering the service).

## Control inventory (competitor, guest-visible)

| Control | Type | Default / options | What happens when used |
| --- | --- | --- | --- |
| Choose Files | Button opening file picker | Accepts PDF/images/Office/text/HTML, multiple | Opens OS picker; chosen file uploads into the studio |
| Drop zone ("drop files here") | Drag-drop target | Same accepted types | Uploads dropped files |
| Edit & Annotate | Mode tab | One of 3 modes | Switches studio to edit/annotate toolset (not exercised) |
| Fill & Sign | Mode tab | One of 3 modes | Shows form-fill panel (Detect fields, signatures, text, date, shape) |
| Organize Pages | Mode tab | One of 3 modes | Page management mode (not exercised) |
| Detect fields | Fill-panel control | Toggle/action | Offered in Fill & Sign panel (effect not exercised) |
| Signatures | Fill-panel control | — | Opens signature flow (not exercised; no credentials used) |
| Add signees | Fill-panel control | — | Multi-party signing entry (not exercised) |
| Date | Fill-panel control | — | Places a date annotation (not exercised) |
| Add text | Fill-panel control | — | Places a text annotation (not exercised) |
| Shape | Fill-panel control | — | Places a shape annotation (not exercised) |
| Page prev/next + page indicator | Pager | "1 / 2" | Moves between pages |
| Zoom indicator | Zoom control | Observed 141% | Adjusts canvas zoom (exact control not clicked) |
| Add files ("Add PDF, image, Word…") | Add-more control | — | Adds further source files (listing only) |
| Save to Smallpdf | Button | — | Saves to account cloud (not exercised as guest) |
| Share | Button | — | Share flow (not exercised) |
| Download | Primary action | — | Downloaded `input.pdf` immediately, free, no login |

## Our current workflow (same steps on Scribbleminds)

### Landing / upload

- Public page (`/pdf-tools/fill-pdf-form/`): hero drop panel with "Choose PDF" button, "or drop a fillable PDF here" hint, and a limits line: unlocked PDFs up to 10 MB and 30 pages. Instructions list: choose a fillable PDF, enter values beside the preview, save and download. Screenshot: `ours-01-public-landing.png`.
- App page (`/app/fill-pdf-form/`): same hero/workflow shell inside the app chrome. Screenshot: `ours-02-app-landing.png`.

### Configure / workspace

- Uploading `input.pdf` reveals the workspace: left side shows a source-PDF preview (first page render) with `input.pdf (7.9 KB)` meta and a "Choose another PDF" replace button; right side shows a "Form fields" panel listing one labelled control per supported AcroForm field. Screenshot: `ours-03-workspace-filled-fields.png`.
- All 6 fixture fields rendered with correct widgets: text inputs for `full_name`/`email`, textarea for `notes`, checkbox for `subscribe`, single-select dropdowns for `country` and `plan` (radio group mapped to a dropdown with a "Choose an option" empty entry). Typing values updates the controls inline. Screenshot: `ours-04-values-entered.png`.
- Field labels are the PDF's internal field names, each `<label>` associated with its input.

### Processing / save

- "Save filled PDF" submits the form; status line reads "Saving form…" then "Your filled PDF is ready." No separate progress bar; save is near-instant for the fixture.

### Result / download

- Result block shows "Download PDF" link plus "Share privately" button (share control was visible/enabled in this run).
- Clicking "Download PDF" downloaded `input-filled.pdf` (original stem + `-filled` suffix), 9,628 bytes. Verified field values persisted by reloading the file: `full_name`="Ada Lovelace", `email`="ada@example.com", `notes`="Hello from audit", `subscribe`=checked, `country`=["Canada"], `plan`="Pro". Screenshot: `ours-05-result.png`.
- Editing any field after saving clears the result block (result must be re-saved), so stale downloads cannot be served.

### Reset / replace

- "Choose another PDF" re-opens the picker (replace flow). The app-shell reset control (`[data-app-reset]`) resets the workspace. Both controls verified present.

### Errors and limits

- Plain 3-page PDF with no form: upload rejected inline with "Choose a PDF with standard interactive form fields." Workspace stays hidden. Screenshot: `ours-06-plain-pdf-no-form.png`.
- Other coded (not triggered) guards: >10 MB rejected; >30 pages rejected; XFA/dynamic forms rejected with the same "standard interactive form" message; duplicate field names rejected; PDFs with no supported editable fields rejected; >200 supported fields rejected; encrypted/locked PDFs rejected at load; per-field max lengths honoured on text inputs.
- Save failure surfaces "The form could not be saved…" with field values retained for retry.

## Gap analysis

### P0 (missing / broken)

- None found for the core flow. Upload → per-field editing → save → correctly named download with verified values all work as guest, as does the no-form rejection path.

### P1 (usability)

1. Field labels are raw internal PDF names (`full_name`, `subscribe`). Real-world forms often carry cryptic names (e.g. `Text1`, `Check Box 4`); users must guess which widget maps to which visual field since the preview shows the original un-annotated PDF. A field-count line ("6 fields found") and, ideally, page-number hints per field would reduce mis-fills.
2. Radio groups collapse to a single dropdown, losing the on-page radio metaphor (Basic/Pro became one select). Functionally correct, but worth a design decision: keep dropdown mapping or render real radio options.
3. No "fill on the page" affordance: values are typed in a side panel while the preview stays static. The competitor's overlay model (type directly where it belongs, works even on non-fillable PDFs) sets the expectation for flat PDFs. Our tool correctly rejects non-fillable PDFs, but the rejection message could point users to the right next tool instead of a dead end.
4. Multiselect dropdowns and list boxes are skipped without telling the user which fields were skipped. A "2 fields not supported" note would prevent silent data loss.

### P2 (polish)

1. Downloaded filename keeps the original stem (`input-filled.pdf`); competitor keeps the exact original name. Either is fine, but confirm house convention.
2. The preview never reflects entered values (shows original PDF). A post-save "preview of filled copy" or auto re-render would raise confidence before download.
3. Read-only and widget-less fields are silently dropped; surfacing a count keeps the tool honest about what it saved.
4. Zoom/page navigation on the source preview was not prominent in this audit; verify pager/zoom parity with sibling tools for multi-page forms.

## Intern-ready implementation spec

Build or change exactly the following; no competitor assets, copy, or artwork may be reused. All wording below is original and ready to use.

### Screens and states

1. Upload state (keep): hero drop panel, "Choose PDF" primary button, hint "or drop a fillable PDF here", limits line "Supports unlocked PDFs up to 10 MB and 30 pages." Inline `role="alert"` error area under the picker.
2. Workspace state (keep, extend): two-column layout — left: source preview with filename/size meta and "Choose another PDF"; right: "Form fields" panel.
   - Add a summary line at the top of the panel: "6 editable fields found in input.pdf." (dynamic count + filename).
   - Add a per-field page hint where known, e.g. small muted text "Page 1" under the label. If page attribution is unavailable, omit per-field hints but keep the count line.
   - Add a skipped-fields note when applicable: "2 fields in this PDF can't be edited here (unsupported type or read-only) and won't be saved." Show only when non-zero.
3. Field widgets (keep): text input, textarea for multiline, checkbox, single dropdown with a "Choose an option" empty entry. Keep radio-group→dropdown mapping for now (record as a known simplification in code comments, not in UI).
4. Saving state: disable the fieldset, show "Saving form…" in the `role="status"` line, keep values intact.
5. Result state (keep): status "Your filled PDF is ready.", "Download PDF" link with `download="…-filled.pdf"`, "Share privately" button when shareable. Clearing rule: any edit after save hides the result and clears the status (already implemented — keep).
6. Error states (keep messages, improve no-form guidance): when a PDF has no usable form, keep "Choose a PDF with standard interactive form fields." and append a pointer: "If your PDF is a flat scan, convert it or use the editor to add text instead." (Link the appropriate sibling tool; do not name competitor tools.)

### Suggested original wording (do not copy competitor text)

- Panel intro: "Enter values here, then save a copy. The preview shows your original PDF." (already present — keep)
- Limits disclosure: "Works with standard interactive PDFs up to 10 MB and 30 pages. Scanned or dynamic XFA forms aren't supported."
- Success: "Your filled PDF is ready."
- Over-limit: "Choose a PDF no larger than 10 MB." / page-count message per house convention.

### Responsive

- Desktop (≥1024px): two columns (preview | fields), fields column max ~480px.
- Tablet/mobile (<1024px): stack preview above fields; preview collapses to a compact strip (thumbnail + filename + "Choose another PDF") so the fields and Save button are reachable without scrolling past a tall preview.
- Touch targets: every input/select/textarea ≥44px height; checkboxes get a ≥44px row hit area (already the pattern — keep).

### Keyboard / accessibility

- Every generated control must have a real `<label>` programmatically associated with its input (already done via `for`/`id` — keep, and add an automated test asserting the association for each widget type).
- Fieldset has a visually hidden legend ("Editable PDF fields" — keep). Move focus to the panel heading on workspace open (already done — keep).
- Keep `role="alert"` for errors and `role="status"` for save progress. Announce the field-count summary via the same status region on load.
- Full flow must be keyboard-only completable: picker → fields → Save → Download link focus. After save, move focus to the status/download region.

### Edge cases to handle (with tests)

1. PDF with AcroForm but zero supported fields → error "This PDF has no supported editable fields." (exists — add fixture test).
2. XFA/dynamic form → "standard interactive form" error (exists — add fixture test if a generator is available, else unit-test the guard).
3. Duplicate field names → dedicated error (exists — fixture test with two same-name fields).
4. >200 supported fields → dedicated error (unit test with mocked bindings or a generated form).
5. >10 MB file, >30 pages, locked/encrypted PDF → existing guards (keep + cover with fixtures where cheap).
6. Multiline, max-length, checkbox, dropdown, radio-group round-trip: fill → save → reload → assert values (automated, mirroring this audit's manual verification).
7. Multiselect dropdowns/list boxes are skipped → assert they land in the skipped count, not silently.
8. Editing after save clears the result (regression test for stale-download prevention).

## Acceptance checklist

- [ ] Uploading the 2-page AcroForm fixture shows 6 labelled controls with correct widget types and a field-count summary.
- [ ] Entering text, checking the box, and choosing dropdown values, then saving, yields a `*-filled.pdf` download whose reloaded field values match what was typed.
- [ ] Uploading a flat 3-page PDF shows the no-form error and keeps the workspace hidden.
- [ ] XFA/duplicate-name/over-limit/over-200-field guards each show their message (fixture or unit level).
- [ ] Editing any field after a successful save hides the previous result.
- [ ] Keyboard-only run (Tab through fields, Enter to save, Tab to Download) completes with visible focus and announced status.
- [ ] Mobile-width layout stacks preview above fields with Save reachable without horizontal scroll.
- [ ] No competitor copy, images, or branding appear anywhere in the UI.

## Evidence and blockers

- Screenshots (12 PNGs under `.scratch/workflow-audits/fill-pdf-form/`):
  - `ours-01-public-landing.png` — public landing/hero.
  - `ours-02-app-landing.png` — app landing/hero.
  - `ours-03-workspace-filled-fields.png` — workspace with 6 detected fields (full page).
  - `ours-04-values-entered.png` — values typed, pre-save (full page).
  - `ours-05-result.png` — result state ("Your filled PDF is ready.", Download + Share).
  - `ours-06-plain-pdf-no-form.png` — flat-PDF rejection message.
  - `competitor-01-landing.png` — Smallpdf form-filler landing.
  - `competitor-02-after-upload.png`, `competitor-03-workspace.png` — studio after upload.
  - `competitor-04-fill-sign.png` — Fill & Sign panel.
  - `competitor-05-download.png`, `competitor-05-download-state.png` — post-Download workspace state.
- Downloads: `ours-result.pdf` (9,628 bytes, `input-filled.pdf`, values verified by reload); `competitor-result.pdf` (7,640 bytes, `input.pdf`, 2 pages verified).
- Fixture: `input.pdf` (2-page AcroForm, pdf-lib generated).
- Competitor download observed without signup/payment: **yes** — guest Download produced `input.pdf` immediately, no login or paywall.
- Blockers / unverified: (a) no in-app browser attached to this session, so all screenshots and uploads were driven via headless Chromium (Playwright) instead of the desktop-app browser — visuals are equivalent viewport captures; (b) competitor annotation tools (Add text, Date, signature, Detect fields) and Share/Save-to-cloud were listed but not exercised — no credentials used per rules; (c) competitor error/limit paths (oversize, invalid file, free-tier caps) not triggered; free-tier limits taken from the page's own FAQ text.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
