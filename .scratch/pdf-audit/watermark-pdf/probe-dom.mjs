// Quick DOM probe of watermark-pdf workspace: form controls, preview, result/error regions.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
console.log('FORM CONTROLS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('form [name], form [data-run], form [data-status], form [data-error], form [data-results], form [data-generic-preview], form [data-stamp-counter]')].map((el) => ({
  tag: el.tagName.toLowerCase(), name: el.getAttribute('name'), type: el.getAttribute('type'),
  attrs: [...el.attributes].filter(a => a.name.startsWith('data-') || ['min','max','value','maxlength','required','disabled'].includes(a.name)).map(a => `${a.name}=${a.value}`).join(' '),
}))), null, 1));
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 20000 });
await page.waitForTimeout(500);
await page.locator('input[name=text]').fill('DRAFT');
await page.waitForTimeout(400);
console.log('PREVIEW', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((p) => ({
  size: [p.dataset.width, p.dataset.height], pageNumber: p.dataset.pageNumber,
  svg: p.querySelector('svg') ? { text: p.querySelector('svg').textContent, transform: p.querySelector('svg text, svg g')?.getAttribute('transform'), fill: p.querySelector('svg text, svg g')?.getAttribute('fill'), opacity: p.querySelector('svg text, svg g')?.style.opacity } : null,
}))), null, 1));
console.log('META', JSON.stringify(await page.evaluate(() => ({
  counter: document.querySelector('[data-stamp-counter]')?.textContent,
  status: document.querySelector('[data-status]')?.textContent,
  runDisabled: document.querySelector('[data-run]')?.disabled,
  opacityValue: document.querySelector('input[name=opacity]')?.value,
  formStyle: document.querySelector('form[data-slug]')?.style.cssText,
})), null, 1));
await page.locator('[data-run]').click();
await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 60000 });
await page.waitForTimeout(300);
console.log('RESULT', JSON.stringify(await page.evaluate(() => ({
  resultsHidden: document.querySelector('[data-results]')?.hidden,
  resultList: document.querySelector('[data-result-list]')?.innerHTML?.slice(0, 2500),
  status: document.querySelector('[data-status]')?.textContent,
  error: document.querySelector('[data-error]')?.textContent,
})), null, 1));
console.log('LOGS', logs);
await browser.close();
