# Watermark PDF — competitor workflow audit

- Title: Watermark PDF
- Slug: `watermark-pdf`
- Category: PDF (stamps / page tools)
- Scribbleminds public route: `/pdf-tools/watermark-pdf/`
- Scribbleminds `/app/` route: `/app/watermark-pdf/`
- Competitor: Smallpdf
- Competitor URL actually used: `https://smallpdf.com/watermark-pdf` (landing), workspace observed at `https://smallpdf.com/watermark-pdf#r=watermark` → `#r=annotate` after upload
- Fixture used: `.scratch/workflow-audits/watermark-pdf/input.pdf` (generated 3-page labelled PDF via pdf-lib: "Watermark fixture — Page N of 3", 1,868 bytes, 3 pages)
- Access state: guest (no login, no payment, no account created)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All competitor steps below were observed via headless Chromium (Playwright) against the live Smallpdf page on 2026-12-10, plus the landing-page copy. Wording is paraphrased; only short control labels are quoted.

### 1. Landing / upload screen

- Page headline presents a watermark tool for PDF documents with a prominent file-picker button ("Choose Files") and an "or drop files here" drop zone.
- A format strip states accepted inputs: PDF, DOC, XLS, PPT, PNG, JPG (displayed as "Add PDF, image, Word, Excel, and PowerPoint files" with a "Supported formats" list).
- A 4-step guide is shown: (1) drag/drop the PDF into the tool, (2) type the watermark text, (3) adjust appearance (font, size, colour, opacity), (4) finish to download or share.
- Supporting sections describe use cases (mark confidential/draft, ownership, branding) and assurances (works on desktop/mobile browsers, no install, encrypted transfer, auto-deletion of files).
- FAQ entries state: any short text label can be used; this tool is text-watermarks only (image/logo watermarks are directed to a different editor tool); free use has usage limits and a paid tier removes them; the mark is applied to every page automatically; batch use is possible by selecting several files at once.

### 2. Post-upload workspace (editor studio)

- Uploading `input.pdf` navigated the tab to `#r=watermark` and then `#r=annotate`: a full editor studio, not a single-purpose dialog.
- Top bar (left → right): document name chip ("input" + ".pdf"), "Save to Smallpdf", tool-group shortcuts, "Share" (submit-style), "Download" (submit-style).
- Left rail tool list: "Edit & Annotate", "Fill & Sign", "Organize Pages", "Edit Text", "Recognize text", "Add text", "Draw", "Highlight", "Shape", "Redact", "Image", "Watermark" (active), "Crop".
- Centre: page canvas viewer showing the uploaded pages, thumbnail/page dots "1 2 3", an "add files" tile ("Add PDF, image, Word, Excel, and PowerPoint files"), page navigation ("Previous page", numeric page input default `1`, "/ 3", "Next page"), zoom percentage (observed `104%` then `141%`).
- Right panel (Watermark mode): header "Watermark", "TEXT" label with a single-line text box, "FONT" label with a font combobox (default `Arial`), a size control (number input default `48` with decrement/increment steppers and a "Size" accessible name), a "TEXT COLOR" swatch group (observed swatches named Black / White / Gray / Red, plus additional swatches), an "OPACITY" control (observed `50%`), and two action buttons: "Apply changes" and "Discard changes", plus a "Close" button for the panel.
- Interaction observed: typed `DRAFT` into the text box, clicked "Apply changes". The viewer kept all 3 pages; zoom level text changed. Screenshot captured each state.

### 3. Processing state

- No separate full-page "processing" spinner screen was observed. Applying the watermark updated the editor in place (URL moved to `#r=annotate`). The panel closed/returned to the annotate toolbar after applying.

### 4. Result / download / share

- Clicked the top-bar "Download" button. A browser download event fired immediately with suggested filename `input.pdf` (9,779 bytes, 3 pages — larger than the 1,868-byte input, consistent with a burned-in annotation). No login wall, payment wall, or usage-blocker appeared in this guest session.
- After download, the editor remained open and a satisfaction-survey prompt appeared ("How satisfied are you with editing your document?").
- The "Share" button was visible but was NOT clicked through (to avoid creating accounts or hosted links); Smallpdf share/save-to-account behaviour is therefore unverified in this audit.
- Reset / add-more: an add-files tile and the left rail remain available; selecting the Watermark tool again re-opens the panel with "Apply changes / Discard changes". Multi-file batch upload (same mark across several PDFs, per FAQ) was not exercised.

## Control inventory (competitor, as observed)

