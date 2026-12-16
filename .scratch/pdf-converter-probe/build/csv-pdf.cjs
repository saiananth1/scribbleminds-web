"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCsv = parseCsv;
exports.csvPdf = csvPdf;
exports.csvFilename = csvFilename;
const pdf_lib_1 = require("pdf-lib");
const text_pdf_1 = require("./text-pdf.cjs");
const margin = 36;
const usable = 612 - margin * 2;
const headerSize = 10;
const cellSize = 9;
const rowHeight = 16;
function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    let i = 0;
    const pushCell = () => { row.push(cell); cell = ''; };
    const pushRow = () => { rows.push(row); row = []; };
    while (i < text.length) {
        const char = text[i];
        if (quoted) {
            if (char === '"') {
                if (text[i + 1] === '"') {
                    cell += '"';
                    i += 2;
                    continue;
                }
                quoted = false;
                i += 1;
                continue;
            }
            cell += char;
            i += 1;
            continue;
        }
        if (char === '"') {
            quoted = true;
            i += 1;
            continue;
        }
        if (char === ',') {
            pushCell();
            i += 1;
            continue;
        }
        if (char === '\n') {
            pushCell();
            pushRow();
            i += 1;
            continue;
        }
        cell += char;
        i += 1;
    }
    pushCell();
    if (row.length > 1 || row[0].trim() !== '' || rows.length === 0)
        pushRow();
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
async function csvPdf(text, signal) {
    if (!text.trim())
        throw new text_pdf_1.DocumentError('invalid');
    const rows = parseCsv(text.replace(/\r\n?/g, '\n'));
    if (!rows.length)
        throw new text_pdf_1.DocumentError('invalid');
    const columns = Math.max(...rows.map((r) => r.length));
    if (columns < 1 || columns > 12)
        throw new text_pdf_1.DocumentError('invalid');
    if (rows.length > 200)
        throw new text_pdf_1.DocumentError('pages');
    const document = await pdf_lib_1.PDFDocument.create();
    const regular = await document.embedFont(pdf_lib_1.StandardFonts.Helvetica);
    const bold = await document.embedFont(pdf_lib_1.StandardFonts.HelveticaBold);
    const writer = new text_pdf_1.PdfText(document, regular);
    const colWidth = usable / columns;
    const renderRow = (cells, header) => {
        if (writer.y - rowHeight < margin)
            writer.nextPage();
        const font = header ? bold : regular;
        const size = header ? headerSize : cellSize;
        for (let c = 0; c < columns; c += 1) {
            const value = (cells[c] ?? '').trim();
            if (![...value].every((ch) => writer.characters.has(ch.codePointAt(0)))) {
                throw new text_pdf_1.DocumentError('characters');
            }
            const x = margin + c * colWidth;
            writer.page.drawRectangle({ x, y: writer.y - rowHeight, width: colWidth, height: rowHeight, borderWidth: 0.75, borderColor: (0, pdf_lib_1.rgb)(0.65, 0.65, 0.65) });
            const clipped = value.length > 48 ? `${value.slice(0, 47)}…` : value;
            if (clipped) {
                writer.page.drawText(clipped, { x: x + 4, y: writer.y - rowHeight + 4, size, font });
            }
            signal.throwIfAborted();
        }
        writer.y -= rowHeight;
    };
    renderRow(rows[0], true);
    for (const row of rows.slice(1))
        renderRow(row, false);
    return document.save();
}
function csvFilename(name) {
    return (0, text_pdf_1.pdfFilename)(name);
}
