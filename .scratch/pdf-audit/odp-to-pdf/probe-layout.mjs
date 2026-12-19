// Layout + control enumeration for odp-to-pdf at desktop and mobile.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
await mkdir(`${ROOT}shots`, { recursive: true });

const routes = [
  { path: '/app/odp-to-pdf/', name: 'app' },
  { path: '/pdf-tools/odp-to-pdf/', name: 'landing' },
];
const viewports = [
  { width: 1440, height: 1000, name: 'desktop' },
  { width: 390, height: 844, name: 'mobile' },
];

const report = [];
const browser = await chromium.launch();
for (const route of routes) {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));

    await page.goto(BASE + route.path, { waitUntil: 'networkidle' });

    const data = await page.evaluate(() => {
      const visible = (el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button]')]
        .filter(visible)
        .map((el) => {
          const r = el.getBoundingClientRect();
          const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 80);
          return { tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), disabled: el.disabled ?? undefined, href: el.getAttribute('href') ?? undefined };
        });
      const doc = document.documentElement;
      const overflowX = doc.scrollWidth > window.innerWidth;
      const clipped = [...document.querySelectorAll('body *')].filter(visible).map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.right > window.innerWidth + 1 || r.left < -1)
        .map(({ el, r }) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) }))
        .slice(0, 20);
      const overlaps = [];
      for (let i = 0; i < interactive.length; i++) {
        for (let j = i + 1; j < interactive.length; j++) {
          const a = interactive[i], b = interactive[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 2 && oy > 2) overlaps.push(`${a.tag} "${a.text}" <> ${b.tag} "${b.text}" overlap ${ox}x${oy}`);
        }
      }
      const hiddenOverflow = [...document.querySelectorAll('body *')].filter(visible).filter((el) => {
        const s = getComputedStyle(el);
        return /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
      }).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) })).slice(0, 20);
      // text clipped by fixed-height containers
      const clippedText = [...document.querySelectorAll('body *')].filter(visible).filter((el) => {
        const s = getComputedStyle(el);
        return /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0 && (el.textContent || '').trim();
      }).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) })).slice(0, 20);
      return { title: document.title, overflowX, docScrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, interactive, clipped, overlaps, hiddenOverflow, clippedText };
    });

    await page.screenshot({ path: `${ROOT}shots/${route.name}-${vp.name}.png`, fullPage: true });
    report.push({ route: route.path, viewport: vp, ...data, consoleErrors, pageErrors, failedRequests });
    await context.close();
  }
}
await browser.close();
await writeFile(`${ROOT}layout-report.json`, JSON.stringify(report, null, 2));
for (const r of report) {
  console.log(`\n=== ${r.route} @ ${r.viewport.width}x${r.viewport.height} ===`);
  console.log('title:', r.title, '| overflowX:', r.overflowX, `(scrollWidth ${r.docScrollWidth} vs ${r.innerWidth})`);
  console.log('controls:', r.interactive.map((c) => `${c.tag}[${c.text}]${c.disabled ? '(disabled)' : ''}`).join(' | '));
  if (r.clipped.length) console.log('CLIPPED:', JSON.stringify(r.clipped));
  if (r.overlaps.length) console.log('OVERLAPS:', JSON.stringify(r.overlaps));
  if (r.hiddenOverflow.length) console.log('HIDDEN-OVERFLOW:', JSON.stringify(r.hiddenOverflow));
  if (r.clippedText.length) console.log('CLIPPED-TEXT:', JSON.stringify(r.clippedText));
  if (r.consoleErrors.length) console.log('CONSOLE-ERRORS:', JSON.stringify(r.consoleErrors));
  if (r.pageErrors.length) console.log('PAGE-ERRORS:', JSON.stringify(r.pageErrors));
  if (r.failedRequests.length) console.log('FAILED-REQUESTS:', JSON.stringify(r.failedRequests));
}
