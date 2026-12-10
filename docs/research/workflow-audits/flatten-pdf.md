# Workflow audit — flatten-pdf (Flatten PDF)

- Title: Flatten PDF
- Slug: `flatten-pdf`
- Category: PDF
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/flatten-pdf/
- Scribbleminds app route: http://127.0.0.1:4321/app/flatten-pdf/
- Competitor: Smallpdf
- Competitor URL actually used: https://smallpdf.com/flatten-pdf (landing, 200, no redirect). Post-upload states observed at `https://smallpdf.com/flatten-pdf#r=flatten` (configure) and `https://smallpdf.com/flatten-pdf#r=result&t=…&i=flatten` (result).
- Fixture file used: `.scratch/workflow-audits/flatten-pdf/input.pdf` (1 page, 3,859 bytes; generated with pdf-lib: heading text plus a filled text field `applicant_name=Jordan Rivera`, a checked checkbox `agree_terms`, and a dropdown `office=South`, with field appearances updated).
- Access state: guest (no login, no payment) on both sites. No credentials used.
- Date of audit: 2026-12-10 (UTC).

Note on method: the in-app browser attachment was unavailable in this session (`browser.not_attached`), so competitor and Scribbleminds flows were driven with headless Chromium via the repo's Playwright install and with HTTP fetches. All behaviour below was observed, not assumed. Competitor wording is paraphrased; only short control labels are quoted verbatim.

## Competitor workflow, step by step

### 1. Landing / upload screen

- Page title: "Flatten PDF | Flatten Your PDF Online for Free with Smallpdf".
- Breadcrumb: Home › Flatten PDF. Top nav: Tools, Compress, Convert, Merge, Edit, Sign, AI PDF, Pricing, Log In, Get Pro.
- Central dropzone: large "CHOOSE FILES" button plus "or drop files here" text.
- Beneath the dropzone the page lists accepted inputs: PDF, DOC, XLS, PPT, PNG, JPG (i.e. it accepts office/image inputs in addition to PDF and converts them first).
- Supporting copy (paraphrased): flattening merges layers, form fields, and annotations into a fixed document; works in the browser without install or sign-up; available on desktop and mobile; transfers protected in transit and files removed after about an hour unless saved to an account.
- How-to section (paraphrased): (1) add your file, (2) choose "Flatten PDF", (3) download or share the result.
- FAQ topics: meaning of flattening, why flatten layers, what changes, whether it can be undone, free online use, flattening text.
- Screenshot: `competitor-landing.png` (also `competitor-landing2.png` duplicate load).

### 2. Configure screen (after upload)

- Upload method tested: set the hidden `input[type=file]` to `input.pdf`. Upload succeeded headlessly with no login.
- URL changes to `…/flatten-pdf#r=flatten`. A brief "getting file ready" state appears, then the configure panel.
- File chip: shows `input.pdf` and size `(4 kB)`.
- Choice control: two selectable option cards (radio behaviour, single-select):
  - Option A — heading "Flatten" with subline "Lock annotations in the PDF" and explanation (paraphrased): comments, signatures, and form fields are merged into the page while text, including field text, remains selectable/copyable.
  - Option B — heading "Make PDF uneditable" with explanation (paraphrased): each page becomes a picture inside a PDF; text can no longer be edited or copied.
- Primary action: "Continue" button.
- Secondary action: "Add more files" (allows queueing additional files).
- Left/top app nav persists (Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents, Account, Get Pro, Log In).
- Screenshots: `competitor-after-upload.png`, `competitor-configure.png`, `competitor-configure-full.png`, `competitor-configure-uneditable.png` (second option selected).

### 3. Processing state

- After clicking Continue, the page transitions to a result hash (`#r=result&t=…&i=flatten`). No separate long progress screen was capturable for this 4 kB file; conversion completed within a few seconds.
- Screenshot mid-transition captured as `competitor-processing-result.png` (already shows the Done panel).

### 4. Result screen

