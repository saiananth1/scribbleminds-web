import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:49911';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
const docx = await readFile(fileURLToPath(new URL('../tests/fixtures/office/meeting.docx', import.meta.url)));

for (let round = 1; round <= 2; round += 1) {
  await page.goto(`${base}/pdf-tools/word-to-pdf/`);
  await page.locator('input[type=file]').setInputFiles({ name: 'meeting.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
  await page.getByRole('button', { name: 'Convert Word to PDF', exact: true }).click();
  const start = Date.now();
  let done = false;
  while (Date.now() - start < 90000) {
    const state = await page.evaluate(() => ({
      status: document.querySelector('[data-status]')?.textContent ?? '',
      error: document.querySelector('[data-error]')?.textContent ?? '',
    }));
    if (round === 1 && Date.now() - start > 5000 && !done) console.log('round1 state:', JSON.stringify(state));
    if (state.error || (state.status && state.status !== 'Processing your files…' && !state.status.includes('Loading'))) { done = true; console.log(`round${round} done in ${Math.round((Date.now() - start) / 1000)}s`, JSON.stringify(state).slice(0, 160)); break; }
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (!done) console.log(`round${round} TIMEOUT`, JSON.stringify(await page.evaluate(() => ({ s: document.querySelector('[data-status]')?.textContent, e: document.querySelector('[data-error]')?.textContent }))));
}
await browser.close();
