import { chromium } from 'playwright';
import { BASE, out, choosePdf } from './helpers.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/unlock-pdf/`, { waitUntil: 'networkidle' });
await choosePdf(page, out('locked-simple-3p-audit-secret-1.pdf'));
await page.getByLabel('PDF password', { exact: true }).fill('audit-secret-1');
await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 60000 });
await page.waitForTimeout(1000);
const controls = await page.locator('[data-results] button, [data-results] a').evaluateAll((els) => els.map((el) => ({
  tag: el.tagName,
  text: el.textContent.trim().slice(0, 60),
  label: el.getAttribute('aria-label'),
  role: el.getAttribute('role'),
  title: el.getAttribute('title'),
  hidden: el.hidden || el.closest('[hidden]') !== null,
  menu: el.getAttribute('aria-haspopup'),
  expanded: el.getAttribute('aria-expanded'),
})));
console.log(JSON.stringify(controls, null, 2));
console.log('results headings:', await page.locator('[data-results] h2, [data-results] h3').allTextContents());
await browser.close();
