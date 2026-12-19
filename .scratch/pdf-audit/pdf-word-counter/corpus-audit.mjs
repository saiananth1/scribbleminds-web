import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-word-counter';
const PDFS = ['simple-3p', 'mixed-sizes', 'rotated', 'images', 'tables', 'acroform', 'attachment', 'scanned', 'one-page', 'twelve-pages', 'sixty-pages', 'blank-mixed', 'corrupt', 'zero-byte', 'not-a-pdf', 'protected'];

async function expectedPages(file) {
  try {
    const task = getDocument({ data: new Uint8Array(fs.readFileSync(`${CORPUS}/${file}.pdf`)), stopAtErrors: false, verbosity: 0 });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items.map(it => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
      pages.push(text);
    }
    await task.destroy();
    return { ok: true, pages };
  } catch (e) {
    return { ok: false, error: String(e?.name || e?.message || e).slice(0, 200) };
  }
}

const browser = await chromium.launch();
const results = [];
for (const name of PDFS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => logs.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on('requestfailed', r => logs.push(`requestfailed: ${r.url().slice(-80)} ${r.failure()?.errorText}`));
  const entry = { name, logs, ...{} };
  try {
    await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.setInputFiles('input[data-wb-file]', `${CORPUS}/${name}.pdf`);
    try {
      await page.waitForSelector('table.wb-table, [data-wb-error]:not([hidden])', { timeout: 45000 });
    } catch { entry.timeout = true; }
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => {
      const err = document.querySelector('[data-wb-error]');
      const meta = document.querySelector('[data-wb-meta]');
      const status = document.querySelector('[data-wb-status]');
      const table = document.querySelector('table.wb-table');
      const rows = table ? [...table.rows].map(r => [...r.cells].map(c => c.textContent)) : null;
      const form = document.querySelector('form[data-workbench-tool]');
      const previewMeta = document.querySelector('[data-generic-meta]');
      return {
        stage: form?.dataset.wbStage,
        error: err && !err.hidden ? err.textContent : null,
        meta: meta ? { text: meta.textContent, hidden: meta.hidden } : null,
        status: status?.textContent ?? null,
        previewMeta: previewMeta?.textContent ?? null,
        rows,
        scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      };
    });
    Object.assign(entry, state);
    const exp = await expectedPages(name);
    entry.expected = exp.ok ? { pages: exp.pages.map(t => ({ words: t ? t.split(/\s+/).length : 0, chars: t.length })) } : { error: exp.error };
    if (state.rows && state.rows.length > 1) {
      const pageRows = state.rows.slice(1, -1);
      const total = state.rows[state.rows.length - 1];
      const sumWords = pageRows.reduce((s, r) => s + Number(r[1]), 0);
      const sumChars = pageRows.reduce((s, r) => s + Number(r[2]), 0);
      entry.invariants = {
        totalIsTotal: total[0] === 'Total',
        rowsMatchPages: exp.ok ? pageRows.length === exp.pages.length : 'n/a',
        totalWordsEqualsSum: Number(total[1]) === sumWords,
        totalCharsEqualsSum: Number(total[2]) === sumChars,
        perPageMatchesPdfjs: exp.ok ? pageRows.every((r, i) => Number(r[1]) === (exp.pages[i] ? exp.pages[i].split(/\s+/).length : 0) && Number(r[2]) === exp.pages[i].length) : 'n/a',
        metaMatches: state.meta ? state.meta.text === `${pageRows.length} pages · ${sumWords} words` || state.meta.text === `${pageRows.length} page · ${sumWords} word` : false,
      };
      entry.pageRows = pageRows;
    }
  } catch (e) {
    entry.harnessError = String(e).slice(0, 500);
  }
  await page.screenshot({ path: `${OUT}/corpus-${name}.png`, fullPage: true }).catch(() => {});
  await ctx.close();
  results.push(entry);
  console.log(name, JSON.stringify({ error: entry.error, meta: entry.meta?.text, rows: entry.rows?.length, invariants: entry.invariants, expected: entry.expected?.error, logs: entry.logs, timeout: entry.timeout, harnessError: entry.harnessError }));
}
fs.writeFileSync(`${OUT}/corpus-results.json`, JSON.stringify(results, null, 2));
await browser.close();
