import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
for (const url of ['http://127.0.0.1:4361/pdf-tools/pdf-remove-metadata/', 'http://127.0.0.1:4361/app/pdf-remove-metadata/']) {
  await page.goto(url);
  await page.waitForTimeout(800);
  console.log('===', url);
  const info = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.innerText,
    inputs: [...document.querySelectorAll('input, select, button, a[download]')].map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type'),
      name: el.getAttribute('name'),
      id: el.id,
      text: (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 60),
      attrs: ['data-run', 'data-wb-run', 'data-wb-clear', 'disabled', 'data-wb-file', 'accept'].map((a) => el.hasAttribute(a) ? `${a}=${el.getAttribute(a) ?? ''}` : null).filter(Boolean).join(' '),
      visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
    })),
  }));
  console.log(JSON.stringify(info, null, 1));
}
await browser.close();
