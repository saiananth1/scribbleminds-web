# html-to-pdf audit findings

Routes: `/pdf-tools/html-to-pdf/`, `/app/html-to-pdf/`
Server: http://127.0.0.1:4361 (shared, never restarted)
Viewports: 1440x1000, 390x844

## Follow-up verification

- Item 2. The original Arabic-only sample and a mixed English and Arabic line now extract in reading order. The writer keeps Arabic words together through font changes and applies the font’s positioning data. The regression tests cover vowel marks, punctuation, both digit styles and wrapping inside the page margins.
- Item 4. The extra spaces came from joining PDF.js items with an unconditional space. The app and audit harness now preserve word boundaries across font changes. The HTML to PDF to Text regression checks Vietnamese words, currency amounts and paragraph boundaries.

## Original findings

1. Table cells run together in the output PDF (major).
   Fixture: `fixtures/rich-western.html`
   Actual text: `ItemQtyTotal`, `Widget219.98`, `Gadget111,250.00`
   Evidence: `controls-export.png` (rendered PDF page), `controls-main.pdf`, `controls-results.json`

2. Arabic is accepted but drawn unshaped and in reversed order (major).
   Repro: `node .scratch/pdf-audit/html-to-pdf/arabic-only.mjs`
   Evidence: `arabic-only.png`, `arabic-only-zoom.png`, `arabic-only.pdf`

3. The single-file picker allows multiple selection (minor).
   `input[data-file]` is rendered with `multiple="false"`, which HTML treats as multiple.
   Repro: Choose HTML, select `fixtures/rich-western.html` + `fixtures/title-only.html`
   Actual: `Choose at most 1 file.`
   Evidence: `multi-select-rejected.png`

4. Fallback-font runs extract with spurious spaces (minor).
   Fixture: `fixtures/unicode-mix.html`
   Actual: `Ti ế ng Vi ệ t ·  ₹ 1,250 ·  ₺ 420`
   Evidence: `unicode-spacing-evidence.png`, `unicode-mix-extraction.txt`, `unicode-mix.pdf`

## Verified clean

- rich.html refused with the characters notice; no script/onerror/iframe execution in any fixture.
- unicode.txt, complex.md, simple-3p/corrupt/zero-byte/protected/not-a-pdf PDFs rejected as unsupported types.
- Empty file, invalid UTF-8, no visible text, whitespace-only body, over-256 KiB file all get the documented notices.
- 3000 paragraphs and 10k rows refused at 50 pages; exactly 2400 lines = 50 pages succeeds; 2401 refused.
- 100 paragraphs across 3 pages: no line missing or duplicated.
- 5000-char unbroken line: all 5000 chars and 1000 words survive.
- Controls: choose, drag & drop, convert, download, download menu, print, export JPG/PNG, delete, start over, upload again, zoom in/out/fit, Show more/less, continue-in link.
- Layout: zero horizontal overflow at both viewports on both routes in initial/selected/result/menu states.
- No console errors, page errors, failed requests or dialogs in any run.
