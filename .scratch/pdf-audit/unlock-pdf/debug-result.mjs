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
console.log('result summary:', JSON.stringify(await page.locator('[data-result-summary]').textContent()));
console.log('result-html:', (await page.locator('[data-results]').innerHTML()).replace(/\s+/g, ' ').slice(0, 3000));
const links = await page.locator('[data-result-continue] a').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') })));
console.log('continue links:', JSON.stringify(links, null, 2));
for (const link of links) {
  const res = await page.request.get(new URL(link.href, BASE).toString());
  console.log(link.href, res.status());
}
await browser.close();
