import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const shot = (name) => path.join(outDir, name);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.screenshot({ path: shot('probe-desktop.png'), fullPage: true });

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
    visible: vis(el),
  });
  return {
    title: document.title,
    h1: [...document.querySelectorAll('h1')].map((e) => e.textContent?.trim()),
    inputs: [...document.querySelectorAll('input, button, select, textarea, a[href]')].map(describe),
    fileInputs: [...document.querySelectorAll('input[type=file]')].map(describe),
    bodyClasses: document.body.className,
    stage: document.querySelector('[data-wb-stage]')?.getAttribute('data-wb-stage'),
    shellStage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
    formData: Object.fromEntries([...document.querySelectorAll('form')].map((f) => [f.id || f.className, { ...Object.fromEntries([...f.attributes].map((a) => [a.name, a.value])) }])),
  };
});
console.log(JSON.stringify(info, null, 2));
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
