# pdf-to-pdfa probe notes

Fixture chosen: tests/fixtures/examples/pdf-to-pdfa/meeting.pdf
Byte-identical copy of tests/fixtures/examples/word-to-pdf/meeting.pdf
(md5 b497a42337e126632c526c0e312b2596, 13,638 bytes).

Probe (probe.mjs, pdf-lib + pdfjs text extraction; output in probe-output.json):
- Header: %PDF-1.7 (first 8 bytes)
- Pages: 2, both 612x792 pt, rotation 0
- Fonts: /CAAAAA+Caladea-Regular (TrueType), /BAAAAA+Carlito-Bold (TrueType);
  hasUnembeddedPdfFonts logic from src/tools/office/pdfa-validate.ts -> false
  (embedded subset font programs present; raw bytes contain Caladea/Carlito/FontFile)
- No /Encrypt token, no OutputIntents, no pdfaid marker: an ordinary PDF 1.7,
  not already a PDF/A export
- Text page 1: "Scribbleminds Meeting Notes / Café summary line for the word
  conversion check. / Name City Reyes, Amelia Lisbon Jonas Oslo"
- Text page 2: "Second page closing line."

No Node LibreOffice conversion was attempted: src/tools/office/convert-pdfa.ts
loads the engine through browser Worker/fetch/Blob-URL code
(`window.location`, `document.querySelector('[data-status]')`, Blob workers),
so it only runs in the browser workflow. The Playwright spec
tests/pdf-to-pdfa-landing.spec.ts replays the real controls instead and
asserts on the downloaded bytes.

Code-verified behaviour (src/tools/office/pdfa-validate.ts,
src/tools/office/convert-pdfa.ts, definition.ts):
- validatePdfA2bStructure: first 8 bytes must be '%PDF-1.7'; whole-file latin1
  text must include 'OutputIntents'; lower-cased text must include 'pdfaid'.
  (The gate checks the marker string's presence; it does not parse
  pdfaid:part / pdfaid:conformance values. The spec asserts those values
  independently on the output bytes.)
- hasUnembeddedPdfFonts: a Font dict (except Type0/Type3) whose FontDescriptor
  lacks a FontFile/FontFile2/FontFile3 stream counts as unembedded.
- Image rebuild triggers when LO export page count != source page count, OR
  hasUnembeddedPdfFonts(export), OR any page size differs by >1 (pt, rotation
  aware) from source. Limit pdfaRasterPageLimit = 30 pages; over that the tool
  throws its split message. Rebuild copies Metadata + OutputIntents from the
  LO export onto raster pages and warns selectable text/fields are lost.
- Final output is re-validated with validatePdfA2bStructure before return;
  failure throws the definition conformance message and produces no download.
- pdfaFilename: stem (trailing .pdf stripped, trimmed; 'document' if empty)
  + '-pdfa.pdf'. meeting.pdf -> meeting-pdfa.pdf.
- Password check before engine load: latin1 scan for '/Encrypt'; LO
  ConversionError code PASSWORD_REQUIRED also maps to the encrypted message.
- Limits: officeBrowserBytes = 10*1024*1024; 1 file; password rejected.
  Engine ~243 MB first run, ~1.3 GB free memory (definition copy).
- No CJK-specific statement exists in definition.ts/convert-pdfa.ts for this
  tool, so the landing copy makes no CJK claim for pdf-to-pdfa.