| Control | Type | Default / options | What happens |
|---|---|---|---|
| Choose Files / drop zone | file picker + drop target | accepts PDF, DOC, XLS, PPT, PNG, JPG | opens file dialog; dropping `input.pdf` enters editor |
| Watermark (left rail) | tool mode button | part of ~12 edit tools | opens the right-side watermark panel |
| TEXT box | single-line text input | empty; observed accepting `DRAFT` | sets the stamp wording |
| FONT | combobox | `Arial` | changes typeface of the stamp |
| Size | number input + steppers | `48` | changes stamp size |
| TEXT COLOR swatches | colour radio/swatch group | Black, White, Gray, Red (+ more swatches) | changes stamp colour |
| OPACITY | percentage control | `50%` | changes stamp transparency |
| Apply changes | button | — | burns the stamp into the preview/pages |
| Discard changes | button | — | abandons panel edits |
| Close (panel) | button | — | closes watermark panel |
| Previous / Next page, page number input | pager | `1 / 3` | moves between pages |
| Zoom % | viewer control | ~104% | scales the preview |
| Share | submit button | — | not tested (account/hosting implications) |
| Download | submit button | — | downloaded `input.pdf` (9,779 B, 3 pp) with no paywall this session |
| Add-files tile | button | — | add more source files |

## Download behaviour (competitor)

- Observed: yes, free guest download with no signup/payment.
- Filename: `input.pdf` (source basename preserved; no `-watermarked` suffix in this flow).
- Size: 9,779 bytes for the 3-page fixture (input was 1,868 bytes).
- Format: single PDF (not a ZIP). No format/size prompt was shown.
- Share / Print / Continue actions: "Share" and "Save to Smallpdf" were visible but not executed; print and continue flows were not observed.

## Errors and limits (competitor)

- Landing FAQ discloses free-usage limits and a paid unlimited tier, but no limit was hit with a single 3-page file in this session.
- Text-only scope: image/logo watermarks are explicitly out of scope for this tool (directed elsewhere).
- Batch: FAQ describes selecting multiple files for one shared mark; not tested.
- Encrypted/password files, oversized files, and Pro paywall states were not exercised (no credentials, no payment).

## Our current workflow (Scribbleminds, verified headless)

Tested at `http://127.0.0.1:4321/pdf-tools/watermark-pdf/` and `/app/watermark-pdf/` with the same `input.pdf`. Both routes render the same `BrowserWorkflow` form; the public page adds marketing sections below it.

### Upload screen

- Drop zone with document icon, "Choose PDF" button (disabled until client JS hydrates, then enabled), "or drag files here" hint, and format line "PDF (.pdf) · 1 file · 20 MB per file".
- Hidden file input: `accept=".pdf,application/pdf"`, single file only.
- After selecting `input.pdf`, a selection line appears ("input.pdf · 1.8 KB") with a "Clear selection" button (hero state), and the workspace section unhides.

### Configure / workspace screen

- Left: preview column with a PDF.js page canvas per page ("Page 1 of 3" etc.), a preview toolbar (Zoom out `−`, zoom label `100%`, Zoom in `+`, `Fit`, page count `3 pages`), file meta line ("input.pdf (1.8 KB)"), and an "Upload again" secondary button.
- Right: panel headed "Add watermark" with an "Output options" fieldset containing exactly one field:
  - "Watermark text" — required single-line text input (`maxlength=80`, hint "For example, DRAFT or CONFIDENTIAL.").
- Below: primary submit "Add watermark", a `role=status` line, an error-summary region, a hidden results section, and a workspace-meta box: "This tool processes files on your device." plus 4 limitation bullets (one PDF up to 20 MB / 100 pages; unlocked PDFs only; single line of Latin text + common punctuation up to 80 chars, output up to 80 MB; bookmarks/forms/signatures may not carry over).
- Header chrome: header "Reset tool" button (`data-app-reset`), rail/nav links. No font, size, colour, opacity, position, rotation, or page-range controls. No live watermark overlay: the preview shows the *source* pages, not the stamped result.

### Processing and result

- Clicking "Add watermark" with `DRAFT` produced status "Your PDF output is ready to download." and a result row: `input-watermarked.pdf · 2.7 KB` with a "Download PDF" link (`download="input-watermarked.pdf"`, blob URL) and a "Share privately" secondary button.
- Download verified: saved `input-watermarked.pdf` (2,805 bytes, 3 pages via pdf-lib).
- "Share privately" opens the standard share dialog (recipient email, expiry, copy-link); the share submit was not executed in this audit.
- Reset paths: "Upload again" (workspace), "Clear selection" (hero state), header Reset tool button.

### Validation observed

- Empty text + submit → error summary "Check the highlighted fields." and field error "Please fill out this field." (native required bubble path).
- Over-length input is blocked by `maxlength="80"` at the input level (typing an 81-char string is truncated; no custom message observed).
- Non-embeddable glyphs (tested `CONFIDENTIEL héllo ✓`) → processor error "Some characters are unavailable in the watermark font. Use Latin text and common punctuation." No result row is produced.
- Encrypted PDFs: documented as must-unlock-first; no locked fixture was executed in this audit.

