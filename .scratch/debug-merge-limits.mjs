import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:49951/pdf-tools/merge-pdf/');
const info = await page.evaluate(() => {
  const sec = document.querySelector('section[aria-labelledby="merge-limits-title"]');
  const dd = [...document.querySelectorAll('dd')].find((d) => d.textContent?.includes('100 pages'));
  const rect = (el) => el ? { h: el.getBoundingClientRect().height, disp: getComputedStyle(el).display, vis: getComputedStyle(el).visibility, hidden: el.hidden, cls: el.className } : null;
  let chain = [];
  let el = dd;
  while (el && chain.length < 6) { chain.push(`${el.tagName}.${typeof el.className === 'string' ? el.className : ''}[${getComputedStyle(el).display}]`); el = el.parentElement; }
  const dl = sec.querySelector('dl'); const dv = sec.querySelector('dl > div');
  return { section: rect(sec), dd: rect(dd), chain,
    widths: { sec: sec.getBoundingClientRect().width, dl: dl?.getBoundingClientRect().width, div: dv?.getBoundingClientRect().width, dd: dd.getBoundingClientRect().width, reading: getComputedStyle(sec).getPropertyValue('--reading') } };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
