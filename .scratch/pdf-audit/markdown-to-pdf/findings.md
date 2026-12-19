# markdown-to-pdf audit findings

Tool: markdown-to-pdf · Routes: /pdf-tools/markdown-to-pdf/ · /app/markdown-to-pdf/
Server: http://127.0.0.1:4361 (shared, already running) · Viewports: 1440x1000, 390x844

## Finding 1 (minor): bulleted list items lose their bullet in the exported PDF

- Fixture: `- apples` / `- bananas` pasted inline; also reproduced with corpus `complex.md` (`- item`, `  - nested`).
- Steps:
  1. Open http://127.0.0.1:4361/app/markdown-to-pdf/
  2. Paste `- apples` and `- bananas` into Markdown source.
  3. Select Export PDF, then Download PDF, and open the PDF.
- Expected: list rows are prefixed with a bullet. The landing guide and FAQ say
  "dash lists gain bullets" and "dash, star, and plus items gain bullets at a deeper indent",
  and the renderer deliberately prefixes each list row with "• ".
- Actual: no bullet glyph is drawn. The line is rendered as two leading spaces plus the text
  (`<20206170706C6573> Tj` = "  apples" in the content stream; PDF.js text items are
  `["apples","bananas","1. first numbered"]`). The generated U+2022 bullet is stripped by the
  ASCII-only sanitizer before drawing.
- Console error: none.
- Screenshots: `screens/ql/bullet-probe.pdf.png` (rendered PDF page), `screens/bullet-probe.png` (app).

## Everything else passed

- Landing: no visible form controls, only the Paste Content CTA; CTA href /app/markdown-to-pdf/;
  CTA navigates (click and keyboard Enter); no horizontal overflow at 1440/390.
- App: textarea, Export PDF, Download PDF, Export As (jpg/png + multi-page ZIP), Print,
  Delete, header Reset and app-empty CTA all work.
- Invalid input: empty and whitespace-only show "Enter Markdown text to convert to PDF."
  on explicit Export PDF; rich.html, raw PDF bytes pasted as text, PDF drops (simple-3p, corrupt,
  zero-byte, protected), unclosed fence, image syntax, control chars, raw HTML (script not executed),
  emoji/CJK (ASCII sanitization documented) all convert without crashes.
- 1.4 MB / 12,000-line doc: 521-page PDF in ~1.2 s; first and last lines present; print/export
  over the page limits show clear errors.
- Text integrity: no line lost across page breaks (220-line doc, 90-part table/code doc).
- No console errors, pageerrors or failed requests in any scenario.
