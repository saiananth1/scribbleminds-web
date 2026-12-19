import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.waitForTimeout(800);
const html = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Resize PDF/.test(b.textContent ?? ''));
  const side = btn?.closest('form, section, aside, div');
  return btn?.outerHTML + '\n\n' + (side?.parentElement?.outerHTML ?? '').slice(0, 3000);
});
console.log(html);
await browser.close();