## Gap analysis

### P0 — missing / broken (must fix for parity of the core job)

1. No live watermark preview. The user types blind and must download to check placement/legibility. Competitor shows the stamp on the page before download. Minimum fix: render the pending text as a translucent diagonal overlay on each preview-page canvas (or as an absolutely-positioned layer synced to zoom), updating on every keystroke.
2. Fixed, undiscoverable appearance. Ours always stamps one style (diagonal, slate-grey, ~30% opacity, auto-scaled); the page never states the angle/colour/opacity, so users cannot predict the output. Minimum fix: document the exact appearance next to the input ("Centred diagonal stamp, translucent grey — preview shows placement") even if customization stays out of scope.
3. Single-file only vs competitor batch. Competitor FAQ supports stamping several PDFs at once. If batch stays out of scope, say so explicitly near the drop zone ("One PDF at a time") — currently only implied by "1 file".

### P1 — usability (should fix)

1. No character counter. `maxlength=80` silently truncates; add a live `n / 80` counter and keep the Latin/punctuation guidance visible.
2. Error for unsupported characters arrives only after processing. Pre-validate on input (same rule the processor uses) and surface the message inline without requiring a run.
3. No page-scope choice. Competitor stamps all pages too, but its editor implies per-page editing; our "every page" behaviour should be restated in the panel ("Applied to all 3 pages") using the live page count.
4. Zoom/pager is preview-only. If a preview overlay is added, it must track zoom/fit and page navigation; otherwise users will misjudge clipping of long phrases.

### P2 — polish (nice to have)

1. Result row could echo the stamp text used ("Stamped with “DRAFT”") to aid confirmation before sharing.
2. Filename pattern `input-watermarked.pdf` is good and clearer than the competitor's bare `input.pdf`; keep it.
3. Consider future optional customization (size/opacity/position) only as a separate scoped change — do NOT bolt a full editor onto this tool in the P0 pass.

## Intern implementation spec (original wording — do not copy competitor copy)

Build in `watermark-pdf` only. No source-code changes outside this tool's definition, workspace strings, and its preview overlay unless shared components require a generic prop.

### Screen 1 — Upload (keep, one copy tweak)

- Keep: drop zone, "Choose PDF", "or drag files here", "PDF (.pdf) · 1 file · 20 MB per file", selection line + "Clear selection".
- Change: under the format line add one sentence: "One PDF at a time — the stamp is applied to every page." (Original wording; do not borrow competitor phrasing.)

### Screen 2 — Workspace (main change)

- Keep the two-column layout (preview left, panel right on desktop; stacked on mobile).
- Panel contents, in order:
  1. Heading "Add watermark".
  2. "Output options" fieldset with the existing "Watermark text" input (required, `maxlength=80`, hint "For example, DRAFT or CONFIDENTIAL.").
  3. NEW: character counter `0 / 80` bound to the input (updates on input, `aria-live="polite"`, `aria-describedby` includes it).
  4. NEW: appearance note (static text): "Preview shows placement. The saved stamp is a centred diagonal mark in translucent grey, auto-sized to fit each page."
  5. NEW: scope note (dynamic): "Applied to all N pages." where N is the loaded page count.
  6. Primary button "Add watermark" (existing). Disabled until a file is selected AND the trimmed input is non-empty; re-validate on each keystroke.
  7. Status / error-summary / results regions (existing behaviour).
