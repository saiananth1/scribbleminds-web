import path from 'node:path';
import { launch, open, readUi, convert, verifyPdf, OUT, saveJson } from './harness.mjs';

const browser = await launch();
const results = {};

async function runHtml(name, html, savePdf) {
  const { context, page, logs } = await open(browser);
  await page.setInputFiles('input[data-file]', { name: `${name}.html`, mimeType: 'text/html', buffer: Buffer.from(html) });
  await page.waitForTimeout(800);
  const result = await convert(page, { savePath: path.join(OUT, savePdf) });
  const entry = { error: result.ui.error, resultsHidden: result.ui.resultsHidden, download: result.download?.suggestedFilename, logs };
  if (result.download) {
    const verified = await verifyPdf(result.download.path);
    entry.pageCount = verified.pageCount;
    entry.allSizesLetter = verified.sizes.every(([w, h]) => w === 612 && h === 792);
    entry.text = verified.text;
  }
  await context.close();
  return entry;
}

// 100 paragraphs: every line must survive exactly once across page breaks.
{
  const lines = Array.from({ length: 100 }, (_, i) => `Line ${i + 1}`);
  const entry = await runHtml('hundred', `<!doctype html><html><body>${lines.map((l) => `<p>${l}</p>`).join('')}</body></html>`, 'boundary-100.pdf');
  const text = entry.text ?? '';
  entry.missing = lines.filter((l) => !new RegExp(`${l}\\b`).test(text));
  entry.duplicated = lines.filter((l) => (text.match(new RegExp(`${l}\\b`, 'g')) ?? []).length > 1);
  delete entry.text;
  results.hundred = entry;
}

// Exactly 50 pages: title line + blank line + 2398 paragraph lines = 2400 lines = 50 pages.
for (const [name, count] of [['fifty-pages-exact', 2398], ['fifty-one-pages', 2399]]) {
  const body = Array.from({ length: count }, (_, i) => `<p>R ${i + 1}</p>`).join('');
  const html = `<!doctype html><html><head><title>T</title></head><body>${body}</body></html>`;
  const entry = await runHtml(name, html, `${name}.pdf`);
  if (entry.text) {
    entry.firstLine = entry.text.slice(0, 30);
    entry.lastLine = entry.text.slice(-30);
    delete entry.text;
  }
  results[name] = entry;
}

saveJson('boundary-results.json', results);
console.log(JSON.stringify(results, null, 2));
await browser.close();
