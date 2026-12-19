import { chromium } from 'playwright';
import { BASE, CORPUS, out, choosePdf } from './helpers.mjs';
import fs from 'node:fs';

const cases = [
  { src: 'simple-3p.pdf', name: 'locked-simple-3p-audit-secret-1.pdf', password: 'audit-secret-1' },
  { src: 'twelve-pages.pdf', name: 'locked-twelve-pages-audit-secret-1.pdf', password: 'audit-secret-1' },
  { src: 'one-page.pdf', name: 'locked-one-page-audit-secret-1.pdf', password: 'audit-secret-1' },
  { src: 'simple-3p.pdf', name: 'locked-simple-3p-unicode.pdf', password: 'Montréal-étoile-✓' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
for (const c of cases) {
  await page.goto(`${BASE}/app/protect-pdf/`);
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await choose.waitFor();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Choose PDF');
    return b && !b.disabled;
  });
  await choosePdf(page, `${CORPUS}/${c.src}`);
  await page.getByLabel('Open password', { exact: true }).fill(c.password);
  await page.getByLabel('Confirm password', { exact: true }).fill(c.password);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  await link.waitFor({ timeout: 60000 });
  const downloadPromise = page.waitForEvent('download');
  await link.click();
  const download = await downloadPromise;
  const target = out(c.name);
  await download.saveAs(target);
  console.log('wrote', target, fs.statSync(target).size, 'bytes');
}
await browser.close();
