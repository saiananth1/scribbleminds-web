import fs from 'node:fs';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

export function expectedOrder(n) {
  const padded = Math.ceil(n / 4) * 4;
  const order = [];
  for (let s = 0; s < padded / 4; s++) {
    order.push(padded - 1 - 2 * s, 2 * s, 2 * s + 1, padded - 2 - 2 * s);
  }
  return order.map((i) => (i < n ? i : -1));
}

export async function extractPages(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), disableWorkerRendering: true, stopAtErrors: false });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [x0, y0, x1, y1] = page.view;
    const content = await page.getTextContent();
    const items = content.items
      .filter((it) => 'str' in it && it.str.trim())
      .map((it) => ({ text: it.str.replace(/\s+/g, ' ').trim(), x: it.transform[4], y: it.transform[5] }));
    pages.push({ width: x1 - x0, height: y1 - y0, rotate: page.rotate, items });
  }
  await task.destroy();
  return pages;
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();

function pageText(page) {
  return norm(page.items.map((it) => it.text).join(' '));
}

function halfText(page, side) {
  const mid = page.width / 2;
  const items = page.items.filter((it) => (side === 'left' ? it.x < mid : it.x >= mid));
  return norm(items.map((it) => it.text).join(' '));
}

// Build a distinguishing prefix for each source page's text.
function markersFor(sourcePages) {
  const texts = sourcePages.map(pageText);
  return texts.map((text, i) => {
    if (!text) return null;
    let len = Math.min(24, text.length);
    while (len < text.length && texts.some((other, j) => j !== i && other.startsWith(text.slice(0, len)))) len++;
    return text.slice(0, len);
  });
}

export async function verifyBooklet(sourceBytes, outputBytes, label) {
  const problems = [];
  const source = await extractPages(sourceBytes);
  const output = await extractPages(outputBytes);
  const n = source.length;
  const expected = expectedOrder(n);
  const expectedSheets = expected.length / 2;
  if (output.length !== expectedSheets) {
    problems.push(`${label}: sheet count ${output.length}, expected ${expectedSheets} for ${n} source pages`);
  }
  const markers = markersFor(source);
  const sourceHasText = markers.some(Boolean);
  for (let s = 0; s < Math.min(output.length, expectedSheets); s++) {
    const left = expected[2 * s];
    const right = expected[2 * s + 1];
    const out = output[s];
    if (Math.abs(out.width - 842) > 1 || Math.abs(out.height - 595) > 1) {
      problems.push(`${label}: sheet ${s + 1} is ${Math.round(out.width)}x${Math.round(out.height)}, expected 842x595 (A4 landscape)`);
    }
    if (!sourceHasText) continue;
    for (const [side, idx] of [['left', left], ['right', right]]) {
      const got = halfText(out, side);
      const expectedText = idx >= 0 ? markers[idx] : null;
      if (expectedText && !got.includes(expectedText)) {
        problems.push(`${label}: sheet ${s + 1} ${side} is missing source page ${idx + 1} ("${expectedText}") - got "${got.slice(0, 60)}"`);
      }
      if (!expectedText && got) {
        // A blank or padded slot should not contain any source page text.
        const stray = markers.map((m, j) => (m && got.includes(m) ? j + 1 : null)).filter(Boolean);
        if (stray.length) problems.push(`${label}: sheet ${s + 1} ${side} should be blank/padded but contains source page(s) ${stray.join(',')}`);
      }
    }
    // Every marker present in the sheet must match one of its two expected pages.
    const present = markers.map((m, j) => (m && (halfText(out, 'left') + ' ' + halfText(out, 'right')).includes(m) ? j : null)).filter((j) => j !== null);
    for (const j of present) {
      if (j !== left && j !== right) problems.push(`${label}: sheet ${s + 1} contains source page ${j + 1} which does not belong there (expected ${left + 1}, ${right + 1})`);
    }
  }
  // Structural check: each sheet must be a valid PDF page with a drawable XObject for each non-blank expected slot.
  const outDoc = await PDFDocument.load(outputBytes, { ignoreEncryption: true, updateMetadata: false });
  outDoc.getPages().forEach((page, i) => {
    const xo = page.node.Resources()?.lookup(PDFName.of('XObject'));
    const entries = xo instanceof PDFDict ? xo.entries() : [];
    const expectedSlots = [expected[2 * i], expected[2 * i + 1]].filter((idx) => idx >= 0 && markers[idx]);
    if (entries.length < expectedSlots.length) {
      problems.push(`${label}: sheet ${i + 1} has ${entries.length} drawn page(s), expected at least ${expectedSlots.length}`);
    }
  });
  return { problems, sourcePages: n, sheets: output.length };
}

if (process.argv[1]?.endsWith('verify-lib.mjs')) {
  const [src, out] = process.argv.slice(2);
  const res = await verifyBooklet(fs.readFileSync(src), fs.readFileSync(out), out);
  console.log(res.problems.length ? res.problems.join('\n') : `OK ${out}: ${res.sourcePages} source pages -> ${res.sheets} sheets`);
}
