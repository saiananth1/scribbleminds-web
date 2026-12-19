import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERROR:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.waitForTimeout(1500);
const info = await page.evaluate(() => ({
  buttons: [...document.querySelectorAll('button, [role=button], a')].map((b) => ({ tag: b.tagName, text: b.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60), aria: b.getAttribute('aria-label'), disabled: b.disabled ?? null, hidden: b.offsetParent === null && getComputedStyle(b).position !== 'fixed' })).filter((b) => !b.hidden && (b.text || b.aria)),
  selects: [...document.querySelectorAll('select')].map((s) => ({ id: s.id, value: s.value, options: [...s.options].map((o) => [o.value, o.textContent?.trim()]) })),
  status: [...document.querySelectorAll('[role=status], [aria-live]')].map((n) => n.textContent?.trim().replace(/\s+/g, ' ').slice(0, 200)),
}));
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-resize/probe-after-file.png', fullPage: false });
await browser.close();
