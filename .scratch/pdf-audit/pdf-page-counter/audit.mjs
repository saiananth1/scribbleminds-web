import { chromium, webkit } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const FIXTURES = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter';

const expected = {
  'simple-3p.pdf': 3,
  'mixed-sizes.pdf': 5,
  'rotated.pdf': 4,
  'images.pdf': 2,
  'tables.pdf': 2,
  'acroform.pdf': 1,
  'attachment.pdf': 1,
  'scanned.pdf': 1,
  'one-page.pdf': 1,
  'twelve-pages.pdf': 12,
  'sixty-pages.pdf': 60,
  'blank-mixed.pdf': 4,
  'corrupt.pdf': 'invalid',
  'zero-byte.pdf': 'invalid',
  'not-a-pdf.pdf': 'invalid',
  'protected.pdf': 'encrypted',
};

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browserName = args.browser ?? 'chromium';
const viewportName = args.viewport ?? 'desktop';
const routeName = args.route ?? 'app';
const viewport = viewportName === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
const route = routeName === 'landing' ? '/pdf-tools/pdf-page-counter/' : '/app/pdf-page-counter/';

const browser = await (browserName === 'webkit' ? webkit : chromium).launch();
const context = await browser.newContext({
  viewport,
  isMobile: viewportName === 'mobile',
  hasTouch: viewportName === 'mobile',
});
const page = await context.newPage();

const combo = `${browserName}-${viewportName}-${routeName}`;
const results = [];
const comboLogs = [];
page.on('console', (m) => {
  if (m.type() === 'debug' || m.type() === 'log' || m.type() === 'info') return;
  comboLogs.push({ kind: `console.${m.type()}`, text: m.text().slice(0, 400) });
});
page.on('pageerror', (e) => comboLogs.push({ kind: 'pageerror', text: String(e.message).slice(0, 400) }));
page.on('requestfailed', (r) => comboLogs.push({ kind: 'requestfailed', text: `${r.url()} :: ${r.failure()?.errorText}` }));

async function layoutCheck(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        // skip descendants of deliberate horizontal scrollers
        let p = el.parentElement;
        let inScroller = false;
        while (p) {
          const s = getComputedStyle(p);
          if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) { inScroller = true; break; }
          p = p.parentElement;
        }
        if (inScroller) continue;
        offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 120), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) });
      }
    }
    return { scrollWidth: doc.scrollWidth, innerWidth: vw, offenders: offenders.slice(0, 8) };
  });
}

async function snapshot(page, name) {
  const file = path.join(OUT, `${combo}-${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

function cleanText(t) { return (t ?? '').replace(/\s+/g, ' ').trim(); }

async function readState(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const meta = q('[data-wb-meta]');
    const err = q('[data-wb-error]');
    const table = q('.wb-table');
    const rows = table ? [...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())) : [];
    return {
      stage: q('.wb-shell')?.getAttribute('data-wb-stage'),
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      error: err && !err.hidden ? err.textContent.trim() : '',
      errorHidden: err ? err.hidden : null,
      status: q('[data-wb-status]')?.textContent.trim() ?? '',
      rows,
      tableCount: document.querySelectorAll('.wb-table').length,
      outputChildren: q('[data-wb-output]')?.children.length ?? 0,
      actions: [...document.querySelectorAll('[data-wb-actions] *')].map((el) => el.textContent.trim()).filter(Boolean),
    };
  });
}

async function waitOutcome(page) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    return (err && !err.hidden && err.textContent.trim()) || (meta && !meta.hidden && meta.textContent.trim());
  }, null, { timeout: 30000 });
}

// --- empty stage overflow check ---
await page.goto(BASE + route, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
const emptyLayout = await layoutCheck(page);

for (const [fixture, exp] of Object.entries(expected)) {
  const logsStart = comboLogs.length;
  const record = { fixture, expected: exp };
  try {
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    record.fileLabelBefore = cleanText(await page.locator('[data-wb-file-label]').first().innerText().catch(() => ''));
    await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, fixture));
    await waitOutcome(page);
    await page.waitForTimeout(700); // let preview/late errors settle
    const state = await readState(page);
    record.state = state;
    record.layout = await layoutCheck(page);
    record.newLogs = comboLogs.slice(logsStart);
    if (state.error) record.outcome = 'error';
    else if (state.meta || state.rows.length) record.outcome = 'count';
    else record.outcome = 'nothing';
    record.count = state.rows.find((r) => r[0] === 'Pages')?.[1] ?? null;
    if (exp === 'invalid') {
      record.verdict = state.error && !state.meta && !state.tableCount ? 'PASS' : 'FAIL';
    } else if (exp === 'encrypted') {
      record.verdict = 'OBSERVE';
    } else {
      record.verdict = record.count === String(exp) ? 'PASS' : 'FAIL';
    }
    if (record.verdict !== 'PASS' || record.newLogs.length || record.layout.scrollWidth > record.layout.innerWidth) {
      record.screenshot = await snapshot(page, fixture.replace(/\.pdf$/, ''));
    }
  } catch (e) {
    record.error = String(e.message).slice(0, 500);
    record.verdict = 'FAIL';
    record.newLogs = comboLogs.slice(logsStart);
    try { record.state = await readState(page); } catch {}
    try { record.screenshot = await snapshot(page, fixture.replace(/\.pdf$/, '') + '-timeout'); } catch {}
  }
  results.push(record);
  console.log(`${fixture.padEnd(18)} exp=${String(exp).padEnd(9)} outcome=${record.outcome ?? record.error} count=${record.count} verdict=${record.verdict} logs=${record.newLogs?.length ?? 0} overflow=${record.layout ? record.layout.scrollWidth > record.layout.innerWidth : '?'}`);
  for (const l of record.newLogs ?? []) console.log('    ', l.kind, l.text.slice(0, 200));
  if (record.state?.error) console.log('     error:', record.state.error.slice(0, 200));
}

fs.writeFileSync(path.join(OUT, `audit-${combo}.json`), JSON.stringify({ combo, route, viewport, emptyLayout, results }, null, 2));
console.log(`\nempty layout ${JSON.stringify(emptyLayout)}`);
console.log(`saved audit-${combo}.json`);
await browser.close();
