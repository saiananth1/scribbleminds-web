# pdf-add-date audit findings (fresh run)

Routes: `/pdf-tools/pdf-add-date/`, `/app/pdf-add-date/` on http://127.0.0.1:4361
Corpus: `.scratch/pdf-edge-corpus/files`
Scripts: `audit-fresh.mjs`, `protected-check.mjs` (this folder)
Evidence: `protected-check.json`, `audit-fresh-report.json`, `downloads-fresh/`, `shots/`

## 1. [major] Locked PDF is silently accepted and the download cannot be opened

- Fixture: `.scratch/pdf-edge-corpus/files/protected.pdf` (copy of `tests/fixtures/protected.pdf`, user password `secret`)
- Steps:
  1. Open `/app/pdf-add-date/` (same on `/pdf-tools/pdf-add-date/`).
  2. Choose `protected.pdf`.
  3. Click **Stamp Date**.
  4. Click the `protected-add-date.pdf` download and try to open it.
- Expected: the tool refuses with a notice naming the file ("Anything that is not an unlocked PDF is refused with a notice naming the file" - FAQ on the landing page), or at minimum an output that still opens with the original password.
- Actual: no notice anywhere; the preview is blank (0 pages, no error), the result says "1 page updated" and offers `protected-add-date.pdf` (1316 bytes). The output keeps an `/Encrypt` dictionary but opens with no password at all - `secret` (correct for the input), `password` and `owner` all give `PasswordException: Incorrect Password`. pdfjs also warns about invalid streams / invalid Root reference while parsing it.
- Console error: none in the app; opening the output with pdfjs fails with `PasswordException: Incorrect Password`.
- Screenshots: `shots/protected-app-preview.png`, `shots/protected-app-result.png`, `shots/protected-landing-preview.png`, `shots/protected-landing-result.png`

## 2. [minor] Default "today" uses the UTC date, not the user's local date

- Fixture: `simple-3p.pdf`
- Steps: open `/app/pdf-add-date/` in a context with timezone `America/Los_Angeles` and clock set to `2026-03-10T23:30:00-07:00`; choose `simple-3p.pdf`; leave **Date label** empty.
- Expected: the current local calendar date, `2026-03-10`.
- Actual: preview (and stamp) show `2026-03-11`, because the default comes from `new Date().toISOString().slice(0, 10)` (UTC). East of UTC it can likewise show yesterday's date.
- Console error: none.
- Screenshot: `shots/fresh-timezone-default-date.png`

## Coverage that passed

- 12 readable corpus PDFs (simple-3p, mixed-sizes, rotated, images, tables, acroform, attachment, scanned, one-page, twelve-pages, sixty-pages, blank-mixed): download re-opened with pdf-lib and pdfjs - page count kept, date text present on every page at the expected top position (rotation/crop aware), original text preserved, form fields and attachments preserved.
- corrupt / zero-byte / not-a-pdf: error naming the file, no download.
- Date label: empty default, custom ISO date, free label, invalid calendar dates (`2026-02-31`, `2026-13-45`) stamped verbatim, unicode sanitized to spaces as documented, markup characters, 32-char label, maxlength enforced while typing, clearing falls back to today.
- No other stamp controls exist for this tool (only file + Date label).
- Non-PDF inputs (.md/.txt/.csv) on both routes: error, no download. Run button stays hidden until a file is chosen.
- No console errors, page errors or failed requests in any run.
- Layout at 1440x1000 and 390x844 (both routes, empty/file/result states): no horizontal overflow, no offscreen or clipped controls. Mobile stamp run verified end to end.
