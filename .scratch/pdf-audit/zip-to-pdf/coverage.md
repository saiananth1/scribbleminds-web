# zip-to-pdf audit coverage

Routes: /pdf-tools/zip-to-pdf/ and /app/zip-to-pdf/ (server http://127.0.0.1:4361).
Viewports: desktop 1440x1000, mobile 390x844 (initial and results states).

## Valid archives converted (engine-backed where Office content is inside)
- tests/fixtures/office/mixed.zip (RTF + nested XLSX + TXT) -> memo.pdf, budget.pdf, readme.pdf
- tests/fixtures/office/pages-hwp.zip -> memo.pdf; draft.pages/report.hwp skipped with warning
- nested.zip (deep folders, RTF/PNG/TXT) -> 4 PDFs
- images.zip (PNG + JPG + TXT) -> 3 PDFs
- unicode.zip (accented/Japanese/emoji names) -> 3 PDFs; 中文.txt skipped with honest warning (documented CJK font limit)
- mac-metadata.zip (__MACOSX/._memo.rtf, .DS_Store ignored) -> memo.pdf
- nested-zip.zip -> note.pdf; inside.zip skipped with warning
- duplicates.zip -> same.pdf, same-2.pdf, SAME-3.pdf
- twenty-flat.zip -> 20 PDFs
- twenty-in-folders-nodirs.zip -> 20 PDFs

## Invalid / guarded inputs
- Corpus simple-3p.pdf, corrupt.pdf, zero-byte.pdf, protected.pdf under their own names (wrong type) and renamed .zip (ZIP reader invalid); truncated.zip
- empty.zip, dirs-only.zip -> invalid; hundred.zip -> too many; oversize.zip -> size guard;
  big-archive.zip (11 MB) -> 10 MB input guard; bzip2.zip -> unreadable; encrypted.zip -> password-protected

## Controls exercised
Choose ZIP, drag-and-drop, Clear selection, Upload again, Convert ZIP to PDFs,
each Download PDF link, Download all (.zip), Start over, "Or continue in" links.

## Verification of outputs
Every downloaded PDF re-opened with pdfjs: page count, page size, extracted text;
bundle ZIP checked for magic bytes and each output name.

## Console / errors
No pageerror and no failed requests in any run. console.error output during Office
conversion consists solely of LibreOffice WASM engine diagnostics
(warn:..., [LOK C++] ...), not application errors.

## Artifacts
audit.mjs (groups: fast, slow, extra, bounds), make-fixtures.sh, make-bounds-fixtures.sh,
results-<group>.json, screenshots <scenario>.png.

## Bug found
twenty-in-folders.zip (20 documents in 20 subfolders, zipped with `zip -r`): refused with
"This ZIP holds more than 20 files" although the UI's own table lists 20 files.
Same archive without folder entries converts 20/20.
