// Refined layout probe for excel-to-pdf (excludes closed <details> and .visually-hidden).
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
await mkdir(`${OUT}shots`, { recursive: true });
const routes = [
  { path: '/app/excel-to-pdf/', name: 'app' },
  { path: '/pdf-tools/excel-to-pdf/', name: 'landing' },
];
const viewports = [
  { width: 1440, height: 1000, name: 'desktop' },
  { width: 390, height: 844, name: 'mobile' },
];
const report = [];
const browser = await chromium.launch({ channel: 'chrome' });
for (const route of routes) {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const consoleErrors = [], pageErrors = [], failedRequests = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
    await page.goto(BASE + route.path, { waitUntil: 'networkidle' });
    const data = await page.evaluate(() => {
      const visible = (el) => {
        if (el.closest('details:not([open])')) return false;
        if (el.closest('[hidden]')) return false;
        if (el.closest('.visually-hidden, .sr-only')) return false;
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button]')]
        .filter(visible)
        .map((el) => {
          const r = el.getBoundingClientRect();
          const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 70);
          return { tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), disabled: el.disabled ?? undefined };
        });
      const main = document.querySelector('main') || document.body;
      const mainRect = main.getBoundingClientRect();
      const clipped = [];
      for (const el of main.querySelectorAll('*')) {
        if (!visible(el)) continue;
        const r = el.getBoundingClientRect();
        // ignore elements that are positioned offscreen by design (e.g. skip links)
        if (r.width && (r.right > window.innerWidth + 1 || r.left < -1)) {
          clipped.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 50), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), left: Math.round(r.left), right: Math.round(r.right) });
        }
      }
      const overlaps = [];
      for (let i = 0; i < interactive.length; i++) for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 2 && oy > 2) overlaps.push(`${a.tag} "${a.text}" <> ${b.tag} "${b.text}" overlap ${ox}x${oy}`);
      }
      const hiddenOverflow = [];
      for (const el of main.querySelectorAll('*')) {
        if (!visible(el)) continue;
        const s = getComputedStyle(el);
        if (/hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
          hiddenOverflow.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 50), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50) });
        }
      }
      return {
        title: document.title, overflowX: document.documentElement.scrollWidth > window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
        mainHeight: Math.round(mainRect.height), interactive,
        clipped: clipped.slice(0, 15), overlaps, hiddenOverflow: hiddenOverflow.slice(0, 15),
      };
    });
    await page.screenshot({ path: `${OUT}shots/${route.name}-${vp.name}-v2.png`, fullPage: true });
    report.push({ route: route.path, viewport: vp, ...data, consoleErrors, pageErrors, failedRequests });
    await context.close();
  }
}
await browser.close();
await writeFile(`${OUT}controls-report-v2.json`, JSON.stringify(report, null, 2));
for (const r of report) {
  console.log(`\n=== ${r.route} @ ${r.viewport.width}x${r.viewport.height} === overflowX=${r.overflowX} (${r.docScrollWidth}/${r.innerWidth}) mainH=${r.mainHeight}`);
  console.log('controls:', r.interactive.map((c) => `${c.tag}[${c.text}]${c.disabled ? '(disabled)' : ''}`).join(' | ') || '(none)');
  if (r.clipped.length) console.log('CLIPPED:', JSON.stringify(r.clipped));
  if (r.overlaps.length) console.log('OVERLAPS:', JSON.stringify(r.overlaps));
  if (r.hiddenOverflow.length) console.log('HIDDEN-OVERFLOW:', JSON.stringify(r.hiddenOverflow));
  if (r.consoleErrors.length) console.log('CONSOLE-ERRORS:', JSON.stringify(r.consoleErrors));
  if (r.pageErrors.length) console.log('PAGE-ERRORS:', JSON.stringify(r.pageErrors));
  if (r.failedRequests.length) console.log('FAILED-REQUESTS:', JSON.stringify(r.failedRequests));
}
