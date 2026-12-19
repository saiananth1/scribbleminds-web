import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.selectOption('#wb-pdf-resize-paper', 'a5');
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1500);
console.log('ACTIONS:', await page.locator('[data-wb-actions]').innerText());
console.log('HTML:', (await page.locator('[data-wb-actions]').innerHTML()).slice(0, 1500));
const dl = page.waitForEvent('download');
await page.locator('[data-wb-actions] a').first().click();
const download = await dl;
console.log('download:', download.suggestedFilename(), await download.path());
await browser.close();
