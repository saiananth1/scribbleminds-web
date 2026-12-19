# pdf-extract-odd-even audit

Routes: `/pdf-tools/pdf-extract-odd-even/`, `/app/pdf-extract-odd-even/` on http://127.0.0.1:4361

## Coverage
- 16 corpus PDFs x odd/even = 32 runs (desktop 1440x1000). 21 successful extractions were re-opened and
  verified page-by-page (content-stream fingerprint + page size/rotation via pdf-lib, independent text
  extraction via pdfjs) against the expected source pages, in order. 11 refusals were expected:
  - 5 x "No pages matched that selection." (Even on 1-page: acroform, attachment, one-page, protected, scanned)
  - 6 x `Could not read "<name>" as an unlocked PDF.` (corrupt, not-a-pdf, zero-byte x odd/even)
- Every output also opens in pdfjs with the expected text order (sixty-pages: 30 odd / 30 even, twelve-pages: 6/6).
- Controls: file picker, parity select (default odd, switch to even), Extract Pages, Download PDF, Upload again
  (file chooser replace), zoom -, +, Fit (label 100% -> 125% -> 100%), Export As -> PNG (valid 44 KB PNG),
  Delete result, Reset tool, Print (opens print view). Landing route also runs the tool at both viewports.
- Invalid input: zero-page PDF, CSV dropped on drop zone -> readable refusals, no download.
- Layout: both routes at 1440x1000 and 390x844, before and after a result - no horizontal overflow
  (scrollWidth == innerWidth).
- Console: no console errors, pageerrors or failed requests in any corpus run.

## Bug
Encrypted PDF with content -> raw pdf-lib error `Expected instance of PDFDict, but got instance of undefined`
rendered in the UI instead of an "unlocked PDF" message. Fixtures: encrypted-content.pdf (AES-256, user
password "secret"), owner-locked-content.pdf (empty user password). The corpus protected.pdf is a blank
page, so it is silently accepted and exports an empty page instead. Screenshots: bug-encrypted-desktop.png,
bug-encrypted-mobile.png.

## Non-blocking observation (not counted as a bug)
A console-only pageerror "A page could not be rendered. Try a simpler PDF with images under 24 megapixels."
is reproducible when a file is replaced while a zoom render is still in flight (click zoom, immediately
click Upload again and pick another file). The final preview renders every page with content; no visible
breakage.

## Artifacts
results.json (all runs), downloads/ (every extracted PDF), screenshots, repro scripts (*.mjs).
