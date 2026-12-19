import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/encrypted-content.pdf');
  await page.locator('select[name=parity]').waitFor({ state: 'visible' });
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 90000 });
  console.log(viewport.label, 'error=', JSON.stringify(await page.locator('[data-wb-error]').innerText()));
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  console.log(viewport.label, 'overflow=', JSON.stringify(overflow));
  await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/bug-encrypted-${viewport.label}.png`, fullPage: true });
  await page.close();
}
await browser.close();
