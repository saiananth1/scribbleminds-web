import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '.scratch/pdf-audit/pdf-page-dimensions';
const longName = 'this-is-a-very-long-pdf-file-name-that-keeps-going-and-going-about-a-quarterly-community-newsletter-final-export-v7-really-final-ünïcode.pdf';
fs.copyFileSync(`${corpus}/mixed-sizes.pdf`, `${scratch}/${longName}`);

const browser = await chromium.launch();

// 1. rapid zoom reproduction
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
  await page.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: 'Zoom in' }).click(); await page.waitForTimeout(200); }
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Fit to width' }).click();
  for (let i = 0; i < 12; i++) { await page.getByRole('button', { name: 'Zoom in' }).click({ timeout: 5000 }).catch(e => console.log('plus click failed at', i)); }
  await page.waitForTimeout(1000);
  console.log('rapid zoom state:', JSON.stringify(await page.evaluate(() => ({
    label: document.querySelector('[data-zoom-label]')?.textContent,
    outDisabled: document.querySelector('[data-zoom-out]')?.disabled,
    inDisabled: document.querySelector('[data-zoom-in]')?.disabled,
  }))));
  await page.getByRole('button', { name: 'Zoom out' }).click({ timeout: 5000 }).then(() => console.log('zoom out click OK')).catch(e => console.log('zoom out click FAILED (repro)'));
  await page.close();
}

// 2. upload again opens file chooser
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(corpus + '/simple-3p.pdf');
  await page.waitForTimeout(2000);
  const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).then(() => 'filechooser opened').catch(() => 'NO filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  console.log('upload again:', await chooser);
  await page.close();
}

// 3. long unicode filename at mobile
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(`${scratch}/${longName}`);
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    docClientW: document.documentElement.clientWidth,
    meta: document.querySelector('[data-generic-meta], .converter-preview-meta')?.textContent?.slice(0, 120),
    metaRect: (() => { const m = document.querySelector('[data-generic-meta], .converter-preview-meta'); const r = m?.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), scrollW: m.scrollWidth, clientW: m.clientWidth } : null; })(),
    rows: document.querySelectorAll('main table tr').length,
  }));
  console.log('long-name mobile:', JSON.stringify(state, null, 1));
  console.log('long-name logs:', logs.length ? logs.join('\n') : '(none)');
  await page.screenshot({ path: `${scratch}/long-name-mobile.png`, fullPage: true });
  await page.close();
}

// 4. preview panning at mobile
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
  await page.waitForTimeout(2500);
  console.log('mobile pan:', JSON.stringify(await page.evaluate(() => {
    const pages = document.querySelector('.preview-pages');
    const paper = document.querySelector('.preview-paper');
    const cs = getComputedStyle(pages);
    return { panX: pages.hasAttribute('data-pan-x'), overflowX: cs.overflowX, pagesClientW: pages.clientWidth, pagesScrollW: pages.scrollWidth, paperW: Math.round(paper.getBoundingClientRect().width), paperRight: Math.round(paper.getBoundingClientRect().right) };
  })));
  await page.close();
}
await browser.close();
