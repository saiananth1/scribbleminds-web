import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const work = path.resolve('.scratch/pdf-audit/pdf-inspector');
const doc = await PDFDocument.create();
doc.addPage([300, 400]);
doc.setTitle('Résumé – Q1 “Report” — a very long title that keeps going to test wrapping in the inspector table at narrow widths');
doc.setAuthor('Ana Ng');
doc.setSubject('Quarterly summary');
doc.setKeywords(['alpha', 'beta']);
doc.setCreator('Test Creator');
doc.setProducer('Test Producer');
doc.setCreationDate(new Date('2026-01-02T03:04:05Z'));
doc.setModificationDate(new Date('2026-02-03T04:05:06Z'));
const bytes = await doc.save();
fs.writeFileSync(path.join(work, 'metadata-rich.pdf'), bytes);

const expectedDoc = await PDFDocument.load(fs.readFileSync(path.join(work, 'metadata-rich.pdf')));
const expected = {
  Pages: String(expectedDoc.getPageCount()),
  Title: expectedDoc.getTitle(),
  Author: expectedDoc.getAuthor(),
  Subject: expectedDoc.getSubject(),
  'Creator / Producer': `${expectedDoc.getCreator()} / ${expectedDoc.getProducer()}`,
  'Page sizes (sample)': 'P1: 300×400 pt',
};

const browser = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('#wb-pdf-inspector-file', path.join(work, 'metadata-rich.pdf'));
  await page.waitForSelector('button.wb-run-btn:visible');
  await page.locator('button.wb-run-btn').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
  const rows = await page.evaluate(() => {
    const out = {};
    for (const tr of document.querySelectorAll('[data-wb-output] tr')) {
      const td = tr.querySelectorAll('td');
      if (td.length === 2) out[td[0].innerText.trim()] = td[1].innerText.trim();
    }
    return out;
  });
  const mismatches = {};
  for (const [k, v] of Object.entries(expected)) if (rows[k] !== v) mismatches[k] = { expected: v, actual: rows[k] };
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
  console.log(label, '| mismatches:', JSON.stringify(mismatches), '| overflow:', JSON.stringify(overflow), '| errors:', JSON.stringify(errors));
  console.log(label, '| title row:', JSON.stringify(rows.Title));
  await page.screenshot({ path: path.join(work, `metadata-rich-${label}.png`), fullPage: true });
  await page.close();
}
await browser.close();
