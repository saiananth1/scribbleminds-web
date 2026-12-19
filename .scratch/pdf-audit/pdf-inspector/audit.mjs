import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const outDir = path.resolve('.scratch/pdf-audit/pdf-inspector');
const files = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'protected.pdf',
];
const invalid = ['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf'];

// ---- independent expectations via pdf-lib ----
async function expectedFor(name) {
  const buf = fs.readFileSync(path.join(corpus, name));
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  const sizes = doc.getPages().slice(0, 8).map((p, i) => {
    const { width, height } = p.getSize();
    return `P${i + 1}: ${Math.round(width)}×${Math.round(height)} pt`;
  });
  return {
    pages: String(doc.getPageCount()),
    title: doc.getTitle() || '(unset)',
    author: doc.getAuthor() || '(unset)',
    subject: doc.getSubject() || '(unset)',
    creatorProducer: `${doc.getCreator() || '—'} / ${doc.getProducer() || '—'}`,
    encrypted: doc.isEncrypted ? 'Yes' : 'No',
    sizes: sizes.join(' · '),
  };
}

const issues = [];
const coverage = [];
const consoleLog = [];

function noteConsole(tag, kind, text) {
  consoleLog.push({ tag, kind, text });
}

const browser = await chromium.launch();

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const tag = `${viewport.width}x${viewport.height}`;
  page.on('console', m => { if (m.type() === 'error') noteConsole(tag, 'console.error', m.text()); });
  page.on('pageerror', e => noteConsole(tag, 'pageerror', e.message));
  page.on('requestfailed', r => noteConsole(tag, 'requestfailed', `${r.url()} ${r.failure()?.errorText}`));
  return { ctx, page };
}

async function readResult(page) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const stage = document.querySelector('[data-wb-output]');
    const errVisible = err && !err.hasAttribute('hidden') && err.textContent.trim();
    const stageHas = stage && stage.innerText.trim();
    return Boolean(errVisible || stageHas);
  }, null, { timeout: 15000 });
  return page.evaluate(() => {
    const err = document.querySelector('[data-wb-error]');
    const stage = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    const rows = {};
    for (const tr of stage.querySelectorAll('tr')) {
      const cells = [...tr.querySelectorAll('td')];
      if (cells.length === 2) rows[cells[0].innerText.trim()] = cells[1].innerText.trim();
    }
    return {
      error: err && !err.hasAttribute('hidden') ? err.innerText.trim() : '',
      rows,
      meta: meta && !meta.hasAttribute('hidden') ? meta.innerText.trim() : '',
      hasTable: Boolean(stage.querySelector('table')),
    };
  });
}

async function inspect(page, name) {
  await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, name));
  await page.waitForSelector('button.wb-run-btn:visible', { timeout: 10000 });
  await page.locator('button.wb-run-btn').click();
  return readResult(page);
}

function check(tag, name, expected, actual) {
  if (actual.error) {
    issues.push({ tag, file: name, kind: 'unexpected-error', actual: actual.error, expected });
    return;
  }
  if (!actual.hasTable) {
    issues.push({ tag, file: name, kind: 'no-table', actual });
    return;
  }
  const map = {
    pages: actual.rows.Pages,
    title: actual.rows.Title,
    author: actual.rows.Author,
    subject: actual.rows.Subject,
    creatorProducer: actual.rows['Creator / Producer'],
    encrypted: actual.rows['Encrypted flag'],
    sizes: actual.rows['Page sizes (sample)'],
  };
  for (const key of Object.keys(expected)) {
    if (map[key] !== expected[key]) {
      issues.push({ tag, file: name, kind: 'mismatch', field: key, expected: expected[key], actual: map[key] });
    }
  }
  if (actual.meta !== `${expected.pages} page${expected.pages === '1' ? '' : 's'} analyzed`) {
    issues.push({ tag, file: name, kind: 'meta-mismatch', expected: `${expected.pages} pages analyzed`, actual: actual.meta });
  }
}

