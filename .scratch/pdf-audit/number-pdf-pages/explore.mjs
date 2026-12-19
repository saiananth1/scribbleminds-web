// Probe the number-pdf-pages UI on both routes after loading simple-3p.pdf.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

for (const route of ['/pdf-tools/number-pdf-pages/', '/app/number-pdf-pages/']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(BASE + route, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const brief = (el) => ({
      tag: el.tagName.toLowerCase(), type: el.type ?? null, name: el.name ?? null, value: el.value ?? null,
      text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), visible: visible(el),
      attrs: Object.fromEntries([...el.attributes].filter(a => /^(data-|aria-|disabled|hidden|checked|min|max|required)/.test(a.name)).map(a => [a.name, a.value.slice(0, 60)])),
    });
    return {
      inputs: [...document.querySelectorAll('form input, form select, form button')].map(brief),
      previewPapers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
      previewPages: document.querySelector('[data-generic-preview] .preview-pages')?.dataset.pageCount,
      previewSvg: [...document.querySelectorAll('[data-generic-preview] .preview-paper svg')].map(s => ({
        position: s.dataset.position, margin: s.dataset.margin, text: s.textContent,
        transform: s.querySelector('text, g')?.getAttribute('transform'),
      })),
      status: document.querySelector('[data-status]')?.textContent,
      error: document.querySelector('[data-error]')?.textContent,
      resultHidden: document.querySelector('[data-results]')?.hidden,
      fileLabel: document.querySelector('[data-wb-file-label]')?.textContent?.trim() ?? document.querySelector('[data-files]')?.textContent?.trim(),
    };
  });
  console.log(`\n===== ${route} =====`);
  console.log(JSON.stringify(state, null, 1));
  console.log('LOGS', logs);
  await page.close();
}
await browser.close();
