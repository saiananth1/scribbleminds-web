import { DocumentError, decodeText } from './text-pdf';
import { textPdf } from './text-pdf';

const blockTags = new Set([
  'address', 'article', 'aside', 'blockquote', 'dd', 'div', 'dl', 'dt', 'fieldset',
  'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tr', 'ul',
]);

/** Extract visible text with paragraph breaks preserved. DOMParser documents
 * are not rendered, so innerText collapses block boundaries (and would keep
 * script/style source, already removed by the caller). */
function extractText(root: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (element.tagName === 'BR') {
      out += '\n';
      return;
    }
    const block = blockTags.has(element.tagName.toLowerCase());
    const cell = element.tagName === 'TD' || element.tagName === 'TH';
    if (block && out && !out.endsWith('\n')) out += '\n';
    for (const child of Array.from(element.childNodes)) walk(child);
    if (block && !out.endsWith('\n')) out += '\n';
    // Keep adjacent table cells from running together in the PDF text.
    else if (cell && !out.endsWith(' ')) out += ' ';
  };
  walk(root);
  return out;
}

export async function htmlPdf(bytes: Uint8Array, signal: AbortSignal) {
  const raw = decodeText(bytes);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  signal.throwIfAborted();
  if (doc.querySelector('parsererror')) throw new DocumentError('invalid');
  const title = doc.querySelector('title')?.textContent?.trim() ?? '';
  // DOMParser documents are not rendered, so innerText would include raw
  // script/style source. Remove non-content elements before extracting.
  doc.querySelectorAll('script, style, noscript, template').forEach((element) => element.remove());
  const bodyText = doc.body ? extractText(doc.body) : '';
  const text = `${title ? `${title}\n\n` : ''}${bodyText}`.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new DocumentError('invalid');
  return textPdf(text, signal);
}
