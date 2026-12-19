// What does the UI show right after uploading an unreadable PDF, before running?
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const file of ['corrupt.pdf', 'not-a-pdf.pdf', 'protected.pdf']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/app/number-pdf-pages/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${file}`);
  await page.waitForTimeout(4000);
  const state = await page.evaluate(() => ({
    groupError: document.querySelector('[data-group-error]')?.textContent?.trim(),
    summaryError: document.querySelector('[data-error]')?.textContent?.trim(),
    status: document.querySelector('[data-status]')?.textContent,
    files: [...document.querySelectorAll('[data-files] li')].map((li) => li.textContent.trim()),
    previewPlaceholder: document.querySelector('[data-generic-preview] .converter-preview-placeholder')?.textContent?.trim(),
    previewText: document.querySelector('[data-generic-preview]')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 200),
    papers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
    runDisabled: document.querySelector('[data-run]')?.disabled,
    errorVisible: document.querySelector('[data-error-summary]')?.hasAttribute('data-visible'),
  }));
  console.log(file, JSON.stringify(state, null, 1));
  console.log('LOGS', logs);
  await page.close();
}
await browser.close();
