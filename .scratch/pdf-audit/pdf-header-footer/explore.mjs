// Explore the pdf-header-footer UI on landing and app routes.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = new URL('.', import.meta.url).pathname;
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();

for (const [name, path] of [['landing', '/pdf-tools/pdf-header-footer/'], ['app', '/app/pdf-header-footer/']]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', m => logs.push(`console.${m.type()}: ${m.text()}`));
  page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const html = await page.content();
  await writeFile(`${OUT}${name}.html`, html);
  const summary = await page.evaluate(() => {
    const form = document.querySelector('form');
    return {
      title: document.title,
      bodyClass: document.body.className,
      stage: form?.getAttribute('data-wb-stage'),
      inputs: [...(form?.querySelectorAll('input, select, textarea, button') ?? [])].map(el => ({
        tag: el.tagName,
        type: el.getAttribute('type'),
        name: el.getAttribute('name'),
        id: el.id,
        value: el.value,
        hidden: el.offsetParent === null && el.tagName !== 'INPUT' ? true : undefined,
        text: el.tagName === 'BUTTON' ? el.textContent.trim().slice(0, 60) : undefined,
      })),
      dropText: form?.querySelector('[data-wb-drop]')?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 300),
    };
  });
  console.log(`\n===== ${name} ${path} =====`);
  console.log(JSON.stringify(summary, null, 1));
  console.log('logs:', logs.length ? logs : '(none)');
  await page.screenshot({ path: `${OUT}${name}-initial.png`, fullPage: false });
  await page.close();
}
await browser.close();
