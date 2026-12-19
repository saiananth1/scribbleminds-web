# pdf-ocr audit evidence

Server: http://127.0.0.1:4361 (shared checkout). Playwright Chromium (repo @playwright/test 1.65.2).
Scripts: `audit.mjs`, `make-fixtures.mjs`, `make-more-fixtures.mjs`, `inspect-corpus.mjs`, `check-text-layer.mjs`.
Screenshots: `screens/`. Downloads re-opened with pdfjs: `downloads/`.

## Route / layout
- /pdf-tools/pdf-ocr/ and /app/pdf-ocr/ at 1440x1000 and 390x844: scrollWidth == innerWidth (no overflow), no console errors, no failed requests.
- Result state at 390x844 (public route) and 1440x1000 (app route): no overflow.

## Corpus (every PDF the picker accepts)
| fixture | observed |
|---|---|
| simple-3p, mixed-sizes, rotated, images, tables | "The pages already contain selectable text." (documented refusal) |
| twelve-pages | "Use a PDF or selection with no more than 10 pages." (10-page cap) |
| blank-mixed | OCR runs on blank pages 2/4 -> "No English text was recognized on the scanned pages. Try a clearer scan." |
| scanned.pdf | image-only but the embedded 120x80 image is an abstract flag graphic with no text; -> same documented no-text error. No garbage text layer produced. |
| corrupt.pdf | "This PDF could not be read. Try saving a fresh copy in your PDF reader." |
| zero-byte.pdf | picker error: "zero-byte.pdf is empty. Choose a file that contains data." |
| not-a-pdf.pdf | "This file is not a readable PDF. Choose a valid PDF and try again." |
| protected.pdf | "This PDF is encrypted. Choose an unlocked copy and try again." |
| oversized (11 MB generated) | picker error: exceeds 10 MB. |

No console errors/pageerrors/failed requests in any of these.

## OCR success (fixtures generated in this folder: sharp text render -> pdf-lib page image)
- fixture-scan-text-1p.pdf -> fixture-scan-text-1p-searchable.pdf; pdfjs text layer: full invoice text; rendering mode 3 (invisible); text matrix aligns with the picture.
- fixture-scan-text-2p.pdf -> both pages carry recognized text.
- fixture-scan-mixed.pdf (scan + blank page) -> download offered, warning "No text was recognized on page 2.", page 2 text empty.
- fixture-text-plus-scan.pdf (selectable text page + scan) -> page 1 original text "Simple page 1" kept verbatim, page 2 recognized.
- Repeat run after Start over: both runs succeed with identical verified output.
- No OCR language/quality options exist in the UI ([data-option] count 0), matching definition `fields: []` (English-only).
