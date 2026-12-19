import { chromium } from 'playwright';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });

async function dump(label) {
  const info = await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const describe = (el) => ({
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 70),
      attrs: [...el.attributes].filter(a => ['data-wb-run','data-wb-clear','data-wb-file','data-app-reset','download','role','aria-label','name','id','accept','multiple','hidden'].includes(a.name)).map(a => `${a.name}=${a.value}`).join(' '),
    });
    const form = document.querySelector('form[data-workbench-tool]');
    return {
      stage: form?.dataset.wbStage,
      bodyClass: document.body.className,
      controls: form ? [...form.querySelectorAll('button, a, input, select, textarea, [role=menuitem]')].filter(visible).map(describe) : [],
      error: form?.querySelector('[data-wb-error]')?.textContent?.trim(),
      meta: form?.querySelector('[data-wb-meta]')?.textContent?.trim(),
      status: form?.querySelector('[data-wb-status]')?.textContent?.trim(),
    };
  });
  console.log(`--- ${label} ---`);
  console.log(JSON.stringify(info, null, 2));
}

await dump('initial app');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2000);
await dump('after choose simple-3p');
await page.locator('[data-wb-run]').click();
await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 60000 });
await page.waitForTimeout(1500);
await dump('after run');
console.log('errors', errs);
await page.screenshot({ path: '.scratch/pdf-audit/pdf-reverse/shots/explore-app-result.png', fullPage: true });
await browser.close();
