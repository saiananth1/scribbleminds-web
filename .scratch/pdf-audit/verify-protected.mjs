import { chromium } from 'playwright';
const browser = await chromium.launch();
for (const slug of ['extract-pdf-images', 'delete-pdf-pages', 'edit-pdf']) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await page.goto(`http://127.0.0.1:4361/app/${slug}/`);
  await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
  await page.waitForTimeout(1200);
  const btn = page.locator('[data-run], button[type=submit]').first();
  if (await btn.isEnabled().catch(() => false)) await btn.click().catch(() => {});
  await page.waitForTimeout(3000);
  const msg = await page.locator('[data-error], [data-group-error], [data-wb-error], .pdf-error, .form-error').first().innerText().catch(() => '');
  console.log(slug, '->', JSON.stringify(msg.slice(0, 160)));
}
await browser.close();
