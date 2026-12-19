// Quick smoke: app + landing load, controls inventory, no conversion.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
await mkdir(`${ROOT}shots`, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [] };
page.on('console', (m) => log.console.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => log.pageErrors.push(String(e)));
page.on('requestfailed', (r) => log.failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) log.httpErrors.push(`${r.status()} ${r.url()}`); });

for (const path of ['/app/word-to-pdf/', '/pdf-tools/word-to-pdf/']) {
  const res = await page.goto(BASE + path, { waitUntil: 'networkidle' });
  const info = await page.evaluate(() => ({
    title: document.title,
    robots: document.querySelector('meta[name=robots]')?.content,
    bodyClass: document.body.className,
    choose: [...document.querySelectorAll('button[data-choose]')].map((b) => ({ text: b.textContent.trim(), disabled: b.disabled })),
    run: [...document.querySelectorAll('[data-run]')].map((b) => ({ text: b.textContent.trim(), disabled: b.disabled })),
    appReset: [...document.querySelectorAll('[data-app-reset]')].map((b) => b.getAttribute('aria-label')),
    dropZones: document.querySelectorAll('[data-drop-zone]').length,
    inputs: [...document.querySelectorAll('input[type=file]')].map((i) => i.accept),
    faqs: document.querySelectorAll('main details').length,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  console.log(path, res?.status(), JSON.stringify(info, null, 2));
}
console.log('LOG', JSON.stringify(log, null, 2));
await page.screenshot({ path: `${ROOT}shots/smoke-landing.png`, fullPage: true });
await browser.close();
