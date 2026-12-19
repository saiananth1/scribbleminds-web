import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);

const samples = [
  '   leading spaces',
  '\t\ttab at start',
  'x'.repeat(5000),
  Array.from({ length: 300 }, (_, i) => `w${i} ${'word '.repeat(i % 7)}`).join('\n'),
  '   ',
  'nb\u00a0space',
  '\u201cquotes\u201d \u2014 dash \u2026 ellipsis \u00a9\u00ae\u00a5',
  '\n'.repeat(20) + 'after blanks',
  'crlf line\r\nmixed\ncr only\rend',
  'trailing space ',
  Array.from({ length: 60 }, () => 'word '.repeat(30)).join('\n'),
  'Cyrillic Привет\nThai สวัสดี',
  'a'.repeat(96) + '\n' + 'b'.repeat(97) + '\n' + 'c'.repeat(98) + '\n',
  Array.from({ length: 48 }, (_, i) => `Page one line ${i + 1}`).join('\n') + '\nPage two',
];
const content = samples.join('\n');
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
await (await chooser).setFiles({ name: 'adversarial.txt', mimeType: 'text/plain', buffer: Buffer.from(content) });
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 180_000 });
const error = (await page.locator('[data-error]').first().textContent())?.trim();
if (error) {
  console.log('ERROR:', error);
} else {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i += 1) {
    const p = await doc.getPage(i);
    const c = await p.getTextContent();
    text += c.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ') + '\n';
  }
  console.log('pages:', doc.numPages);
  await task.destroy();
  const squash = (v) => v.replace(/\s+/g, '');
  const expected = content.replace(/\r\n?/g, '\n');
  console.log('intact:', squash(text) === squash(expected));
  if (squash(text) !== squash(expected)) {
    // Find first divergence.
    const a = squash(text);
    const b = squash(expected);
    let i = 0;
    while (i < Math.min(a.length, b.length) && a[i] === b[i]) i += 1;
    console.log('first divergence at', i);
    console.log('actual  :', JSON.stringify(a.slice(Math.max(0, i - 40), i + 80)));
    console.log('expected:', JSON.stringify(b.slice(Math.max(0, i - 40), i + 80)));
  }
}
console.log('log:', log);
await browser.close();
