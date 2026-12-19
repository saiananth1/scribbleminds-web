// Inspect validation feedback for invalid start values.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const route of ['/app/number-pdf-pages/', '/pdf-tools/number-pdf-pages/']) {
  for (const value of ['0', '-1', '1000000', '1.5', '']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
    await page.waitForTimeout(800);
    await page.locator('input[name=start]').fill(value);
    await page.locator('[data-run]').click();
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => {
      const input = document.querySelector('input[name=start]');
      const option = input?.closest('[data-option]');
      return {
        ariaInvalid: input?.getAttribute('aria-invalid'),
        optionError: option?.querySelector('[data-option-error]')?.textContent?.trim(),
        optionErrorHidden: option?.querySelector('[data-option-error]')?.hidden,
        summary: document.querySelector('[data-error]')?.textContent?.trim(),
        summaryVisible: document.querySelector('[data-error-summary]')?.hasAttribute('data-visible'),
        resultsHidden: document.querySelector('[data-results]')?.hidden,
      };
    });
    console.log(route, JSON.stringify(value), JSON.stringify(state));
    await page.close();
  }
}
await browser.close();
