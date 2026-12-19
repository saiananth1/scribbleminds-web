import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';

const browser = await chromium.launch();
for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  const consoleErrors = [];
  const pageErrors = [];
  const failed = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('requestfailed', (r) => failed.push(`${r.url()} :: ${r.failure()?.errorText}`));

  for (const route of ['/pdf-tools/markdown-to-pdf/', '/app/markdown-to-pdf/']) {
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const visible = (el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const controls = [...document.querySelectorAll('form button, form input, form select, form textarea, form a')]
        .filter(visible)
        .map((el) => `${el.tagName.toLowerCase()}${el.type ? `[type=${el.type}]` : ''}${el.className ? '.' + String(el.className).split(' ').filter(Boolean).join('.') : ''} :: "${(el.textContent || el.value || el.placeholder || el.getAttribute('aria-label') || '').trim().slice(0, 80)}"`);
      const stage = document.querySelector('.wb-shell')?.dataset.wbStage;
      return {
        title: document.title,
        h1: document.querySelector('h1')?.textContent?.trim(),
        stage,
        visibleControls: controls,
        formVisible: [...document.querySelectorAll('form')].some(visible),
        docWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    console.log(`\n=== ${name} ${route} ===`);
    console.log(JSON.stringify(info, null, 2));
    await page.screenshot({ path: `${OUT}/screens/probe-${name}-${route.split('/').filter(Boolean).pop()}.png`, fullPage: true });
  }
  console.log(`\n[${name}] consoleErrors:`, consoleErrors);
  console.log(`[${name}] pageErrors:`, pageErrors);
  console.log(`[${name}] failedRequests:`, failed);
  await page.close();
}
await browser.close();