- Status word: "Done".
- Result file card: base name `input-flat` + extension `.pdf`, plus size and page count:
  - With Option A (Flatten): `2 kB - 1 pages`.
  - With Option B (Make PDF uneditable): `195 kB - 1 pages`.
- Primary action: "Download" button (exact label "Download").
- Secondary action: "Export As" (opens export destinations; not clicked through to avoid account flows).
- "Or continue in" row: Compress, Merge, Annotate, Sign, Protect, plus "Show more" to reveal further tools.
- File management: "Add more files" (add another source) and "Start over" (clear and return to upload).
- Upsell/survey modules below the result (Pro trial prompt, use-case survey, suggested tools) — not part of the core flow.
- Screenshots: `competitor-result.png` (Option A), `competitor-result-uneditable.png` (Option B), `competitor-after-download.png` (post-download, unchanged result panel).

### 5. Download behaviour (competitor)

- Observed: YES, free guest download with no login or payment in this session (two consecutive conversions succeeded).
- Clicking "Download" fired a browser download event:
  - Option A file: suggested filename `input-flat.pdf`, 2,409 bytes on disk (saved as `competitor-output.pdf`).
  - Option B file: suggested filename `input-flat.pdf`, 199,825 bytes on disk (saved as `competitor-output-uneditable.pdf`).
- Naming pattern: `<source-basename>-flat.pdf` (source `input.pdf` → `input-flat.pdf`).
- No format/size prompt, no ZIP (single-file output), no forced share/print step before download.
- Post-download the result panel stays; user can continue to another tool, add files, or start over.

### 6. Reset / add-more / start-over behaviour (competitor)

- "Add more files": returns to a file-queue state so another source can be added.
- "Start over": clears the session back toward the upload state.
- "Or continue in …": sends the flattened output directly into another Smallpdf tool (not executed here to keep the audit to one tool).

### 7. Error and limit behaviour (competitor)

- Not exhaustively probed (to avoid quota abuse). Observed facts:
  - Landing states PDF/DOC/XLS/PPT/PNG/JPG as supported inputs.
  - No error was triggered by the valid 4 kB PDF fixture.
  - Smallpdf's usual guest free-task quota did NOT block these conversions; no paywall or login wall appeared in this run. Quota wording was not verified and is therefore marked unverified.
- Password-protected source, oversize, and multi-file edge cases were not tested on the competitor.

## Control inventory

### Competitor visible controls (labels verbatim where short)

| Location | Control | Type | Default / options | What happens |
| --- | --- | --- | --- | --- |
| Landing | "CHOOSE FILES" | Button (opens file picker) | — | Opens OS picker; also accepts drag-drop onto the zone |
| Landing | Dropzone text "or drop files here" | Hint | — | Indicates drag-drop works |
| Configure | File chip `input.pdf (4 kB)` with remove affordance | Status/removable chip | — | Shows queued source; remove icon clears it |
| Configure | Option "Flatten / Lock annotations in the PDF" | Radio card, selected by default | One of two cards | Keeps text selectable; merges fields/annotations |
| Configure | Option "Make PDF uneditable" | Radio card | One of two cards | Rasterises pages; text not selectable |
| Configure | "Continue" | Primary button | — | Starts flatten with the chosen option → result screen |
| Configure | "Add more files" | Secondary button | — | Adds another source file |
| Result | "Download" | Primary button | — | Downloads `<name>-flat.pdf` immediately |
| Result | "Export As" | Secondary button/menu | — | Offers export destinations (not executed) |
| Result | Continue-in tiles: Compress, Merge, Annotate, Sign, Protect, Show more | Buttons/links | — | Sends output to another tool (not executed) |
| Result | "Add more files" | Button | — | Queue more sources |
| Result | "Start over" | Button | — | Clear session, back to upload |
| Global | Top nav, Log In, Get Pro, language selector, footer tool list | Links/buttons | — | Navigation/upsell; not part of flatten flow |

Validation observed: none triggered for the valid fixture. No per-field validation exists on this screen beyond choosing one of the two cards.

