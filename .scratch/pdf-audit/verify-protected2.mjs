import { chromium } from 'playwright';
const browser = await chromium.launch();
const cases = [['extract-pdf-images', 'Extract JPEGs'], ['edit-pdf', null]];
for (const [slug, action] of cases) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await page.goto(`http://127.0.0.1:4361/app/${slug}/`);
  await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
  await page.waitForTimeout(1500);
  if (action) await page.getByRole('button', { name: action, exact: true }).click().catch(e => console.log('click failed', e.message.slice(0, 100)));
  await page.waitForTimeout(4000);
  const msg = await page.locator('[data-error], [data-group-error], [data-wb-error], .pdf-error, .form-error, .wb-error').first().innerText().catch(() => '');
  console.log(slug, '->', JSON.stringify(msg.slice(0, 160)));
}
await browser.close();
