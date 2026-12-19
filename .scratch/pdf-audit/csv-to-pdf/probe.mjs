import { chromium } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function probe(path, viewport, tag) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag}] console: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`[${tag}] requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const controls = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, input, select, textarea, a[href], [role=button]')) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      out.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type'),
        text: (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 80),
        href: el.getAttribute('href'),
        disabled: !!el.disabled,
      });
    }
    return out;
  });
  console.log(`\n== ${tag} ${path}`);
  console.log(JSON.stringify(controls, null, 1));
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  console.log('overflow', JSON.stringify(overflow));
  await page.screenshot({ path: `.scratch/pdf-audit/csv-to-pdf/screens/probe-${tag}.png`, fullPage: true });
  await context.close();
}

await probe('/app/csv-to-pdf/', { width: 1440, height: 1000 }, 'app-desktop');
await probe('/app/csv-to-pdf/', { width: 390, height: 844 }, 'app-mobile');
await probe('/pdf-tools/csv-to-pdf/', { width: 1440, height: 1000 }, 'landing-desktop');
await probe('/pdf-tools/csv-to-pdf/', { width: 390, height: 844 }, 'landing-mobile');
console.log('\nERRORS:', errors.length ? errors.join('\n') : 'none');
await browser.close();
