# fill-pdf-form audit findings

Routes: /pdf-tools/fill-pdf-form/ and /app/fill-pdf-form/
Server: http://127.0.0.1:4361 (shared, already running)
Viewports: 1440x1000 desktop, 390x844 mobile

## Bug 1 - Dropdowns with separate export value and display text lose the existing value on save

Severity: Medium (silent data loss)

Fixture: `.scratch/pdf-audit/fill-pdf-form/fixtures/dropdown-display.pdf`
(one dropdown `state` with `/Opt [[(CA) (California)] [(NY) (New York)]]` and `/V (CA)`,
plus one plain text field `note`)

Steps:
1. Open http://127.0.0.1:4361/pdf-tools/fill-pdf-form/
2. Choose `dropdown-display.pdf`.
3. Look at the State dropdown: it shows "Choose an option", not "California".
4. Without touching the dropdown, click "Save filled PDF" and download the file.
5. Reopen the download with pdf-lib or pdf.js.

Expected: the dropdown shows the current value (California) and the saved copy keeps `/V = CA`.
Actual: the dropdown shows "Choose an option" (`select.value === ''`), and the untouched
field is cleared on save (`/V` removed; pdf.js reports `fieldValue: []`). If the user instead
picks "New York", the saved export value becomes the display text `New York` instead of `NY`.

Cause: the panel is built from `getOptions()` (display text) while `getSelected()` returns the
export value; `apply()` then calls `field.clear()` when the select value is empty
(`src/tools/pdf/fill-form-workspace.ts` lines 94-104).

Console error: none.

Screenshot: `.scratch/pdf-audit/fill-pdf-form/shots/dropdown-display-loaded.png`
Verification output: `.scratch/pdf-audit/fill-pdf-form/downloads/dropdown-display-filled.pdf`,
`.scratch/pdf-audit/fill-pdf-form/downloads/dropdown-display-picked.pdf`

## Bug 2 - Mobile: sticky "Save filled PDF" bar is clipped at the bottom of the viewport on first view

Severity: Low (visual)

Fixture: `.scratch/pdf-audit/fill-pdf-form/fixtures/multi-field.pdf` (or the corpus `acroform.pdf`)

Steps:
1. Open http://127.0.0.1:4361/pdf-tools/fill-pdf-form/ (or /app/fill-pdf-form/) at 390x844.
2. Choose a fillable PDF and do not scroll.

Expected: the primary action is either fully visible at the bottom of the viewport or not shown yet.
Actual: the sticky `.fill-actions` bar is clamped to the top of the `<form>` (top 825px, height 64px in an
844px viewport), so only ~11px of the 48px "Save filled PDF" button is visible and it overlaps the
"Applicant name" label/control of the first field. Scrolling makes it fully visible.
Reproduced on both routes.

Console error: none.

Screenshot: `.scratch/pdf-audit/fill-pdf-form/shots/mobile-viewport-initial.png`
Measurements: `.scratch/pdf-audit/fill-pdf-form/mobile-sticky.mjs` output
(initial: save top 833, bottom 881, viewport 844).

## Checked and passing

- Corpus: acroform accepted (3 controls). Every other corpus file rejected with the expected message
  (no-fields PDFs, 60-page cap, encrypted, corrupt, zero-byte, not-a-pdf, CSV/HTML/TXT/MD, >10 MB).
  Same results on both routes.
- Field types: text, multiline text, checkbox (check/uncheck), dropdown (select/clear), radio group,
  maxLength truncation, 400-char and 549-char values, Latin-1 unicode (José Müller), special chars
  (O'Brien & <Sons> "quoted" € – ½).
- Skips: read-only, option list, push button, multiselect dropdown are listed in the skipped notice.
- Save/download: every downloaded PDF re-opened with pdf-lib and pdf.js; values written, page count kept
  (1, 3 and 30-page forms), fields stay editable. CJK values fail with the "unsupported characters"
  message and the form recovers after fixing the value.
- Reset: Start over, app reset, Upload again/replace, retry invalid then valid.
- Export As PNG works. No console errors or page errors in any stable flow.
- Layout: no horizontal overflow at 1440x1000 or 390x844 on either route.
