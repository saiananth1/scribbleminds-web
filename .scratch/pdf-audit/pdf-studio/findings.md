# pdf-studio audit findings

Routes: /pdf-tools/pdf-studio/ and /app/pdf-studio/ · Server: http://127.0.0.1:4361
Viewports: desktop 1440x1000, mobile 390x844

## 1. Password-protected PDF is accepted and exported as a blank page
- Severity: Medium
- Fixture: protected.pdf (tests/fixtures/protected.pdf copy)
- Steps: open /app/pdf-studio/ → Choose PDF → protected.pdf → keep Mode rotate / Degrees 90 → Apply Changes
- Expected: the targeted error "This PDF is password-protected. Unlock it first, then try again." and no download (as other PDF tools do).
- Actual: "PDF ready · 1 page exported" with a Download PDF button. The downloaded protected-studio.pdf reopens as one page with no /Contents (blank; PDF.js text extraction is empty). Reproduces in reverse mode too.
- Console error: none
- Screenshot: .scratch/pdf-audit/pdf-studio/bug-protected-accepted.png (mobile: bug-protected-accepted-mobile.png)

## 2. Non-quarter-turn Degrees surfaces the internal pdf-lib error
- Severity: Low
- Fixture: simple-3p.pdf
- Steps: /app/pdf-studio/ → choose simple-3p.pdf → Degrees 45 → Apply Changes
- Expected: a friendly constraint message ("Degrees must be a multiple of 90") or a field restricted to 90-degree steps.
- Actual: "`degreesAngle` must be a multiple of 90, but was actually 45" (raw library message), no download.
- Console error: none
- Screenshot: .scratch/pdf-audit/pdf-studio/bug-rotate-45-internal-error.png

## 3. Extract with page numbers that match nothing exports the whole document
- Severity: Low
- Fixture: simple-3p.pdf
- Steps: /app/pdf-studio/ → choose simple-3p.pdf → Mode extract → Pages 999 (same for "abc" and "0") → Apply Changes
- Expected: an error that no pages matched (or a guard for an empty selection); the landing guide promises "The download holds only the pages you named".
- Actual: "3 pages exported"; the download contains all 3 pages.
- Console error: none
- Screenshot: .scratch/pdf-audit/pdf-studio/bug-extract-999-whole-doc.png

## Coverage
54 desktop runs over the 16 corpus PDFs (13 accepted: all valid files incl. protected; corrupt.pdf, zero-byte.pdf and not-a-pdf.pdf rejected with "Could not read … as an unlocked PDF"), all four modes (rotate/delete/extract/reverse), edge angles (-90, 0, 45, 180, 270, 360, 450, empty) and ranges (empty, all pages, 1-10000000000, abc, 0, 99, 3-1, duplicates, unicode comma, sixty-pages), plus mobile spot-checks. Every download was reopened and compared page-by-page with pdf-lib (size/rotation/content) and PDF.js text extraction. Layout at both viewports: no horizontal overflow, no overlapping controls. No console errors, pageerrors or failed requests in the main flow.
