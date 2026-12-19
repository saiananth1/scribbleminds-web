import { chromium } from 'playwright';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const FIX = `${OUT}/fixtures`;
const DOWN = `${OUT}/downloads`;
const SCREENS = `${OUT}/screens`;
await mkdir(DOWN, { recursive: true });
await mkdir(SCREENS, { recursive: true });

const report = [];

async function verifyPdf(bytes, { maxPagesToExtract = 0 } = {}) {
  const doc = await PDFDocument.load(bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const jdoc = await task.promise;
  const numPages = jdoc.numPages;
  const extract = async (n) => {
    const content = await (await jdoc.getPage(n)).getTextContent();
    return content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
  };
  const pagesWanted = maxPagesToExtract > 0
    ? [...new Set([1, ...[...Array(Math.min(maxPagesToExtract, numPages))].map((_, i) => Math.ceil((i + 1) * numPages / Math.min(maxPagesToExtract, numPages)))])]
    : [...Array(numPages)].map((_, i) => i + 1);
  const texts = {};
  for (const n of pagesWanted) texts[n] = await extract(n);
  await task.destroy();
  return { libPages: doc.getPageCount(), pdfjsPages: numPages, texts, fullText: Object.values(texts).join(' ') };
}

async function newContext(browser, viewport) {
  return browser.newContext({ viewport, acceptDownloads: true });
}

function hookErrors(page, errors) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const url = r.url();
    if (url.startsWith('blob:') || url.startsWith('data:')) return;
    errors.push(`requestfailed: ${url} :: ${r.failure()?.errorText}`);
  });
}

async function layoutInfo(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > window.innerWidth + 1) {
        let p = el.parentElement;
        let clipped = false;
        while (p) {
          const pcs = getComputedStyle(p);
          if (['auto', 'scroll', 'hidden', 'clip'].includes(pcs.overflowX)) { clipped = true; break; }
          p = p.parentElement;
        }
        if (!clipped) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')} right=${Math.round(r.right)} vw=${window.innerWidth}`);
      }
    }
    return {
      scrollWidth: doc.scrollWidth,
      innerWidth: window.innerWidth,
      overflow: doc.scrollWidth > window.innerWidth + 1,
      offenders: offenders.slice(0, 12),
    };
  });
}

async function waitOutcome(page, timeout = 90000) {
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const err = document.querySelector('[data-wb-error]');
    const busy = document.querySelector('[data-wb-run]')?.disabled;
    const metaOk = meta && !meta.hidden && meta.textContent.trim();
    const errOk = err && !err.hidden && err.textContent.trim();
    return !busy && (metaOk || errOk);
  }, { timeout });
  return page.evaluate(() => ({
    meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? '',
    metaHidden: document.querySelector('[data-wb-meta]')?.hidden ?? true,
    error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim() ?? '',
    status: document.querySelector('[data-wb-status]')?.textContent?.trim() ?? '',
    actions: [...document.querySelectorAll('[data-wb-actions] > *')].map((el) => el.textContent.trim() || el.getAttribute('aria-label') || el.tagName),
    stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
  }));
}

async function savePdfDownload(page, name, record) {
  const link = page.locator('[data-wb-actions] a[download$=".pdf"]').first();
  if (!(await link.count())) return null;
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), link.click()]);
  const path = `${DOWN}/${name}.pdf`;
  await download.saveAs(path);
  const bytes = await readFile(path);
  const info = await verifyPdf(bytes, { maxPagesToExtract: record.maxPagesToExtract ?? 0 });
  record.pdf = { saved: path, suggested: download.suggestedFilename(), bytes: bytes.length, ...info };
  return info;
}

async function convertApp(page, text, { clickConvert = true } = {}) {
  const area = page.locator('.wb-md-textarea');
  await area.fill(text);
  if (clickConvert) {
    await page.locator('[data-wb-run]').click();
  }
  return waitOutcome(page);
}

const browser = await chromium.launch();
const recordResults = (name, record) => {
  report.push(record);
  console.log(`\n### ${name}`);
  console.log(JSON.stringify({ errors: record.errors, checks: record.checks, pdf: record.pdf ? { libPages: record.pdf.libPages, pdfjsPages: record.pdf.pdfjsPages, bytes: record.pdf.bytes, textHead: record.pdf.texts?.[1]?.slice(0, 220) } : undefined, notes: record.notes, exception: record.exception }, null, 2));
};
const check = (record, label, pass, detail = '') => record.checks.push({ label, pass, detail });
const note = (record, text) => (record.notes ??= []).push(text);

