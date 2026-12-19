# pdf-bates audit findings

## BUG-1: Stamping a password-protected PDF reports success but the download is corrupt

- **Severity:** Medium (silently corrupted output; the file cannot be opened by any viewer, even with the original password)
- **Routes:** `/app/pdf-bates/` and `/pdf-tools/pdf-bates/`
- **Fixture:** `.scratch/pdf-edge-corpus/files/protected.pdf` (identical to `tests/fixtures/protected.pdf`, opens with password `secret`)
- **Steps:**
  1. Open either route and choose `protected.pdf`.
  2. The preview pane says "Preview unavailable. You can still process this file." and no error appears.
  3. Keep the default prefix `DOC` and select Stamp Bates Numbers.
  4. The panel reports "PDF ready / 1 page updated" and offers `protected-bates.pdf`.
  5. Download it and open it.
- **Expected:** A clear error and no download, like other PDF tools in the product ("This PDF is encrypted. Choose an unlocked copy and try again."), or a stamp that is readable after entering the password.
- **Actual:** A download is produced with the success message "1 page updated". The file is still encrypted but rejects the original password: PDF.js raises `PasswordException: Incorrect Password` with `secret` (the password that opens the input), and `PasswordException: No password given` without a password. PDF.js also logs `FormatError: Unknown compression method in flate stream`, `XRef.parse - Invalid "Root" reference`, and `Indexing all PDF objects`, so the output is structurally damaged.
- **Console error:** no browser console error/pageerror/failed request is emitted; the failure only shows when the download is reopened. Reopen diagnostics: `PasswordException: Incorrect Password` (with the correct password) plus the PDF.js format/XRef warnings above.
- **Screenshots:** `shots/protected-app.png`, `shots/protected-landing.png`
- **Artifacts:** `downloads/repro-protected-app.pdf`, `downloads/repro-protected-landing.pdf`, `audit-report.json`

## Coverage (no other reproducible bugs)

- Full corpus on both routes (`simple-3p`, `mixed-sizes`, `rotated`, `images`, `tables`, `acroform`, `attachment`, `scanned`, `one-page`, `twelve-pages`, `sixty-pages`, `blank-mixed`, `corrupt`, `zero-byte`, `not-a-pdf`, `protected`): 12 accepted PDFs on both routes reopened and verified with sequential `DOC-00001…` codes on every page and unchanged page counts; corrupt/zero-byte/not-a-pdf show an error and produce no download.
- Only control present is Bates prefix (`input[name=text]`, maxlength 32). Cases: default, EXH, empty (falls back to DOC), spaces only, 32 chars, 64+ chars, unicode, special characters, trailing hyphen, page-range-like `1-3`, negative-like `-1`, 40 digits, leading zero. All preview and download stamps verified; no crash.
- Layout at 1440x1000 and 390x844, empty and with a result: no horizontal overflow.
- Reset control returns the workspace to the empty state.
- 230 automated cases, 4 failed, all the same protected-input issue above.
