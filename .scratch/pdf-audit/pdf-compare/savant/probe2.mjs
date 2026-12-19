import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);

const info = await page.evaluate(() => {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.getAttribute('type'),
    id: el.id,
    name: el.getAttribute('name'),
    accept: el.getAttribute('accept'),
    multiple: el.hasAttribute('multiple'),
    text: (el.textContent || '').trim().slice(0, 80),
    aria: el.getAttribute('aria-label'),
  });
  const all = [...document.querySelectorAll('input, button, select, textarea')];
  return {
    title: document.title,
    h1: [...document.querySelectorAll('h1')].map((e) => e.textContent?.trim()),
    visibleControls: all.filter(vis).map(describe),
    fileInputs: [...document.querySelectorAll('input[type=file]')].map((el) => ({ ...describe(el), visible: vis(el) })),
    bodyClasses: document.body.className,
    formAttrs: (() => { const f = document.querySelector('form[data-workbench-tool]'); return f ? Object.fromEntries([...f.attributes].map((a) => [a.name, a.value.slice(0, 300)])) : null; })(),
    dropText: document.querySelector('[data-wb-drop]')?.textContent?.trim(),
    errorText: document.querySelector('[data-wb-error]')?.textContent,
    statusText: document.querySelector('[data-wb-status]')?.textContent,
    outputMeta: document.querySelector('[data-wb-meta]')?.textContent,
    overflow: { docScrollWidth: document.documentElement.scrollWidth, docClientWidth: document.documentElement.clientWidth, bodyScrollWidth: document.body.scrollWidth },
    panels: [...document.querySelectorAll('section')].filter(vis).map((s) => ({ cls: s.className, aria: s.getAttribute('aria-label'), rect: s.getBoundingClientRect().toJSON() })),
  };
});
console.log(JSON.stringify(info, null, 2));
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
