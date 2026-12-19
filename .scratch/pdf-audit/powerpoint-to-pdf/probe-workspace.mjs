// Enumerate workspace controls before/after choosing a file (no conversion yet).
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
const list = () => page.evaluate(() => [...document.querySelectorAll('button, a[href], input, [role=button]')]
  .filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; })
  .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 70)}]${el.disabled ? '(disabled)' : ''}`).join(' | '));
console.log('BEFORE:', await list());
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
await (await picker).setFiles({ name: 'deck.pptx', mimeType: MIME, buffer: await readFile(`${FIX}/deck.pptx`) });
await page.waitForTimeout(1000);
console.log('AFTER :', await list());
console.log('BODY  :', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 800));
console.log('ERRORS:', JSON.stringify(errors));
await browser.close();
