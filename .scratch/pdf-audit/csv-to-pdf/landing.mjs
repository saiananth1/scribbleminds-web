import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });

async function run(viewport, tag) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  const log = (m) => console.log(`[${tag}] ${m}`);
  await page.goto(`${base}/pdf-tools/csv-to-pdf/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  const layout = async (label) => {
    const data = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      const controls = [...document.querySelectorAll('main button, main a[href], main input, main select')].filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
      });
      const rects = controls.map((el) => { const r = el.getBoundingClientRect(); return { label: (el.innerText || el.getAttribute('aria-label') || el.value || el.tagName).trim().slice(0, 40), left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
      const overlaps = [];
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 4 && h > 4) overlaps.push(`${a.label} <> ${b.label}`);
      }
      return { vw, overflow, controls: rects.length, overlaps };
    });
    log(`layout ${label}: ${JSON.stringify(data)}`);
    await page.screenshot({ path: `${scratch}/screens/landing-${tag}-${label}.png` });
  };
  await layout('initial');

  // FAQ accordions
  const faqButtons = page.locator('main button[aria-expanded]');
  const n = await faqButtons.count();
  for (let i = 0; i < n; i++) {
    const b = faqButtons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const name = (await b.innerText()).trim().slice(0, 50);
    const before = await b.getAttribute('aria-expanded');
    await b.click();
    await page.waitForTimeout(150);
    const after = await b.getAttribute('aria-expanded');
    log(`faq "${name}" ${before} -> ${after}`);
  }
  await layout('faq-open');

  // choose csv on landing
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
  await (await picker).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: await readFile(`${corpus}/ragged.csv`) });
  await page.waitForTimeout(1000);
  log('url after choose: ' + page.url());
  log('main has convert button: ' + (await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).isVisible().catch(() => false)));
  await layout('file-chosen');
  const convert = page.getByRole('button', { name: 'Convert CSV to PDF', exact: true });
  if (await convert.isVisible().catch(() => false)) {
    await convert.click();
    const link = page.locator('a[download$=".pdf"]').first();
    await link.waitFor({ state: 'visible', timeout: 60000 });
    await layout('converted');
    const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
    log('download: ' + dl.suggestedFilename());
    await dl.saveAs(`${scratch}/downloads/landing-${tag}-${dl.suggestedFilename()}`);
  }
  log('ERRORS: ' + (errors.length ? errors.join(' | ') : 'none'));
  await context.close();
}

await run({ width: 1440, height: 1000 }, 'desktop');
await run({ width: 390, height: 844 }, 'mobile');
await browser.close();