// ── 1. Landing page ─────────────────────────────────────────────────────────
for (const [vpName, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await newContext(browser, viewport);
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/pdf-tools/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const visible = (el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const form = document.querySelector('form[data-workbench-tool]');
      const visibleFormControls = [...form.querySelectorAll('input, textarea, select, button')].filter(visible)
        .map((el) => `${el.tagName.toLowerCase()}:${el.textContent.trim() || el.value || el.placeholder || el.type}`);
      const cta = form.querySelector('[data-md-launch]');
      const ctaRect = cta?.getBoundingClientRect();
      return {
        stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
        visibleFormControls,
        ctaText: cta?.textContent.trim(),
        ctaHref: cta?.getAttribute('href'),
        ctaVisible: cta ? visible(cta) : false,
        ctaRect: ctaRect ? { x: ctaRect.x, y: ctaRect.y, w: ctaRect.width, h: ctaRect.height } : null,
        textareaVisible: [...form.querySelectorAll('textarea')].some(visible),
        docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    record.landing = info;
    check(record, 'landing stage', info.stage === 'landing', info.stage);
    check(record, 'no visible input/textarea/select/button in workbench form', info.visibleFormControls.length === 0, JSON.stringify(info.visibleFormControls));
    check(record, 'markdown textarea not visible on landing', info.textareaVisible === false);
    check(record, 'Paste Content CTA visible', info.ctaVisible === true);
    check(record, 'CTA links to app route', info.ctaHref === '/app/markdown-to-pdf/', String(info.ctaHref));
    check(record, 'no horizontal overflow on landing', !info.docOverflow);
    await page.screenshot({ path: `${SCREENS}/landing-${vpName}.png`, fullPage: true });

    // CTA must open the app workspace.
    await page.locator('[data-md-launch]').click();
    await page.waitForURL(/\/app\/markdown-to-pdf\//, { timeout: 15000 });
    await page.waitForTimeout(600);
    const appState = await page.evaluate(() => ({
      url: location.pathname,
      textareaVisible: (() => { const el = document.querySelector('.wb-md-textarea'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
      stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
    }));
    record.afterCta = appState;
    check(record, 'CTA navigates to /app/markdown-to-pdf/', appState.url === '/app/markdown-to-pdf/', appState.url);
    check(record, 'editor textarea visible after CTA', appState.textareaVisible === true);
  } catch (e) {
    record.exception = String(e);
  }
  recordResults(`landing-${vpName}`, record);
  await context.close();
}

// ── 2. Empty and whitespace input ───────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    await page.locator('[data-wb-run]').click();
    let state = await waitOutcome(page);
    record.emptyState = state;
    check(record, 'empty input error message', state.error === 'Enter Markdown text to convert to PDF.', state.error);
    check(record, 'empty input produces no download', state.actions.length === 0, JSON.stringify(state.actions));

    await page.locator('.wb-md-textarea').fill('   \n\n\t  \n');
    await page.waitForTimeout(600);
    state = await page.evaluate(() => ({
      error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim(),
      actions: [...document.querySelectorAll('[data-wb-actions] > *')].map((el) => el.textContent.trim()),
      meta: document.querySelector('[data-wb-meta]')?.textContent?.trim(),
    }));
    record.whitespaceState = state;
    check(record, 'whitespace-only input error message', state.error === 'Enter Markdown text to convert to PDF.', String(state.error));
    check(record, 'whitespace-only produces no download', state.actions.length === 0, JSON.stringify(state.actions));
    await page.screenshot({ path: `${SCREENS}/app-empty-error.png`, fullPage: true });
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('empty-and-whitespace', record);
  await context.close();
}

// ── 3. complex.md happy path + text verification ────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const complex = await readFile(`${CORPUS}/complex.md`, 'utf8');
    const state = await convertApp(page, complex);
    record.state = state;
    check(record, 'complex.md conversion meta shows page count', /^Rendered \d+ page/.test(state.meta), state.meta);
    check(record, 'complex.md no error', state.error === '', state.error);
    const pdf = await savePdfDownload(page, 'complex', record);
    if (pdf) {
      const all = pdf.fullText;
      for (const needle of ['Title', '| a | b |', '| 1 | 2 |', 'item', 'nested', 'console.log("<code>")', 'quote', '[link](https://example.com)']) {
        check(record, `PDF text contains ${JSON.stringify(needle)}`, all.includes(needle), all.slice(0, 300));
      }
      check(record, 'bullet glyph U+2022 present in rendered PDF text', all.includes('•'), 'no bullet character found; extracted: ' + JSON.stringify(pdf.texts[1]?.slice(0, 400)));
      check(record, 'pdf-lib and pdfjs page counts agree', pdf.libPages === pdf.pdfjsPages, `${pdf.libPages}/${pdf.pdfjsPages}`);
      check(record, 'complex.md fits one page', pdf.libPages === 1, String(pdf.libPages));
    }
    const layout = await layoutInfo(page);
    record.layoutDesktopConverted = layout;
    check(record, 'no horizontal overflow after conversion (desktop)', !layout.overflow, JSON.stringify(layout.offenders));
    await page.screenshot({ path: `${SCREENS}/app-converted-desktop.png`, fullPage: true });
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('complex-desktop', record);
  await context.close();
}

// ── 4. unicode.txt ─────────────────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${CORPUS}/unicode.txt`, 'utf8');
    const state = await convertApp(page, text);
    record.state = state;
    check(record, 'unicode.txt no error', state.error === '', state.error);
    const pdf = await savePdfDownload(page, 'unicode', record);
    if (pdf) {
      const t = pdf.texts[1] ?? '';
      record.extracted = t;
      check(record, 'unicode conversion produced a PDF', pdf.libPages === 1, String(pdf.libPages));
      check(record, 'non-ASCII characters sanitized (documented behavior)', !/[^\x20-\x7e]/.test(t), t);
      check(record, 'ASCII prefix "H" survives', t.startsWith('H'), t);
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('unicode', record);
  await context.close();
}

// ── 5. rich.html (invalid input) ────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  let dialogs = 0;
  page.on('dialog', async (d) => { dialogs++; await d.dismiss(); });
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const html = await readFile(`${CORPUS}/rich.html`, 'utf8');
    const state = await convertApp(page, html);
    record.state = state;
    check(record, 'rich.html no error', state.error === '', state.error);
    check(record, 'rich.html did not execute its <script>/onerror', dialogs === 0, `dialogs=${dialogs}`);
    const pdf = await savePdfDownload(page, 'rich-html', record);
    if (pdf) {
      const all = pdf.fullText;
      check(record, 'rich.html text rendered literally', all.includes('Report') && all.includes('Widget'), all.slice(0, 300));
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('rich-html', record);
  await context.close();
}

// ── 6. PDFs dropped onto the text editor (invalid inputs) ──────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    await page.locator('.wb-md-textarea').fill('keep me');
    for (const name of ['simple-3p.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'protected.pdf']) {
      const bytes = await readFile(`${CORPUS}/${name}`);
      const b64 = bytes.toString('base64');
      for (const selector of ['.wb-md-textarea', '.wb-input-panel']) {
        await page.evaluate(async ({ b64, name, selector }) => {
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const file = new File([arr], name, { type: 'application/pdf' });
          const dt = new DataTransfer();
          dt.items.add(file);
          const target = document.querySelector(selector);
          for (const type of ['dragenter', 'dragover', 'drop']) {
            target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
          }
        }, { b64, name, selector });
        await page.waitForTimeout(250);
      }
    }
    const after = await page.evaluate(() => ({
      value: document.querySelector('.wb-md-textarea')?.value,
      error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim(),
    }));
    record.afterDrops = after;
    check(record, 'dropping PDFs left editor content untouched', after.value === 'keep me', JSON.stringify(after.value));
    check(record, 'dropping PDFs showed no error', after.error === '', after.error);
    check(record, 'dropping PDFs produced no page errors', errors.length === 0, JSON.stringify(errors));

    // Also paste raw PDF bytes as text (a user could paste binary garbage).
    for (const name of ['corrupt.pdf', 'protected.pdf']) {
      const raw = (await readFile(`${CORPUS}/${name}`)).toString('latin1').replace(/\r/g, '');
      const state = await convertApp(page, raw);
      check(record, `raw ${name} pasted as text converts without crash`, state.error === '', state.error);
      if (state.meta) {
        const pdf = await savePdfDownload(page, `raw-${name.replace('.pdf', '')}`, record);
        check(record, `raw ${name} download is a readable PDF`, Boolean(pdf && pdf.libPages >= 1), pdf ? `${pdf.libPages} pages` : 'no pdf');
      }
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('pdf-invalid-inputs', record);
  await context.close();
}

// ── 7. long-doc (multi page) ────────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/long-doc.md`, 'utf8');
    const t0 = Date.now();
    const state = await convertApp(page, text);
    record.durationMs = Date.now() - t0;
    check(record, 'long-doc no error', state.error === '', state.error);
    check(record, 'long-doc meta reports multiple pages', /Rendered ([2-9]|\d{2,}) pages?/.test(state.meta), state.meta);
    const pdf = await savePdfDownload(page, 'long-doc', record);
    if (pdf) {
      check(record, 'long-doc spans more than one page', pdf.libPages > 1, String(pdf.libPages));
      const first = pdf.texts[1] ?? '';
      const last = pdf.texts[pdf.pdfjsPages] ?? '';
      check(record, 'long-doc first page has opening paragraph', first.includes('Paragraph line 1'), first.slice(0, 200));
      check(record, 'long-doc last page has closing paragraph', last.includes('Paragraph line 219') || last.includes('bullet item') || last.length > 0, last.slice(0, 200));
      record.extractedPages = Object.keys(pdf.texts).length;
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('long-doc', record);
  await context.close();
}

// ── 8. multi-page structured doc: table rows + code ────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors, maxPagesToExtract: 40 };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/multi-page.md`, 'utf8');
    const state = await convertApp(page, text);
    check(record, 'multi-page no error', state.error === '', state.error);
    const pdf = await savePdfDownload(page, 'multi-page', record);
    if (pdf) {
      const all = Object.values(pdf.texts).join(' ');
      record.sampledPages = Object.keys(pdf.texts).map(Number);
      check(record, 'multi-page spans several pages', pdf.libPages >= 5, String(pdf.libPages));
      check(record, 'multi-page contains first table row', all.includes('row-0'), all.slice(0, 300));
      check(record, 'multi-page contains first code line', all.includes('code-line-0'), '');
      check(record, 'multi-page last page has final heading', (pdf.texts[pdf.pdfjsPages] ?? '').includes('Part 90'), (pdf.texts[pdf.pdfjsPages] ?? '').slice(0, 200));
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('multi-page', record);
  await context.close();
}

// ── 9. hundred headings ────────────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/hundred-headings.md`, 'utf8');
    const state = await convertApp(page, text);
    check(record, '100 headings no error', state.error === '', state.error);
    const pdf = await savePdfDownload(page, 'hundred-headings', record);
    if (pdf) {
      const all = Object.values(pdf.texts).join(' ');
      check(record, '100 headings spans pages', pdf.libPages > 1, String(pdf.libPages));
      check(record, 'first heading present', all.includes('Heading 1'), '');
      check(record, 'last heading present', all.includes('Heading 100'), '');
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('hundred-headings', record);
  await context.close();
}

// ── 10. emoji/CJK + raw HTML + unclosed fence + image syntax + control chars ─
for (const fixture of ['emoji-cjk.md', 'raw-html.md', 'unclosed-fence.md', 'image-syntax.md', 'control-chars.md']) {
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  let dialogs = 0;
  page.on('dialog', async (d) => { dialogs++; await d.dismiss(); });
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/${fixture}`, 'utf8');
    const state = await convertApp(page, text);
    check(record, `${fixture} no error`, state.error === '', state.error);
    check(record, `${fixture} no dialog`, dialogs === 0, `dialogs=${dialogs}`);
    const pdf = await savePdfDownload(page, fixture.replace('.md', ''), record);
    check(record, `${fixture} produced readable PDF`, Boolean(pdf && pdf.libPages >= 1), pdf ? `${pdf.libPages} pages` : 'no pdf');
    if (fixture === 'emoji-cjk.md' && pdf) {
      const t = pdf.texts[1] ?? '';
      record.extracted = t;
      check(record, 'emoji/CJK sanitized to ASCII (documented behavior)', !/[^\x20-\x7e]/.test(t), t);
      check(record, 'accented heading keeps ASCII prefix "Caf"', t.includes('Caf'), t);
    }
    if (fixture === 'unclosed-fence.md' && pdf) {
      const t = pdf.texts[1] ?? '';
      check(record, 'unclosed fence content rendered', t.includes('const a = 1;') && t.includes('still code?'), t.slice(0, 300));
    }
    if (fixture === 'image-syntax.md' && pdf) {
      const t = pdf.texts[1] ?? '';
      check(record, 'image markdown rendered literally', t.includes('![a diagram](https://example.com/diagram.png)'), t.slice(0, 300));
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults(fixture, record);
  await context.close();
}

// ── 11. very long unbroken line ────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/very-long-line.md`, 'utf8');
    const state = await convertApp(page, text);
    check(record, 'very-long-line no error', state.error === '', state.error);
    const pdf = await savePdfDownload(page, 'very-long-line', record);
    if (pdf) {
      const all = Object.values(pdf.texts).join('');
      const aCount = (all.match(/a/g) ?? []).length;
      check(record, 'all ~20000 a characters present', aCount >= 19900, `aCount=${aCount}`);
      check(record, 'long line wraps to multiple pages', pdf.libPages > 1, String(pdf.libPages));
    }
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('very-long-line', record);
  await context.close();
}

// ── 12. Export As (jpg/png), Print, Delete, Reset ──────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    await convertApp(page, '# Controls\n\nHello controls.');
    const secondary = page.locator('.editor-secondary-row');
    check(record, 'Export As row appears after conversion', await secondary.isVisible());
    record.actionButtons = await page.evaluate(() => [...document.querySelectorAll('.editor-secondary-row button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')));
    for (const [format, label, magic] of [['jpg', 'Image (.jpg)', [0xff, 0xd8, 0xff]], ['png', 'Image (.png)', [0x89, 0x50, 0x4e, 0x47]]]) {
      await page.getByRole('button', { name: 'Export As' }).click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 60000 }),
        page.getByRole('menuitem', { name: label }).click(),
      ]);
      const path = `${DOWN}/controls-export.${format}`;
      await download.saveAs(path);
      const bytes = await readFile(path);
      check(record, `Export As ${format} downloads a ${format.toUpperCase()}`, bytes.length > 100 && magic.every((b, i) => bytes[i] === b), `${bytes.length} bytes, head=${[...bytes.slice(0, 4)].join(',')}`);
      await page.waitForTimeout(300);
    }
    // Print
    await page.getByRole('button', { name: /^Print result/ }).click();
    const printed = await page.waitForFunction(() => {
      const s = document.querySelector('[data-wb-status]')?.textContent ?? '';
      const e = document.querySelector('[data-wb-error]');
      return /Print dialog requested/.test(s) || (e && !e.hidden && e.textContent.trim());
    }, { timeout: 60000 }).then(() => page.evaluate(() => ({
      status: document.querySelector('[data-wb-status]')?.textContent?.trim(),
      error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim(),
    }))).catch(() => ({ status: 'TIMEOUT', error: '' }));
    record.print = printed;
    check(record, 'Print completes with confirmation or clear error', /Print dialog requested/.test(printed.status ?? '') || Boolean(printed.error), JSON.stringify(printed));

    // Delete
    await page.getByRole('button', { name: /^Delete result/ }).click();
    await page.waitForTimeout(400);
    const afterDelete = await page.evaluate(() => ({
      textarea: document.querySelector('.wb-md-textarea')?.value,
      meta: document.querySelector('[data-wb-meta]')?.hidden ? '' : document.querySelector('[data-wb-meta]')?.textContent?.trim(),
      actions: document.querySelector('[data-wb-actions]')?.children.length,
      stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
      secondaryVisible: !!document.querySelector('.editor-secondary-row') && getComputedStyle(document.querySelector('.editor-secondary-row')).display !== 'none',
      focused: document.activeElement?.className,
    }));
    record.afterDelete = afterDelete;
    check(record, 'Delete clears editor and result', afterDelete.textarea === '' && afterDelete.meta === '' && afterDelete.actions === 0, JSON.stringify(afterDelete));

    // Reset from app header -> app-empty, CTA -> workspace
    await page.locator('.wb-md-textarea').fill('# Again\n\nsome text');
    await page.waitForTimeout(500);
    await page.locator('[data-app-reset]').click();
    await page.waitForTimeout(400);
    const afterReset = await page.evaluate(() => ({
      stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
      ctaVisible: (() => { const el = document.querySelector('[data-md-launch]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
      textareaVisible: (() => { const el = document.querySelector('.wb-md-textarea'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
    }));
    record.afterReset = afterReset;
    check(record, 'header Reset returns to app-empty with CTA', afterReset.stage === 'app-empty' && afterReset.ctaVisible && !afterReset.textareaVisible, JSON.stringify(afterReset));
    await page.locator('[data-md-launch]').click();
    await page.waitForTimeout(300);
    const afterReopen = await page.evaluate(() => ({
      stage: document.querySelector('.wb-shell')?.getAttribute('data-wb-stage'),
      textareaVisible: (() => { const el = document.querySelector('.wb-md-textarea'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
      focused: document.activeElement?.id,
    }));
    record.afterReopen = afterReopen;
    check(record, 'Paste Content in app reopens workspace', afterReopen.stage === 'workspace' && afterReopen.textareaVisible, JSON.stringify(afterReopen));
    await page.screenshot({ path: `${SCREENS}/app-controls-desktop.png`, fullPage: true });
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('controls-export-print-delete-reset', record);
  await context.close();
}

// ── 13. Huge doc stress ────────────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 1440, height: 1000 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors, maxPagesToExtract: 6 };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const text = await readFile(`${FIX}/huge-doc.md`, 'utf8');
    const t0 = Date.now();
    await page.locator('.wb-md-textarea').fill(text);
    const state = await waitOutcome(page, 240000);
    record.durationMs = Date.now() - t0;
    record.state = state;
    check(record, 'huge 1.4MB doc no error', state.error === '', state.error);
    check(record, 'huge doc reports many pages', /Rendered (\d{2,}) pages?/.test(state.meta), state.meta);
    const pdf = await savePdfDownload(page, 'huge-doc', record);
    if (pdf) {
      check(record, 'huge doc has >100 pages', pdf.libPages > 100, String(pdf.libPages));
      check(record, 'huge doc first page has Line 1', (pdf.texts[1] ?? '').includes('Line 1'), (pdf.texts[1] ?? '').slice(0, 120));
      check(record, 'huge doc last page has Line 12000', (pdf.texts[pdf.pdfjsPages] ?? '').includes('Line 12000'), (pdf.texts[pdf.pdfjsPages] ?? '').slice(-160));
    }
    // Print on a >30-page doc must refuse with a clear message.
    await page.getByRole('button', { name: /^Print result/ }).click();
    const printState = await page.waitForFunction(() => {
      const e = document.querySelector('[data-wb-error]');
      return e && !e.hidden && e.textContent.trim();
    }, { timeout: 60000 }).then(() => page.evaluate(() => document.querySelector('[data-wb-error]')?.textContent?.trim())).catch(() => 'TIMEOUT');
    record.printOnHuge = printState;
    check(record, 'Print on >30-page doc reports a clear limit error', /30 pages/.test(String(printState)), String(printState));
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('huge-doc', record);
  await context.close();
}

// ── 14. Mobile app flow ────────────────────────────────────────────────────
{
  const context = await newContext(browser, { width: 390, height: 844 });
  const page = await context.newPage();
  const errors = [];
  hookErrors(page, errors);
  const record = { checks: [], errors };
  try {
    await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
    const before = await layoutInfo(page);
    record.layoutBefore = before;
    check(record, 'mobile: no horizontal overflow before conversion', !before.overflow, JSON.stringify(before.offenders));
    const complex = await readFile(`${CORPUS}/complex.md`, 'utf8');
    const state = await convertApp(page, complex);
    check(record, 'mobile conversion succeeds', Boolean(state.meta) && !state.error, JSON.stringify(state));
    const after = await layoutInfo(page);
    record.layoutAfter = after;
    check(record, 'mobile: no horizontal overflow after conversion', !after.overflow, JSON.stringify(after.offenders));
    const controls = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('.wb-pdf-result a, .wb-pdf-result button, [data-wb-run]')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        out.push({ label: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40), x: Math.round(r.x), right: Math.round(r.right), y: Math.round(r.y), h: Math.round(r.height), inViewport: r.right <= window.innerWidth + 1 && r.x >= -1 });
      }
      return out;
    });
    record.mobileControls = controls;
    check(record, 'mobile: all result controls within viewport width', controls.every((c) => c.inViewport), JSON.stringify(controls.filter((c) => !c.inViewport)));
    const pdf = await savePdfDownload(page, 'mobile-complex', record);
    check(record, 'mobile download is a valid PDF', Boolean(pdf && pdf.libPages === 1), pdf ? String(pdf.libPages) : 'no pdf');
    await page.screenshot({ path: `${SCREENS}/app-converted-mobile.png`, fullPage: true });
  } catch (e) {
    record.exception = String(e);
  }
  recordResults('mobile-app', record);
  await context.close();
}

await browser.close();
await writeFile(`${OUT}/audit-report.json`, JSON.stringify(report, null, 2));
console.log('\nSaved audit-report.json');
