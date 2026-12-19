import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();

async function dump(path, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const info = await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const describe = (el) => ({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type') || '',
      text: (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      attrs: [...el.attributes].filter(a => ['data-wb-run','data-wb-clear','data-wb-file','data-app-reset','download','role','aria-label','name','id','accept','multiple'].includes(a.name)).map(a => `${a.name}=${a.value}`).join(' '),
      box: el.getBoundingClientRect().toJSON(),
    });
    return {
      url: location.href,
      title: document.title,
      stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
      form: document.querySelector('form[data-workbench-tool]') ? [...document.querySelectorAll('form[data-workbench-tool] :is(button, a, input, select, textarea)')].filter(visible).map(describe) : [],
      overflow: { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth },
      bodyClasses: document.body.className,
    };
  });
  console.log(JSON.stringify({ path, viewport, errors, info }, null, 2));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-reverse/shots/explore-${path.replace(/\W+/g, '_')}-${viewport.width}.png`, fullPage: true });
  await ctx.close();
}

await dump('/app/pdf-reverse/', { width: 1440, height: 1000 });
await dump('/app/pdf-reverse/', { width: 390, height: 844 });
await dump('/pdf-tools/pdf-reverse/', { width: 1440, height: 1000 });
await dump('/pdf-tools/pdf-reverse/', { width: 390, height: 844 });
await browser.close();
