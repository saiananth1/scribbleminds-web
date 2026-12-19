# pdf-page-counter audit findings

Routes: `/pdf-tools/pdf-page-counter/` and `/app/pdf-page-counter/`
Corpus: `.scratch/pdf-edge-corpus/files`
Viewports: desktop 1440x1000 (Chromium), mobile 390x844 (WebKit)

## BUG-1: Orientation summary counts rotated pages as portrait

- **Severity:** Minor
- **Routes:** both
- **Fixture:** `.scratch/pdf-edge-corpus/files/rotated.pdf` (pages 2 and 4 carry `/Rotate 90` and `/Rotate 270`); also reproduced on the combined fixture `multi-feature.pdf` (6 pages: images + tables + one 792x612 landscape page + one `/Rotate 90` page)
- **Steps:**
  1. Open either route and choose `rotated.pdf`.
  2. Read the result rows and compare them with the page thumbnails shown beside them.
- **Expected:** `Pages 4`, `Portrait 2`, `Landscape 2`. Pages 2 and 4 are displayed 792x612 (landscape) by the app's own PDF.js preview, and a 792x612 media-box page is counted as landscape in `mixed-sizes.pdf`.
- **Actual:** `Pages 4`, `Portrait 4`, `Landscape 0`. The summary uses the unrotated MediaBox and ignores `/Rotate`; no rotation row explains the difference. On `multi-feature.pdf`: actual `Portrait 5 / Landscape 1`, displayed `Portrait 4 / Landscape 2`.
- **Console error:** none
- **Screenshot:** `rotated-result.png`, `multi-feature-result.png`

## BUG-2: Landing copy promises a per-page paper-name/orientation list that the result never shows

- **Severity:** Minor
- **Routes:** `/pdf-tools/pdf-page-counter/` (copy) and `/app/pdf-page-counter/` (result)
- **Fixture:** `.scratch/pdf-edge-corpus/files/mixed-sizes.pdf`
- **Steps:**
  1. Open the landing page. It states "paper names and orientation listed for every page", step 3 says "Read the page total plus the paper name and orientation shown for each page", and the FAQ says "Each page is listed on its own".
  2. Choose `mixed-sizes.pdf` on either route.
- **Expected:** a per-page list (page 2 A4, page 3 Legal, page 4 Letter landscape, page 5 A5), as promised.
- **Actual:** only aggregate rows: `Pages 5`, `Portrait 4`, `Landscape 1`, `First page size Letter`. No per-page rows are rendered; only the first page's paper name appears.
- **Console error:** none
- **Screenshot:** `landing-copy-per-page.png`, `mixed-sizes-result.png`

## BUG-3: Zero-page PDF produces a raw JavaScript TypeError

- **Severity:** Minor
- **Routes:** both
- **Fixture:** `zero-page.pdf` (valid xref, `/Type /Pages /Kids [] /Count 0`)
- **Steps:**
  1. Choose `zero-page.pdf`.
- **Expected:** a clear message such as "This PDF has no pages."
- **Actual:** the error box shows `Cannot read properties of undefined (reading 'getSize')` with status `Check input`; no count is shown. `pages[0].getSize()` is read before checking that the document has pages.
- **Console error:** none (the TypeError is caught by the workbench and printed in the error box)
- **Screenshot:** `zero-page.png`

## Coverage (no other reproducible bugs)

- Full corpus on both routes at both viewports: `simple-3p` 3, `mixed-sizes` 5, `rotated` 4, `images` 2, `tables` 2, `acroform` 1, `attachment` 1, `scanned` 1, `one-page` 1, `twelve-pages` 12, `sixty-pages` 60, `blank-mixed` 4 - every reported count matches PDF.js and pdf-lib.
- Invalid inputs: `corrupt`, `zero-byte`, `not-a-pdf` show `Could not read "<name>" as an unlocked PDF.` and no count/table. PDF.js emits parser warnings for the corrupt fixture only.
- `protected.pdf`: accepted (count 1, matching its page tree) with a "Preview unavailable" notice; not reported as a bug because the count is correct and the tool only reads structure.
- Controls: file chooser, drag-and-drop, Upload again, Count Pages, zoom in/out/fit, Reset tool, re-selecting the same file after reset, replacing a valid file with an invalid one and back. All behave correctly; zoom scrolls inside the preview without page overflow.
- Layout: no horizontal overflow at 1440x1000 or 390x844 on either route, empty, result, error, long-filename and zoomed states.
- No console errors, pageerrors or meaningful failed requests (only the expected PDF.js warnings for `corrupt.pdf`).
