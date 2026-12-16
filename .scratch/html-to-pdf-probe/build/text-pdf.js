import { PDFDocument, StandardFonts } from 'pdf-lib';
export const textLimit = 256 * 1024;
export const pageLimit = 50;
const margin = 36;
const letter = [612, 792];
const fontSize = 11;
const lineHeight = 15;
export class DocumentError extends Error {
    key;
    constructor(key) {
        super(key);
        this.key = key;
    }
}
export function decodeText(bytes) {
    if (!bytes.length || bytes.length > textLimit)
        throw new DocumentError('invalid');
    let text;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    catch {
        throw new DocumentError('invalid');
    }
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/.test(text))
        throw new DocumentError('invalid');
    return text.replace(/\r\n?/g, '\n');
}
export class PdfText {
    document;
    font;
    width;
    height;
    page;
    y = 0;
    characters;
    constructor(document, font, width = letter[0], height = letter[1]) {
        this.document = document;
        this.font = font;
        this.width = width;
        this.height = height;
        this.characters = new Set(font.getCharacterSet());
        this.nextPage();
    }
    nextPage() {
        if (this.document.getPageCount() >= pageLimit)
            throw new DocumentError('pages');
        this.page = this.document.addPage([this.width, this.height]);
        this.y = this.height - margin;
    }
    wrap(line, width, size) {
        const runs = [];
        let current = '';
        let used = 0;
        for (const char of line.replace(/\t/g, '    ')) {
            if (!this.characters.has(char.codePointAt(0)))
                throw new DocumentError('characters');
            const advance = this.font.widthOfTextAtSize(char, size);
            if (used + advance > width) {
                const space = current.lastIndexOf(' ');
                if (space > 0) {
                    runs.push(current.slice(0, space));
                    current = current.slice(space + 1);
                    used = this.font.widthOfTextAtSize(current, size);
                }
                else {
                    runs.push(current);
                    current = '';
                    used = 0;
                }
            }
            current += char;
            used += advance;
        }
        runs.push(current);
        return runs;
    }
}
export async function textPdf(text, signal) {
    if (!text.trim())
        throw new DocumentError('invalid');
    const document = await PDFDocument.create();
    const writer = new PdfText(document, await document.embedFont(StandardFonts.Helvetica));
    for (const line of text.split('\n')) {
        signal.throwIfAborted();
        for (const wrapped of writer.wrap(line, letter[0] - 2 * margin - 2, fontSize)) {
            if (writer.y - lineHeight < margin)
                writer.nextPage();
            if (wrapped.trim())
                writer.page.drawText(wrapped, { x: margin, y: writer.y - fontSize, size: fontSize, font: writer.font });
            writer.y -= lineHeight;
        }
    }
    return document.save();
}
export function pdfFilename(name) {
    return (name.replace(/\.[^.]*$/, '').replace(/[/\\\x00-\x1f\x7f]/g, '-').trim().slice(0, 120) || 'document') + '.pdf';
}