### Our current workflow (Scribbleminds)

Public and app routes share the same workspace component. Both returned HTTP 200.

1. Landing (public `ours-public-landing.png`, app `ours-app-landing.png`):
   - H1 "Flatten PDF", "Supported files and limits" panel, "Choose PDF" button, "or drag files here" dropzone text.
   - Limit line: "One PDF up to 10 MB and 30 pages. · 1 file · 10 MB per file".
   - Supporting sections: how-it-works, on-device privacy, platform support, format/limits note, accessibility note, optional recipient-only sharing note, 3-step instructions, FAQs, related tools, guides.
2. Workspace after upload (`ours-workspace-configure.png`, `ours-workspace-form-mode.png`):
   - File chip: `input.pdf (3.8 KB)` with a "Clear selection" control.
   - Preview: rendered page image with zoom controls "−" (zoom out), "100%" indicator, "+" (zoom in), and a fit control; page indicator "1 page / Page 1 of 1".
   - "Upload again" secondary button; header "Reset tool" button.
   - "OUTPUT OPTIONS" panel with "Flattening mode" select: options "Make form entries permanent" (default value `form`) and "Render pages as images". Hint: "Form mode keeps searchable page text. Image mode removes selectable text, links, and interactive controls."
   - Primary action: "Flatten PDF" submit button (disabled until a file is present).
   - Limitations list (4 bullets: 10 MB/30 pages; form mode needs standard fields with saved appearances; image mode up to 144 dpi and drops interactivity; signatures may invalidate).
   - "Share privately" button opens a dialog (email + expiry + copy-link; sign-in link in new tab). Not submitted here.
3. Processing: runs locally; for this 1-page fixture completion was near-instant. No separate processing screenshot was capturable beyond the transition.
4. Result (`ours-result.png` for form mode, `ours-result-image-mode.png` for image mode):
   - Success text: "Your PDF is ready." plus "Your result" card: `input-flattened.pdf · 3.8 KB` (form) with "Download PDF" link; image-mode card shows the same basename with larger size.
   - "This tool processes files on your device." note persists.
   - "Download PDF" is a link (role link, name matches /Download PDF/).
   - Observed downloads: form mode → suggested `input-flattened.pdf`, 3,875 bytes (saved `ours-output.pdf`); image mode → suggested `input-flattened.pdf`, 43,358 bytes (saved `ours-output-image.pdf`). Single-file PDF, no ZIP, no prompts.
   - After result, "Upload again", "Reset tool", "Share privately", zoom controls, and the mode select remain reachable. "Reset tool" navigates back to `/app/flatten-pdf/` and restores the "Choose PDF" empty state (`ours-after-reset.png`).
5. Errors/limits (ours):
   - Header copy states: unlocked PDF only, 10 MB, 30 pages, standard fields, signatures warning.
   - Wrong-type probe: programmatically setting the file input to a `.txt` buffer produced no visible `alert` in this run (`ours-error-wrong-type.png` shows the empty state); the picker `accept=".pdf,application/pdf"` filters at the OS dialog level. Dedicated invalid-file messaging was therefore not observed and should not be claimed.
   - Encrypted/oversize/over-page-count cases were not re-probed here beyond the existing Playwright suite (which covers form flatten, image flatten with rotation, fill, redact, OCR paths).

## Gap analysis

### P0 (missing / broken)

- None for the core single-file flow: upload → choose mode → flatten → free download works on both routes without login, matching the competitor's free-guest outcome for this fixture.
- Competitor accepts office/image inputs (DOC, XLS, PPT, PNG, JPG) into the same entry point; ours accepts PDF only (`accept=".pdf,application/pdf"`). If scope intends PDF-only, this is not a bug — but the audit records the difference so scope stays explicit. Do not add office parsing as a silent stretch goal.

### P1 (usability)

