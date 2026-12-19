import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file, setup) {
  await page.goto('http://127.0.0.1:4361/app/pdf-studio/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  if (setup) await setup(page);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim();
  const links = await page.locator('a[download]').count();
  return err ? JSON.stringify(err.slice(0, 110)) : `downloads ${links}`;
}
console.log('protected ->', await run('.scratch/pdf-edge-corpus/files/protected.pdf'));
console.log('45 deg ->', await run('.scratch/pdf-edge-corpus/files/simple-3p.pdf', async p => {
  await p.locator('select[name=mode]').selectOption('rotate').catch(() => {});
  await p.locator('input[name=degrees]').fill('45').catch(() => {});
}));
console.log('extract 999 ->', await run('.scratch/pdf-edge-corpus/files/simple-3p.pdf', async p => {
  await p.locator('select[name=mode]').selectOption('extract').catch(() => {});
  await p.locator('input[name=pages]').fill('999').catch(() => {});
}));
await browser.close();
