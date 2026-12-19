import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/crop-pdf-pages/`);
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(800);
console.log(await page.evaluate(() => {
  const el = document.querySelector('[data-clear]');
  const chain = [];
  let n = el;
  while (n && n !== document.body) {
    const cs = getComputedStyle(n);
    chain.push(`${n.tagName.toLowerCase()}${n.className ? '.' + String(n.className).split(' ').join('.') : ''} hidden=${n.hidden} display=${cs.display} visibility=${cs.visibility} rect=${JSON.stringify(n.getBoundingClientRect().toJSON())}`);
    n = n.parentElement;
  }
  return { hidden: el.hidden, disabled: el.disabled, chain };
}));
await browser.close();
