# pdf-page-dimensions audit findings

Tool: pdf-page-dimensions (category pdf)
Routes: /pdf-tools/pdf-page-dimensions/ and /app/pdf-page-dimensions/
Server: http://127.0.0.1:4361
Viewports: desktop 1440x1000, mobile 390x844
Corpus: .scratch/pdf-edge-corpus/files

## 1. Rotated pages are listed with their unrotated size, paper and orientation (major)

Steps:
1. Open http://127.0.0.1:4361/app/pdf-page-dimensions/ (same on /pdf-tools/pdf-page-dimensions/).
2. Upload `.scratch/pdf-edge-corpus/files/rotated.pdf` (4 pages, MediaBox 612x792, /Rotate 0, 90, 180, 270).
3. Read the result table rows 2 and 4.

Fixture: rotated.pdf

Expected: rotation-aware page size, i.e. row 2 (90°) and row 4 (270°) show 792x612 (paper "Letter landscape", orientation landscape), matching the preview the same tool renders (preview paper data-width/height = 792x612 for those pages) and pdfjs getViewport() = 792x612. Row 3 (180°) stays 612x792.

Actual: every row shows Width 612.0 pt, Height 792.0 pt, 215.9x279.4 mm, Paper "Letter", Orientation "portrait". The Rotation column alone says 90°/180°/270°.

Console error: none

Screenshot: .scratch/pdf-audit/pdf-page-dimensions/rotated-app-desktop.png

## 2. Page size ignores CropBox while the preview honours it (minor)

Steps:
1. Open http://127.0.0.1:4361/app/pdf-page-dimensions/.
2. Upload `.scratch/pdf-audit/pdf-page-dimensions/cropbox.pdf` (page 1: MediaBox 612x792, CropBox [100 100 300 400]; page 2: MediaBox 595x842, CropBox [0 0 400 500]).

Fixture: cropbox.pdf (generated for this audit; see cropbox-check.mjs)

Expected: the listed size matches the visible/print area of each page (300x400 and 400x500), as the on-screen preview shows, or the box values are listed - the tool description promises "boxes for every page".

Actual: table reports 612.0x792.0 (Letter) and 595.0x842.0 (A4); the preview of the same pages shows 300x400 and 400x500.

Console error: none

Screenshot: .scratch/pdf-audit/pdf-page-dimensions/cropbox-app-desktop.png

## Coverage that passed

- All corpus PDFs on both routes: simple-3p, mixed-sizes (612x792, 595x842, 612x1008, 792x612, 420x595 all reported exactly), images, tables, acroform, attachment, scanned, one-page, twelve-pages, sixty-pages, blank-mixed, protected (reports 240x360) - page counts and sizes match.
- Invalid inputs error on both routes: corrupt.pdf, zero-byte.pdf, not-a-pdf.pdf and a .txt via input or drag-drop show "Could not read \"<name>\" as an unlocked PDF."
- Controls: file input (upload, drop, replace), Inspect Dimensions re-run, Upload again (opens file chooser), zoom - / + / Fit (100% -> 125 -> ... -> 500%, + disabled at max; 50% floor), preview panning at mobile.
- No console errors, pageerrors or failed requests in any run.
- No horizontal document overflow at 1440x1000 or 390x844 on either route, including the 8-column result table (scrolls inside .wb-table-wrap) and 60-page preview.
