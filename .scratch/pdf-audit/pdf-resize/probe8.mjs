import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
console.log('stage before', await page.evaluate(() => ({ form: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage, shell: document.querySelector('.wb-shell')?.dataset.wbStage, app: document.querySelector('form[data-workbench-tool]')?.dataset.wbApp })));
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.waitForTimeout(500);
console.log('stage after', await page.evaluate(() => ({ form: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage, shell: document.querySelector('.wb-shell')?.dataset.wbStage, runVisible: !!document.querySelector('[data-wb-run]')?.offsetParent })));
const immediate = await page.evaluate(() => {
  const run = document.querySelector('[data-wb-run]');
  run.click();
  return { err: document.querySelector('[data-wb-error]')?.textContent, status: document.querySelector('[data-wb-status]')?.textContent };
});
await page.waitForTimeout(50);
const after = await page.evaluate(() => ({ err: document.querySelector('[data-wb-error]')?.textContent, status: document.querySelector('[data-wb-status]')?.textContent, out: document.querySelector('[data-wb-output]')?.innerHTML.slice(0, 300) }));
console.log('click immediate', immediate, 'after 50ms', after);
await page.waitForTimeout(3000);
console.log('after 3s', await page.evaluate(() => ({ err: document.querySelector('[data-wb-error]')?.textContent, status: document.querySelector('[data-wb-status]')?.textContent, out: document.querySelector('[data-wb-output]')?.innerHTML.slice(0, 300) })));
await browser.close();
