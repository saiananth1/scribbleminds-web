# PDF usability audit • 19 December 2026

Local development build. All 71 catalog URLs returned HTTP 200. No uncaught page errors or document-level horizontal overflow appeared in the Chromium sweep at 1366 × 800 or 320 × 800. This check can miss clipped controls inside a panel.

## Changes and verification

- The PDF preview now explains that the document may be unreadable or protected. All 57 damaged-file probes were repeated. None promised processing would succeed. Compress also recovered when given a valid replacement.
- Compare and Interleave now offer Add second PDF and keep submission disabled until two files are selected. Tests select the files separately and check for a comparison table or a download.
- On narrow screens at least 420px high, the primary action stays within reach. Header & Footer keeps its action within the settings panel so the expanded footer remains accessible. With a 320 × 800 viewport, the primary actions on Scan, Images, TXT, Extract, Rotate, Delete, Crop and Compress remained fully visible before and after scrolling. Presentation and the second-file action were checked too.
- Page count, word count and dimensions run when a PDF is selected. Tests verify the result table appears without submitting the form.
- PDF/A uses a browser lock where available to serialize conversions across same-origin tabs. A 90-second conversion timeout allows a fresh engine on retry. The timer starts after engine initialization. A second-tab test verified waiting and resumption in Chromium and WebKit. The original parallel test failures occurred in isolated browser contexts, so their root cause remains unconfirmed.
- The repeat Chromium sweep covered all 71 routes and 70 file selections. No page-wide overflow or uncaught page errors appeared. Markdown uses a separate editor covered by its own tests.

The main single-worker run passed 591 of 592 cases. The Header & Footer overlap was corrected during the run and its original test passed separately in both browser projects. Another 34 cases passed, including 32 new regression cases and the existing two PDF workbench cases. All 626 distinct cases therefore passed across runs. The project check reported zero errors and warnings and five hints.

## Original findings before fixes

1. **Correct conflicting error messages.** Upload a nine-byte file containing `not a PDF` as broken.pdf in Compress PDF. The preview promises processing is possible. Compress then reports the file is unreadable while the promise remains visible. Selecting a valid PDF worked without a reload. Keep a neutral message for preview failures and replace it with a single error once validation fails. In 18 tools, including Add Date and Bates, the same promise appeared alongside a read error in the damaged-file sweep.
2. **Prevent dead-end clicks.** Select one valid PDF in Compare or Interleave at 390 × 844. The enabled buttons start at y=842 and 854 respectively. Pressing either only then discloses the two-file requirement. Show an Add second PDF control beside the first file and disable submission until both are present. Merge already handles this case.
3. **Keep the mobile action within reach.** On a 320 × 800 screen, even a one-page file puts Extract at y=1554, Save rotations at 1488, Delete at 1432 and Crop at 1397. Scan to PDF reached 1891px, Images to PDF 1859px and TXT to PDF 1748px. Keep the action visible while scrolling and ensure it never covers page selection or editing controls.
4. **Skip redundant clicks for read-only results.** Page Counter already showed Page 1 of 1 before Count Pages. Show the total immediately and keep the detailed breakdown below it. Apply the same principle to word counts and dimensions. Keep explicit confirmation for changes to files.

## Original regression notes

The main Playwright run covered 568 cases across desktop Chromium and iPhone WebKit. With five workers, 563 passed, two desktop PDF/A conversions timed out while loading the document (120 and 240 seconds), and three dependent cases did not run. Both timed-out cases passed individually. All 10 desktop tests in the two affected files passed together with the configured single worker. The cause remains unconfirmed. All 26 additional document, Office and PDF workbench checks passed. Across these runs each of the 594 cases passed at least once.

The upload sweep used 57 PDF inputs and 13 other file inputs. Markdown opens a separate editor and was covered by its dedicated tests. Of 57 malformed PDF probes, 44 showed the preview fallback. The early snapshots captured a simultaneous read error in 18. Compress was separately confirmed after submission. These counts overlap. The audit did not cover physical phones, production traffic, every file variant or pixel-level inspection of every state.

## How to read the pre-fix measurements

Positions are the top of a sampled control in CSS pixels relative to the viewport after selecting a one-page PDF or a matching conversion fixture. They measure reach, not completion. A dash means the probe did not identify an applicable control. The 31 additional fixture runs checked for a ready or validation message at 320px. They did not assert the contents of every output. The damaged-file column records an early observation after file selection and, for workbench tools, an attempted run where enabled. Preview fallback alone does not establish that processing failed. Other input formats were checked separately by the regression suite where covered.