async function layoutCheck(page, tag, label) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const offenders = [];
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' && r.width <= vw) continue;
      if (r.right > vw + 1 && style.overflowX !== 'auto' && style.overflowX !== 'scroll') {
        // only report if no scrollable ancestor clips it
        let anc = el.parentElement, clipped = false;
        while (anc && anc !== document.body) {
          const s = getComputedStyle(anc);
          if (['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX)) { clipped = true; break; }
          anc = anc.parentElement;
        }
        if (!clipped) offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 80), right: Math.round(r.right), vw, text: (el.innerText || '').trim().slice(0, 60) });
      }
    }
    return { scrollWidth: doc.scrollWidth, innerWidth: vw, offenders: offenders.slice(0, 10) };
  });
  if (metrics.scrollWidth > metrics.innerWidth + 1) {
    issues.push({ tag, label: `${label}: horizontal page overflow`, scrollWidth: metrics.scrollWidth, innerWidth: metrics.innerWidth, offenders: metrics.offenders });
    await page.screenshot({ path: path.join(outDir, `overflow-${label}-${tag}.png`), fullPage: true });
  }
  return metrics;
}

// ---- desktop run over corpus ----
const desktop = await newPage({ width: 1440, height: 1000 });
const tagD = 'desktop-1440';
for (const name of files) {
  const expected = await expectedFor(name);
  const actual = await inspect(desktop.page, name);
  check(tagD, name, expected, actual);
  coverage.push(`desktop:${name}`);
  await layoutCheck(desktop.page, tagD, `result-${name}`);
}
// invalid inputs
for (const name of invalid) {
  const actual = await inspect(desktop.page, name);
  if (!actual.error) issues.push({ tag: tagD, file: name, kind: 'invalid-accepted', actual });
  else if (actual.hasTable) issues.push({ tag: tagD, file: name, kind: 'invalid-with-table', actual });
  coverage.push(`desktop:invalid:${name}`);
}
// controls: clear
await desktop.page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await desktop.page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'simple-3p.pdf'));
await desktop.page.waitForSelector('button.wb-run-btn:visible');
const clearBtn = desktop.page.locator('button[data-wb-clear]:visible');
if (await clearBtn.count()) {
  await clearBtn.first().click();
  await desktop.page.waitForTimeout(300);
  const inputVal = await desktop.page.locator('#wb-pdf-inspector-file').evaluate(el => el.value);
  const status = await desktop.page.locator('[data-wb-file-label]').innerText();
  if (inputVal) issues.push({ tag: tagD, kind: 'clear-left-file', inputVal });
  coverage.push('desktop:clear');
  console.log('after clear, file label:', status);
}
await desktop.ctx.close();

// ---- mobile run ----
const mobile = await newPage({ width: 390, height: 844 });
const tagM = 'mobile-390';
for (const name of ['simple-3p.pdf', 'mixed-sizes.pdf', 'sixty-pages.pdf', 'protected.pdf']) {
  const expected = await expectedFor(name);
  const actual = await inspect(mobile.page, name);
  check(tagM, name, expected, actual);
  coverage.push(`mobile:${name}`);
  await layoutCheck(mobile.page, tagM, `result-${name}`);
}
await mobile.page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await layoutCheck(mobile.page, tagM, 'empty');
await mobile.page.screenshot({ path: path.join(outDir, 'empty-mobile.png'), fullPage: true });
// invalid on mobile
const mobInvalid = await inspect(mobile.page, 'corrupt.pdf');
if (!mobInvalid.error) issues.push({ tag: tagM, file: 'corrupt.pdf', kind: 'invalid-accepted', actual: mobInvalid });
coverage.push('mobile:invalid:corrupt');
await mobile.ctx.close();

// ---- landing pages ----
for (const [tag, vp] of [['desktop-1440', { width: 1440, height: 1000 }], ['mobile-390', { width: 390, height: 844 }]]) {
  const { ctx, page } = await newPage(vp);
  await page.goto(`${base}/pdf-tools/pdf-inspector/`, { waitUntil: 'networkidle' });
  await layoutCheck(page, tag, 'landing');
  await page.screenshot({ path: path.join(outDir, `landing-${tag}.png`), fullPage: true });
  coverage.push(`${tag}:landing`);
  await ctx.close();
}

await browser.close();

const report = { issues, console: consoleLog, coverage };
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log('=== ISSUES ===');
console.log(JSON.stringify(issues, null, 1));
console.log('=== CONSOLE ===');
console.log(JSON.stringify(consoleLog, null, 1));
console.log('=== COVERAGE ===');
console.log(coverage.join(', '));
