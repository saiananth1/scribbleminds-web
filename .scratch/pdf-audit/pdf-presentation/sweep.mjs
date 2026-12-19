import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-presentation';
mkdirSync(OUT, { recursive: true });

const fixtures = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf',
  'protected.pdf',
];

const browser = await chromium.launch();
const results = [];
for (const fixture of fixtures) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e).slice(0, 300)));
  page.on('requestfailed', r => failed.push(`${r.url().slice(0, 160)} :: ${r.failure()?.errorText}`));
  await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);

  const t0 = Date.now();
  await page.setInputFiles('input[data-file]', join(CORPUS, fixture));

  // Settle: status leaves "Opening..." (or workspace appears)
  let settled = 'timeout';
  try {
    await page.waitForFunction(() => {
      const drop = document.querySelector('[data-drop-status]')?.textContent?.trim() ?? '';
      const status = document.querySelector('[data-status]')?.textContent?.trim() ?? '';
      const t = drop || status;
      return t.length > 0 && !t.startsWith('Opening');
    }, null, { timeout: 30000 });
    settled = 'ok';
  } catch { settled = 'timeout'; }

  // Give slides a moment to render
  try {
    await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length > 0, null, { timeout: 15000 });
  } catch { /* none rendered */ }
  await page.waitForTimeout(1200);
  const openMs = Date.now() - t0;

  const state = await page.evaluate(() => {
    const workspace = document.querySelector('[data-pres-workspace]');
    const stage = document.querySelector('[data-stage]');
    const figures = [...document.querySelectorAll('.pres-slide-figure')];
    return {
      workspaceHidden: workspace?.hidden ?? true,
      counter: document.querySelector('[data-counter]')?.textContent ?? '',
      status: document.querySelector('[data-status]')?.textContent ?? '',
      dropStatus: document.querySelector('[data-drop-status]')?.textContent ?? '',
      filename: document.querySelector('[data-pres-filename]')?.textContent ?? '',
      figures: figures.length,
      rendered: figures.filter(f => f.querySelector('canvas')).length,
      failedSlides: figures.filter(f => f.dataset.failed !== undefined).map(f => ({ n: f.dataset.slideNumber, text: f.textContent?.slice(0, 160) })),
      stageScrollH: stage?.scrollHeight ?? 0,
      stageClientH: stage?.clientHeight ?? 0,
      docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bodyOverflowX: document.body.scrollWidth - window.innerWidth,
    };
  });

  await page.screenshot({ path: join(OUT, `sweep-${fixture.replace(/\.pdf$/, '')}.png`), fullPage: false });
  results.push({ fixture, settled, openMs, errors: [...new Set(errors)], failed: [...new Set(failed)], ...state });
  await context.close();
}
await browser.close();
writeFileSync(join(OUT, 'sweep-results.json'), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(`${r.fixture.padEnd(18)} settled=${r.settled} hidden=${r.workspaceHidden} figs=${r.figures} rendered=${r.rendered} counter="${r.counter}" errs=${r.errors.length} failed=${r.failed.length} ovX=${r.docOverflowX} ms=${r.openMs}`);
  if (r.failedSlides.length) console.log('   failedSlides:', JSON.stringify(r.failedSlides).slice(0, 300));
  if (r.status) console.log('   status:', r.status.slice(0, 200));
}
