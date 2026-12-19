import { launch, newPage, openTool, pickPdf, screenshot, CORPUS } from './helpers.mjs';

const DIR = new URL('.', import.meta.url).pathname;
const browser = await launch();
const { context, page } = await newPage(browser);
for (const file of ['zero-byte.pdf', 'not-a-pdf.pdf']) {
  await openTool(page);
  await pickPdf(page, `${CORPUS}/${file}`);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const visible = (el) => !!(el && el.offsetParent !== null);
    const texts = {};
    for (const sel of ['#file-pdf-error', '[data-group-error]', '[data-error-summary]', '[data-error-summary] [data-error]', '[data-status]']) {
      const el = document.querySelector(sel);
      texts[sel] = el ? { visible: visible(el), text: el.innerText.trim() } : null;
    }
    const pw = document.querySelector('#field-password');
    const run = document.querySelector('[data-run]');
    return { texts, passwordVisible: visible(pw), runDisabled: run ? run.disabled : null, workspaceHidden: document.querySelector('[data-generic-workspace]')?.hidden };
  });
  console.log(file, JSON.stringify(info));
  console.log('SHOT', await screenshot(page, DIR, `select-${file.replace(/\.pdf$/, '')}`));
}
await context.close();
await browser.close();
