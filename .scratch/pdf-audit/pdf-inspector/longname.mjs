import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const work = path.resolve('.scratch/pdf-audit/pdf-inspector');
const longName = 'this-is-a-very-long-pdf-file-name-that-keeps-going-and-going-about-a-quarterly-community-newsletter-final-export-v7-really-final-ünïcode.pdf';
fs.copyFileSync(path.join(corpus, 'simple-3p.pdf'), path.join(work, longName));
fs.copyFileSync(path.join(corpus, 'simple-3p.pdf'), path.join(work, 'UPPER.PDF'));

const browser = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
  for (const name of [longName, 'UPPER.PDF']) {
    await page.setInputFiles('#wb-pdf-inspector-file', path.join(work, name));
    await page.waitForTimeout(1500);
    const out = await page.locator('[data-wb-output]').innerText();
    const err = await page.locator('[data-wb-error]').evaluate(el => el.hasAttribute('hidden') ? '' : el.innerText);
    const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
    console.log(label, name.slice(0, 40), '| pages row:', out.split('\n').slice(0, 3).join(' / '), '| err:', JSON.stringify(err), '| overflow:', JSON.stringify(overflow));
    await page.screenshot({ path: path.join(work, `long-name-${label}.png`), fullPage: true });
  }
  if (errors.length) console.log(label, 'errors:', errors);
  await page.close();
}
await browser.close();
