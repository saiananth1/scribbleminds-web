# pdf-reverse audit findings

## BUG-1: Download filename in the copy is `-reversed.pdf`, but the actual file is `-reverse.pdf`

- **Severity:** Minor (wrong user-facing filename in two copy locations; the download itself is correct)
- **Routes:** `/pdf-tools/pdf-reverse/` (landing guide and FAQ); download observed on both `/pdf-tools/pdf-reverse/` and `/app/pdf-reverse/`
- **Fixture:** `.scratch/pdf-edge-corpus/files/one-page.pdf` (also reproduced with `simple-3p.pdf`, `twelve-pages.pdf`, etc.)
- **Steps:**
  1. Open `/pdf-tools/pdf-reverse/` and read the "A back-to-front handout, fixed" guide: "download the -reversed.pdf copy".
  2. Read the FAQ "What happens to a single-page PDF?": "the download still carries a -reversed.pdf name".
  3. Choose `one-page.pdf` and select Reverse Pages, then download the result.
- **Expected:** The downloaded file is named `one-page-reversed.pdf`, as the copy promises.
- **Actual:** The downloaded file is named `one-page-reverse.pdf` (the link is `aria-label="Download one-page-reverse.pdf"`). All other multi-page fixtures behave the same: `simple-3p-reverse.pdf`, `twelve-pages-reverse.pdf`, `sixty-pages-reverse.pdf`.
- **Console error:** none
- **Screenshot:** `.scratch/pdf-audit/pdf-reverse/shots/copy-reversed-filename.png`
- **Evidence:** `.scratch/pdf-audit/pdf-reverse/results.json` (`filename` fields), downloaded outputs under `.scratch/pdf-audit/pdf-reverse/downloads/`

## Coverage (no other reproducible bugs)

- Corpus on both routes: `simple-3p`, `mixed-sizes`, `rotated`, `images`, `tables`, `acroform`, `attachment`, `scanned`, `one-page`, `twelve-pages`, `sixty-pages`, `blank-mixed` all accepted; every download reopened and verified page count unchanged, per-page text in exact reverse order, page sizes and rotations mirrored. A combined multi-feature PDF (images + tables + rotated + form, 7 pages) also verified.
- `protected`, `corrupt`, `zero-byte`, `not-a-pdf`: clear "Could not read … as an unlocked PDF." error, no download.
- Controls: file chooser click, Upload again, Reverse Pages, Download, Export As (PNG single page, JPG multi-page ZIP), Print (1, 3 and 60 pages incl. the 30-page guard), Delete result, zoom in/out/fit, Export menu Escape, submit with no file.
- Layout at 1440x1000 and 390x844 on both routes (initial, workspace, result): no horizontal overflow, no clipped or unreachable controls.
- No console errors, pageerrors, or meaningful failed requests during any run (the only entries were PDF.js parser warnings for the intentionally corrupt fixture and an aborted lazy preview image on navigation).