1. Mode discoverability: competitor presents the two modes as two large radio cards with one-line consequence explanations before any action. Ours uses a compact dropdown ("Flattening mode") whose consequence hint is a single small line. Users comparing the two may miss the searchable-vs-image tradeoff.
2. Result naming/context: competitor shows `<name>-flat.pdf` with size AND page count (`2 kB - 1 pages`) plus "Done". Ours shows `input-flattened.pdf · 3.8 KB` with "Your PDF is ready." but no page count on the result card. Page count helps users verify nothing was dropped.
3. Continue journey: competitor offers one-click "Or continue in Compress / Merge / Annotate / Sign / Protect". Ours offers only "Share privately" after download; there is no next-tool handoff.
4. Multi-file: competitor has "Add more files" on configure and result. Ours is single-file by design (1 file limit); keep the limit but make the "1 file" ceiling visually unmissable at the dropzone (it already appears in small text).
5. Preview confidence: competitor skips preview entirely and leans on the Done card. Ours shows a real page preview with zoom — a strength to keep — but the zoom/fit controls are small icon buttons whose accessible names should be verified ("−"/"+" vs "Zoom out"/"Zoom in").

### P2 (polish)

- Competitor shows a transient "getting file ready" indicator; ours transitions quickly with no explicit preparing state — fine for small files, but a brief busy state helps large files.
- Competitor result has an "Export As" menu; ours has "Share privately" dialog instead (different privacy model — keep ours, do not copy theirs).
- Our wrong-type path is silent when bypassing the picker filter; a clear inline error ("This tool accepts one unlocked PDF…") would be more robust than relying on `accept` alone.
- Our image-mode output for the fixture (43 kB) is far smaller than competitor's image-mode output (200 kB) — expected given different raster settings (ours caps at 144 dpi per copy). Do not chase byte parity; verify legibility instead.

## Intern implementation spec (original wording — do not copy competitor copy)

Build or adjust only the `flatten-pdf` workspace. No new routes, no new engines, no competitor text or assets.

1. Keep the flow as-is: empty state → file chip + preview → output options → Flatten PDF → result card + Download PDF. Do not add steps.
2. Keep the two modes with current behaviour:
   - "Make form entries permanent": merge field appearances into page content; keep page text selectable; remove widget annotations so the output has no fillable fields.
   - "Render pages as images": rebuild each page as a static image at the documented ceiling (current copy says up to 144 dpi); carry over page size and rotation; drop text selectability, links, and widgets.
3. Keep limits exactly as defined: one PDF, PDF only, up to 10 MB and 30 pages, unlocked source. Keep the signature warning. Do not widen inputs to office/image formats in this task.
4. Small, safe UI improvements within the existing component (no redesign):
   - Make the mode consequence impossible to miss: keep the select, but render the two consequences as plain helper text under it in full sentences, e.g. "Permanent-form keeps words selectable." and "Image pages look the same but words cannot be selected or copied." Use your own words; keep the existing hint as the source of truth.
   - Add the page count to the result card alongside name and size, e.g. "input-flattened.pdf · 3.8 KB · 1 page". Derive it from the actual output.
   - Keep "Download PDF" as the primary result action with the current filename pattern `<source>-flattened.pdf`. Keep "Share privately", "Upload again", and header "Reset tool" behaviours unchanged.
   - Ensure zoom controls have clear accessible names (e.g. "Zoom out", "Zoom in", "Fit to view") and visible focus states; keep keyboard operation for the select, all buttons, and the download link.
5. Responsive + keyboard/accessibility:
   - Mobile (≤ 360 px): stack preview above options; keep Choose/Upload/Flatten/Download reachable without horizontal scroll; keep the result card fully visible.
   - Keyboard: tab order Choose → mode select → Flatten → Download → Share → Upload again → Reset; Enter/Space activate; Esc closes the share dialog.
   - Announce via a polite live region: file accepted, flattening started/completed, download ready, errors.
   - Maintain contrast and focus rings per the site tokens; do not shrink the mode hint below readable size.
