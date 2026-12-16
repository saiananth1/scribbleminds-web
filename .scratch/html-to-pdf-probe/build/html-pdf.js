import { DocumentError, decodeText } from './text-pdf.js';
import { textPdf } from './text-pdf.js';
export async function htmlPdf(bytes, signal) {
    const raw = decodeText(bytes);
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    signal.throwIfAborted();
    if (doc.querySelector('parsererror'))
        throw new DocumentError('invalid');
    const title = doc.querySelector('title')?.textContent?.trim() ?? '';
    const bodyText = doc.body?.innerText ?? doc.body?.textContent ?? '';
    const text = `${title ? `${title}\n\n` : ''}${bodyText}`.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text)
        throw new DocumentError('invalid');
    return textPdf(text, signal);
}
