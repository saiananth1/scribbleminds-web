// Longer-wait probe for files that neither preview nor error quickly.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const name of ['not-a-pdf.pdf', 'corrupt.pdf', 'protected.pdf', 'zero-byte.pdf']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}`);
  await page.waitForTimeout(9000);
  const state = await page.evaluate(() => ({
    previewPapers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
    filesHTML: document.querySelector('[data-files]')?.innerHTML?.replace(/\s+/g, ' ').slice(0, 600),
    error: document.querySelector('[data-error]')?.textContent?.trim(),
    status: document.querySelector('[data-status]')?.textContent?.trim(),
    runDisabled: document.querySelector('[data-run]')?.disabled,
    workspaceHidden: document.querySelector('[data-generic-workspace]')?.hidden,
  }));
  console.log(name, JSON.stringify(state, null, 1), 'LOGS', JSON.stringify(logs));
  await page.close();
}
await browser.close();