- Preview overlay (new):
  - For each rendered preview page, draw the current trimmed input as a single-line diagonal overlay centred on the page, translucent grey, auto-shrunk to fit (reuse the processor's sizing rule qualitatively; exact pixel match is not required, but long strings must visibly shrink rather than clip).
  - Empty input → no overlay and a faint placeholder state is NOT a watermark; show nothing.
  - Overlay must re-render on: text input, zoom change, fit, page navigation, rotation-aware page sizes.
  - Pages with landscape/rotated dimensions keep the overlay diagonal relative to the visible page (match processor's rotation handling).

### Screen 3 — Result (keep + one tweak)

- Keep: status "Your PDF output is ready to download.", result row `«stem»-watermarked.pdf · «size»`, "Download PDF" link with `download` attribute, "Share privately" button, "Upload again".
- Add: small confirmation line under the filename: `Stamped with “«text»” on all N pages.` (text truncated to 80 chars; escape HTML).

### Validation and edge cases

- Empty/whitespace-only → inline field error "Enter the text to stamp across each page." and summary "Check the highlighted fields."; no processing.
- Over 80 chars → prevented by `maxlength` + counter shows `80 / 80`; if a longer value arrives programmatically, processor message stands: "Enter one line of watermark text, up to 80 characters."
- Control characters / line breaks → same 80-char message (single line only).
- Glyphs missing from the embedded bold font (e.g. CJK, emoji, some accented letters) → "Some characters are unavailable in the watermark font. Use Latin text and common punctuation." Show inline on the field AND in the summary; do not clear the user's text.
- Encrypted PDF → keep current guidance ("Use an unlocked PDF. Password-protected files need to be unlocked first.") with a link to Unlock PDF.
- >20 MB or >100 pages → existing file-group error; overlay never renders; result never produced.
- Output near/over 80 MB → surface the processor failure verbatim in the summary region.
- `prefers-reduced-motion`: overlay updates instantly with no animation. Colours must meet contrast for UI text (the translucent overlay itself is exempt as document content, but the counter, notes, and errors must meet text contrast).

### Responsive

- ≤768 px: preview stacks above the panel; overlay remains legible at 320 px width; toolbar buttons (`−`, `+`, `Fit`) stay ≥44 px targets; counter and notes wrap without horizontal scroll.
- Desktop: preview and panel side by side; overlay scales with zoom up to 200% without clipping outside the page canvas.

### Keyboard / accessibility

- All controls reachable by Tab in order: Choose PDF → preview zoom controls → text input → Add watermark → Download PDF → Share privately → Upload again.
- Text input keeps `label`, `aria-describedby` (hint + counter + error), `required`, `maxlength=80`.
- Overlay layer is `aria-hidden="true"` (decorative; the input is the source of truth).
- Status uses `role="status"`; errors use `role="alert"` + summary focus management (existing pattern).
- Zoom buttons retain accessible names ("Zoom out", "Zoom in", "Fit to width"); counter announces politely, not on every keystroke aggressively (debounce announcements ~500 ms or announce only at 70/80 chars and on error).

## Acceptance checklist

- [ ] Uploading the 3-page fixture shows 3 preview pages, page count, zoom controls, and file meta.
- [ ] Typing text immediately renders a diagonal translucent overlay on every preview page; clearing the input removes all overlays.
- [ ] Counter shows `n / 80` and updates per keystroke; `maxlength` still caps at 80.
- [ ] "Add watermark" is disabled with no file or empty/whitespace text, enabled otherwise.
- [ ] Submitting `DRAFT` yields "Your PDF output is ready to download." + `input-watermarked.pdf` download that opens as 3 pages with a visible diagonal stamp.
- [ ] Empty submit shows the empty-text error; unsupported glyphs show the Latin/punctuation error; both appear inline and in the summary.
- [ ] Scope note reads "Applied to all 3 pages." for the fixture.
- [ ] Appearance note describing the centred diagonal translucent grey stamp is visible without scrolling past the input on desktop.
- [ ] Keyboard-only flow (upload via file dialog, type, Enter to run, download) works; overlay is `aria-hidden`.
- [ ] At 360 px width there is no horizontal scroll and the overlay stays inside each page.
- [ ] No competitor copy, images, or styles were added; all new strings are original.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/watermark-pdf/`):
  - `ours-public.png` — public landing + tool hero (initial state).
  - `ours-app.png` — app route (initial state).
  - `ours-configured.png` — fixture selected (selection line visible).
  - `ours-workspace.png` — workspace with `DRAFT` typed, preview pages + zoom toolbar visible.
  - `ours-result.png` — result row `input-watermarked.pdf · 2.7 KB` + Download/Share actions.
  - `ours-error-long.png` — long-input state capture.
  - `competitor-landing.png` — Smallpdf landing.
  - `competitor-workspace.png`, `competitor-configured.png`, `competitor-typed.png`, `competitor-applied.png`, `competitor-download.png`, `competitor-after-download.png` — editor, panel, typed/applied states, post-download state.
- Downloads observed:
  - Ours: `ours-download.pdf` (saved as `input-watermarked.pdf`, 2,805 bytes, 3 pages) — YES.
  - Competitor: `competitor-download-file.pdf` (suggested name `input.pdf`, 9,779 bytes, 3 pages, guest, no paywall) — YES.
- Fixture: `input.pdf` (1,868 bytes, 3 labelled pages, pdf-lib generated).
- Blockers / unverified:
  - The task's in-app attached browser was unavailable (`browser.not_attached`); all interaction was performed via headless Chromium (Playwright) instead. No screenshots were taken with the in-app browser tool.
  - Competitor "Share" / "Save to Smallpdf" (account-hosted) flows were deliberately not executed (no credentials, no accounts).
  - Competitor batch multi-file stamping, non-PDF inputs (DOC/XLS/PPT/PNG/JPG), encrypted/oversized files, and any logged-in or Pro paywall states were not exercised.
  - Our share-private-link submit and locked-PDF rejection paths were not executed end to end; documented from definition copy and processor rules.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