6. Edge cases to handle and message with original copy:
   - No file + Flatten pressed: keep the action disabled; do not show an error.
   - Non-PDF dropped/selected: show an inline error such as "Choose one unlocked PDF to continue." and keep the previous state.
   - Locked/encrypted PDF: "This PDF needs a password. Unlock it first, then try again."
   - Over 10 MB or over 30 pages: state which ceiling was hit and keep the file chip so the user can replace it.
   - Zero field appearances in form mode: still succeed (output equals flattened content) — do not error just because there was nothing to merge.
   - Digitally signed source: keep the existing warning that flattening can invalidate signatures; do not block.
7. Do not add: multi-file queue, office/image input parsing, "Export As" to third parties, next-tool handoff, or any account/login step. Do not change the download filename pattern or add prompts/ZIP.

## Acceptance checklist

- [ ] Guest can complete form mode on `/app/flatten-pdf/` and `/pdf-tools/flatten-pdf/` with the audit fixture and download `<source>-flattened.pdf` with no login.
- [ ] Guest can complete image mode and download a PDF whose pages preserve size/rotation, with no selectable text or widgets.
- [ ] Mode select defaults to permanent-form; both options show plain-language consequences; selection persists until reset.
- [ ] Result card shows filename, byte size, and actual page count.
- [ ] Preview with zoom in/out and fit works by mouse, touch, and keyboard; controls have accessible names and focus states.
- [ ] "Upload again" replaces the source; header "Reset tool" returns to the empty Choose state at the same route.
- [ ] "Share privately" opens its dialog and can be closed via Esc/Close without losing the result.
- [ ] Non-PDF, locked, oversize, and over-page-count inputs each show a distinct inline message and no download link appears.
- [ ] No network upload occurs during flatten (local-only); existing privacy note remains.
- [ ] Mobile 360 px shows no horizontal scroll and all actions remain reachable.

## Evidence and blockers

- Fixture: `.scratch/workflow-audits/flatten-pdf/input.pdf` (3,859 bytes).
- Our outputs: `.scratch/workflow-audits/flatten-pdf/ours-output.pdf` (form, 3,875 bytes, `input-flattened.pdf`), `.scratch/workflow-audits/flatten-pdf/ours-output-image.pdf` (image, 43,358 bytes).
- Competitor outputs: `.scratch/workflow-audits/flatten-pdf/competitor-output.pdf` (Flatten option, 2,409 bytes, `input-flat.pdf`), `.scratch/workflow-audits/flatten-pdf/competitor-output-uneditable.pdf` (uneditable option, 199,825 bytes).
- Screenshots and captures (23 files in `.scratch/workflow-audits/flatten-pdf/`; 18 PNG screenshots + 5 PDFs including the input fixture):
  - Competitor: `competitor-landing.png`, `competitor-landing2.png`, `competitor-after-upload.png`, `competitor-configure.png`, `competitor-configure-full.png`, `competitor-configure-uneditable.png`, `competitor-processing-result.png`, `competitor-result.png`, `competitor-result-uneditable.png`, `competitor-after-download.png`.
  - Ours: `ours-public-landing.png`, `ours-app-landing.png`, `ours-workspace-configure.png`, `ours-workspace-form-mode.png`, `ours-result.png`, `ours-result-image-mode.png`, `ours-after-reset.png`, `ours-error-wrong-type.png`.
- Competitor download observed: YES — free guest download, no login/paywall encountered in this session for either flatten option.
- Blockers / unverified:
  - In-app browser attachment unavailable (`browser.not_attached`); flows were verified via headless Playwright + fetches instead of the attached desktop browser. Screenshots are full-window Playwright captures, not in-app tab captures; processing transition was too fast to capture as a distinct state.
  - Competitor "Export As" destinations, "continue in …" handoffs, quota/rate limits, encrypted/oversize handling, and multi-file behaviour were not exercised (out of scope / would risk quota or account flows). Treat those steps as unverified.
  - Our wrong-type inline error was not observed when setting a `.txt` buffer programmatically (picker `accept` filter applies); do not claim a specific error string exists until verified through a real drop.
  - No credentials used; no accounts created; no payments made. Copy above is paraphrased.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
