// Probe how invalid corpus files surface (file-group error vs global error) on watermark-pdf.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const name of ['not-a-pdf.pdf', 'zero-byte.pdf', 'corrupt.pdf', 'protected.pdf', 'acroform.pdf', 'attachment.pdf']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}`);
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    previewPapers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
    files: document.querySelector('[data-files]')?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 300),
    error: document.querySelector('[data-error]')?.textContent?.trim(),
    status: document.querySelector('[data-status]')?.textContent?.trim(),
    runDisabled: document.querySelector('[data-run]')?.disabled,
    chooseError: document.querySelector('[data-choose]')?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 300),
  }));
  console.log(name, JSON.stringify(state), 'LOGS', JSON.stringify(logs));
  await page.close();
}
await browser.close();