| Tool | 320px control | 1366px control | Extra fixture run | Damaged PDF observation |
|---|---|---|---|---|
| [compress-pdf](http://127.0.0.1:4361/pdf-tools/compress-pdf/) | Compress PDF (1052px) | Compress PDF (471px) | — | Preview fallback |
| [crop-pdf-pages](http://127.0.0.1:4361/pdf-tools/crop-pdf-pages/) | Crop selected pages (1397px) | Crop selected pages (700px) | — | Rejected |
| [csv-to-pdf](http://127.0.0.1:4361/pdf-tools/csv-to-pdf/) | Convert CSV to PDF (737px) | Convert CSV to PDF (148px) | — | — |
| [delete-pdf-pages](http://127.0.0.1:4361/pdf-tools/delete-pdf-pages/) | Delete selected pages (1432px) | Delete selected pages (201px) | — | Rejected |
| [edit-pdf](http://127.0.0.1:4361/pdf-tools/edit-pdf/) | Save PDF (744px) | Save PDF (653px) | — | Rejected |
| [excel-to-pdf](http://127.0.0.1:4361/pdf-tools/excel-to-pdf/) | Convert Excel to PDF (686px) | Convert Excel to PDF (148px) | — | — |
| [extract-pdf-images](http://127.0.0.1:4361/pdf-tools/extract-pdf-images/) | Extract JPEGs (732px) | Extract JPEGs (148px) | — | Preview fallback |
| [extract-pdf-pages](http://127.0.0.1:4361/pdf-tools/extract-pdf-pages/) | Extract selected pages (1554px) | Extract selected pages (279px) | — | Rejected |
| [fill-pdf-form](http://127.0.0.1:4361/pdf-tools/fill-pdf-form/) | Choose PDF (403px) | Choose PDF (396px) | — | Rejected |
| [flatten-pdf](http://127.0.0.1:4361/pdf-tools/flatten-pdf/) | Flatten PDF (920px) | Flatten PDF (339px) | — | Preview fallback |
| [html-to-pdf](http://127.0.0.1:4361/pdf-tools/html-to-pdf/) | Convert HTML to PDF (621px) | Convert HTML to PDF (148px) | — | — |
| [images-to-pdf](http://127.0.0.1:4361/pdf-tools/images-to-pdf/) | Create PDF (1859px) | Create PDF (390px) | — | — |
| [markdown-to-pdf](http://127.0.0.1:4361/pdf-tools/markdown-to-pdf/) | — | — | — | — |
| [merge-pdf](http://127.0.0.1:4361/pdf-tools/merge-pdf/) | Merge PDFs (1337px) | Merge PDFs (330px) | — | Needs another file |
| [number-pdf-pages](http://127.0.0.1:4361/pdf-tools/number-pdf-pages/) | Add page numbers (1396px) | Add page numbers (815px) | — | Preview fallback |
| [odp-to-pdf](http://127.0.0.1:4361/pdf-tools/odp-to-pdf/) | Convert ODP to PDF (644px) | Convert ODP to PDF (148px) | — | — |
| [ods-to-pdf](http://127.0.0.1:4361/pdf-tools/ods-to-pdf/) | Convert ODS to PDF (652px) | Convert ODS to PDF (148px) | — | — |
| [odt-to-pdf](http://127.0.0.1:4361/pdf-tools/odt-to-pdf/) | Convert ODT to PDF (656px) | Convert ODT to PDF (148px) | — | — |
| [organize-pdf](http://127.0.0.1:4361/pdf-tools/organize-pdf/) | Save page order (1409px) | Save page order (201px) | — | Rejected |
| [pdf-add-date](http://127.0.0.1:4361/pdf-tools/pdf-add-date/) | Stamp Date (770px) | Stamp Date (237px) | Ready | Read error |
| [pdf-annotator](http://127.0.0.1:4361/pdf-tools/pdf-annotator/) | — | — | — | Rejected |
| [pdf-attachments](http://127.0.0.1:4361/pdf-tools/pdf-attachments/) | Extract Attachments (697px) | Extract Attachments (164px) | Ready | Preview fallback |
| [pdf-bates](http://127.0.0.1:4361/pdf-tools/pdf-bates/) | Stamp Bates Numbers (770px) | Stamp Bates Numbers (237px) | Ready | Read error |
| [pdf-booklet](http://127.0.0.1:4361/pdf-tools/pdf-booklet/) | Impose Booklet (697px) | Impose Booklet (164px) | Ready | Preview fallback |
| [pdf-change-password](http://127.0.0.1:4361/pdf-tools/pdf-change-password/) | Change Password (859px) | Change Password (326px) | Password required | Preview fallback |
| [pdf-color-space](http://127.0.0.1:4361/pdf-tools/pdf-color-space/) | Inspect Color Spaces (697px) | Inspect Color Spaces (164px) | Ready | Read error |
| [pdf-compare](http://127.0.0.1:4361/pdf-tools/pdf-compare/) | Compare PDFs (756px) | Compare PDFs (223px) | Ready | Preview fallback |
| [pdf-converter](http://127.0.0.1:4361/pdf-tools/pdf-converter/) | Convert file (895px) | Convert file (254px) | — | Preview fallback |
| [pdf-delete-blank](http://127.0.0.1:4361/pdf-tools/pdf-delete-blank/) | Remove Blank Pages (857px) | Remove Blank Pages (324px) | Ready | Read error |
| [pdf-duplicate](http://127.0.0.1:4361/pdf-tools/pdf-duplicate/) | Duplicate Pages (697px) | Duplicate Pages (164px) | Ready | Read error |
| [pdf-extract-odd-even](http://127.0.0.1:4361/pdf-tools/pdf-extract-odd-even/) | Extract Pages (768px) | Extract Pages (235px) | Ready | Read error |
| [pdf-fonts](http://127.0.0.1:4361/pdf-tools/pdf-fonts/) | Inspect Fonts (697px) | Inspect Fonts (164px) | Ready | Read error |
| [pdf-header-footer](http://127.0.0.1:4361/pdf-tools/pdf-header-footer/) | Add Header/Footer (1114px) | Add Header/Footer (597px) | Ready | Preview fallback |
| [pdf-inspector](http://127.0.0.1:4361/pdf-tools/pdf-inspector/) | Inspect PDF (697px) | Inspect PDF (164px) | Ready | Read error |
| [pdf-interleave](http://127.0.0.1:4361/pdf-tools/pdf-interleave/) | Interleave PDFs (768px) | Interleave PDFs (235px) | Ready | Preview fallback |
| [pdf-margins](http://127.0.0.1:4361/pdf-tools/pdf-margins/) | Add Margins (770px) | Add Margins (237px) | Ready | Read error |
| [pdf-n-up](http://127.0.0.1:4361/pdf-tools/pdf-n-up/) | Create N-Up PDF (774px) | Create N-Up PDF (235px) | Ready | Preview fallback |
| [pdf-ocr](http://127.0.0.1:4361/pdf-tools/pdf-ocr/) | Recognize text (732px) | Recognize text (148px) | — | Preview fallback |
| [pdf-page-counter](http://127.0.0.1:4361/pdf-tools/pdf-page-counter/) | Count Pages (697px) | Count Pages (164px) | Ready | Read error |
| [pdf-page-dimensions](http://127.0.0.1:4361/pdf-tools/pdf-page-dimensions/) | Inspect Dimensions (697px) | Inspect Dimensions (164px) | Ready | Read error |
| [pdf-presentation](http://127.0.0.1:4361/pdf-tools/pdf-presentation/) | Present Fullscreen (836px) | Present Fullscreen (183px) | — | Rejected |
| [pdf-remove-metadata](http://127.0.0.1:4361/pdf-tools/pdf-remove-metadata/) | Scrub Metadata (697px) | Scrub Metadata (164px) | Ready | Read error |
| [pdf-resize](http://127.0.0.1:4361/pdf-tools/pdf-resize/) | Resize PDF (487px) | Resize PDF (235px) | Ready | Read error |
| [pdf-restrict](http://127.0.0.1:4361/pdf-tools/pdf-restrict/) | Restrict Permissions (950px) | Restrict Permissions (417px) | Ready | Preview fallback |
| [pdf-reverse](http://127.0.0.1:4361/pdf-tools/pdf-reverse/) | Reverse Pages (697px) | Reverse Pages (164px) | Ready | Read error |
| [pdf-screenshot](http://127.0.0.1:4361/pdf-tools/pdf-screenshot/) | Capture Screenshot (936px) | Capture Screenshot (403px) | Ready | Rejected |
| [pdf-size-analyzer](http://127.0.0.1:4361/pdf-tools/pdf-size-analyzer/) | Analyze PDF Size (697px) | Analyze PDF Size (164px) | Ready | Read error |
| [pdf-structure](http://127.0.0.1:4361/pdf-tools/pdf-structure/) | Inspect Structure (697px) | Inspect Structure (164px) | Ready | Read error |
| [pdf-studio](http://127.0.0.1:4361/pdf-tools/pdf-studio/) | Apply Changes (946px) | Apply Changes (413px) | Ready | Read error |
| [pdf-to-html](http://127.0.0.1:4361/pdf-tools/pdf-to-html/) | Convert to HTML (697px) | Convert to HTML (164px) | Ready | Preview fallback |
| [pdf-to-jpg](http://127.0.0.1:4361/pdf-tools/pdf-to-jpg/) | Convert to JPG (824px) | Convert to JPG (243px) | — | Preview fallback |
| [pdf-to-pdfa](http://127.0.0.1:4361/pdf-tools/pdf-to-pdfa/) | Convert to PDF/A-2b (568px) | Convert to PDF/A-2b (148px) | — | Preview fallback |
| [pdf-to-png](http://127.0.0.1:4361/pdf-tools/pdf-to-png/) | Convert to PNG (615px) | Convert to PNG (243px) | — | Preview fallback |
| [pdf-to-text](http://127.0.0.1:4361/pdf-tools/pdf-to-text/) | Extract Text (697px) | Extract Text (164px) | Ready | Preview fallback |
| [pdf-to-webp](http://127.0.0.1:4361/pdf-tools/pdf-to-webp/) | Convert to WebP (859px) | Convert to WebP (326px) | Ready | Rejected |
| [pdf-version](http://127.0.0.1:4361/pdf-tools/pdf-version/) | Check PDF Version (416px) | Check PDF Version (164px) | Ready | Read error |
| [pdf-viewer](http://127.0.0.1:4361/pdf-tools/pdf-viewer/) | Download original PDF (963px) | Download original PDF (341px) | — | Rejected |
| [pdf-word-counter](http://127.0.0.1:4361/pdf-tools/pdf-word-counter/) | Count PDF Words (697px) | Count PDF Words (164px) | Ready | Preview fallback |
| [powerpoint-to-pdf](http://127.0.0.1:4361/pdf-tools/powerpoint-to-pdf/) | Convert PowerPoint to PDF (752px) | Convert PowerPoint to PDF (148px) | — | — |
| [protect-pdf](http://127.0.0.1:4361/pdf-tools/protect-pdf/) | Protect PDF (914px) | Protect PDF (333px) | — | Preview fallback |
| [redact-pdf](http://127.0.0.1:4361/pdf-tools/redact-pdf/) | Apply redactions (748px) | Apply redactions (408px) | — | Rejected |
| [rotate-pdf-pages](http://127.0.0.1:4361/pdf-tools/rotate-pdf-pages/) | Save rotations (1488px) | Save rotations (257px) | — | Rejected |
| [rtf-to-pdf](http://127.0.0.1:4361/pdf-tools/rtf-to-pdf/) | Convert RTF to PDF (722px) | Convert RTF to PDF (148px) | — | — |
| [scan-to-pdf](http://127.0.0.1:4361/pdf-tools/scan-to-pdf/) | Save scanned PDF (1891px) | Save scanned PDF (390px) | — | — |
| [sign-pdf](http://127.0.0.1:4361/pdf-tools/sign-pdf/) | Sign PDF (744px) | Sign PDF (773px) | — | Rejected |
| [split-pdf](http://127.0.0.1:4361/pdf-tools/split-pdf/) | Split PDF (671px) | Split PDF (355px) | — | Preview fallback |
| [txt-to-pdf](http://127.0.0.1:4361/pdf-tools/txt-to-pdf/) | Convert TXT to PDF (1748px) | Convert TXT to PDF (148px) | — | — |
| [unlock-pdf](http://127.0.0.1:4361/pdf-tools/unlock-pdf/) | Unlock PDF (874px) | Unlock PDF (272px) | — | Preview fallback |
| [watermark-pdf](http://127.0.0.1:4361/pdf-tools/watermark-pdf/) | Add watermark (943px) | Add watermark (362px) | — | Preview fallback |
| [word-to-pdf](http://127.0.0.1:4361/pdf-tools/word-to-pdf/) | Convert Word to PDF (706px) | Convert Word to PDF (148px) | — | — |
| [zip-to-pdf](http://127.0.0.1:4361/pdf-tools/zip-to-pdf/) | Convert ZIP to PDFs (722px) | Convert ZIP to PDFs (148px) | — | — |
