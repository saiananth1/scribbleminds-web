import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const logs = [];

async function auditViewport(width, height, tag) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[${tag}] [console.error] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[${tag}] [pageerror] ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`[${tag}] [requestfailed] ${r.url()} ${r.failure()?.errorText}`));

  const report = async (label) => {
    const data = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const docOverflow = document.documentElement.scrollWidth - vw;
      const offenders = [];
      for (const el of document.querySelectorAll('body *')) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 1 || r.left < -1) {
          // ignore descendants of a scroll container that clips them
          let p = el.parentElement;
          let clipped = false;
          while (p && p !== document.body) {
            const ps = getComputedStyle(p);
            if ((ps.overflowX === 'auto' || ps.overflowX === 'scroll' || ps.overflowX === 'hidden') && p.getBoundingClientRect().right <= vw + 1) { clipped = true; break; }
            p = p.parentElement;
          }
          if (!clipped) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(r.right)} left=${Math.round(r.left)} w=${Math.round(r.width)}`);
        }
      }
      return { vw, docOverflow, offenders: offenders.slice(0, 12) };
    });
    console.log(`[${tag}] ${label}: vw=${data.vw} docOverflow=${data.docOverflow} offenders=${data.offenders.length}`);
    for (const o of data.offenders) console.log('   ', o);
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-n-up/layout-${tag}-${label}.png`, fullPage: false });
  };

  await page.goto(`${BASE}/pdf-tools/pdf-n-up/`, { waitUntil: 'networkidle' });
  await report('landing');
  await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
  const form = page.locator('form[data-wb-slug="pdf-n-up"]');
  await report('app-empty');
  await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
  await page.waitForTimeout(1500);
  await report('app-workspace');
  await form.locator('select#wb-pdf-n-up-perPage').selectOption('4');
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(3000);
  await report('app-result');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  await report('app-result-bottom');
  await context.close();
}

await auditViewport(1440, 1000, 'desktop');
await auditViewport(390, 844, 'mobile');
console.log('\nLOGS:\n' + (logs.length ? logs.join('\n') : '(none)'));
await browser.close();
