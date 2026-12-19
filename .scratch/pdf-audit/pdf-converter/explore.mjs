import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

await page.goto(`${base}/app/pdf-converter/`, { waitUntil: 'networkidle' });
console.log('TITLE:', await page.title());
console.log('URL:', page.url());

const snapshot = await page.evaluate(() => {
  const out = [];
  const walk = (el, depth) => {
    const tag = el.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'path'].includes(tag)) return;
    const attrs = {};
    for (const a of el.attributes || []) {
      if (['class', 'id', 'name', 'type', 'role', 'aria-label', 'accept', 'multiple', 'value', 'placeholder', 'disabled', 'hidden', 'data-wb-field', 'for', 'href', 'download'].includes(a.name)) attrs[a.name] = a.value;
    }
    const ownText = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).filter(Boolean).join(' ');
    out.push(`${'  '.repeat(depth)}<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}> ${ownText.slice(0, 120)}`);
    for (const child of el.children) walk(child, depth + 1);
  };
  walk(document.body, 0);
  return out.join('\n');
});
console.log(snapshot);
await browser.close();
