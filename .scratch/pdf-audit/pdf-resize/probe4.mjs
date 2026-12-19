import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.selectOption('#wb-pdf-resize-paper', 'a5');
const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1500);
const out = await page.evaluate(() => ({
  output: document.querySelector('[data-wb-output]')?.outerHTML?.slice(0, 2500),
  notices: [...document.querySelectorAll('[role=status],[role=alert],[aria-live],[data-tone]')].map((n) => n.outerHTML.slice(0, 400)),
}));
console.log(out.output);
console.log('--- notices');
console.log(out.notices.join('\n'));
const download = await dl;
console.log('download:', download?.suggestedFilename());
await browser.close();
