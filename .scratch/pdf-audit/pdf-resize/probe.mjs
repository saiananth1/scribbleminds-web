import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
for (const route of ['/pdf-tools/pdf-resize/', '/app/pdf-resize/']) {
  const res = await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('=== ', route, res?.status());
  const info = await page.evaluate(() => {
    const root = document.querySelector('[data-workbench-tool]')?.closest('[data-wb-root], main, body') ?? document.body;
    return {
      title: document.title,
      h1: [...document.querySelectorAll('h1')].map((h) => h.textContent?.trim()),
      buttons: [...document.querySelectorAll('button')].map((b) => ({ text: b.textContent?.trim().slice(0, 60), aria: b.getAttribute('aria-label'), disabled: b.disabled, hidden: !!(b.offsetParent === null) })).filter((b) => !b.hidden && (b.text || b.aria)),
      inputs: [...document.querySelectorAll('input')].map((i) => ({ type: i.type, accept: i.accept, id: i.id, aria: i.getAttribute('aria-label'), hidden: i.hidden })),
      selects: [...document.querySelectorAll('select')].map((s) => ({ id: s.id, value: s.value, options: [...s.options].map((o) => [o.value, o.textContent?.trim()]) })),
      text: root.textContent?.replace(/\s+/g, ' ').slice(0, 400),
    };
  });
  console.log(JSON.stringify(info, null, 1));
}
await browser.close();
