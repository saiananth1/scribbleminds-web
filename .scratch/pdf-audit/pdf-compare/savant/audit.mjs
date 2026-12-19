import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);
const C = (n) => path.join(CORPUS, n);
const shot = (n) => path.join(outDir, n);

const results = [];
const browser = await chromium.launch();

function attachLogging(page, bucket) {
  page.on('console', (m) => { if (m.type() === 'error') bucket.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => bucket.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => bucket.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) bucket.push(`http ${r.status()}: ${r.url()}`); });
}

const overflowAudit = () => {
  const vw = document.documentElement.clientWidth;
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right > vw + 1 || r.left < -1) {
      let a = el.parentElement;
      let scrollable = false;
      while (a && a !== document.body) {
        const acs = getComputedStyle(a);
        if (/(auto|scroll)/.test(acs.overflowX) && a.scrollWidth > a.clientWidth) { scrollable = true; break; }
        a = a.parentElement;
      }
      if (!scrollable) bad.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 70), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 40) });
    }
  }
  return { vw, docScroll: document.documentElement.scrollWidth, bad: bad.slice(0, 15) };
};

const snapshot = async (page) => page.evaluate((overflowSrc) => {
  const overflowAudit = eval(`(${overflowSrc})`);
  const q = (s) => document.querySelector(s);
  const err = q('[data-wb-error]');
  const meta = q('[data-wb-meta]');
  const status = q('[data-wb-status]');
  const table = q('[data-wb-output] table');
  const rows = table ? [...table.rows].map((tr) => [...tr.cells].map((td) => td.textContent.trim())) : [];
  const out = q('[data-wb-output]');
  const wrap = q('.wb-table-wrap');
  const tabsHost = q('[data-wb-file-tabs]');
  return {
    error: err && !err.hidden ? err.textContent.trim() : '',
    status: status?.textContent.trim() ?? '',
    meta: meta && !meta.hidden ? meta.textContent.trim() : '',
    rows,
    text: out?.innerText?.trim() ?? '',
    fileLabel: q('[data-wb-file-label]')?.textContent?.trim() ?? '',
    previewMeta: q('[data-wb-preview] [data-generic-meta]')?.textContent?.trim() ?? '',
    zoom: q('.preview-zoom-label')?.textContent?.trim() ?? '',
    tabs: [...document.querySelectorAll('.wb-file-tab')].map((t) => ({ text: t.textContent.trim(), selected: t.getAttribute('aria-selected') })),
    tabsHidden: tabsHost?.hidden ?? null,
    stage: q('form[data-workbench-tool]')?.dataset.wbStage,
    tableWrap: wrap ? { clientWidth: wrap.clientWidth, scrollWidth: wrap.scrollWidth } : null,
    overflow: overflowAudit(),
  };
}, overflowAudit.toString());

async function resetTool(page) {
  const reset = page.locator('[data-app-reset]');
  if (await reset.isVisible().catch(() => false)) {
    await reset.click();
    await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'app-empty', null, { timeout: 10000 });
    await page.waitForTimeout(120);
  }
}

async function waitForResult(page) {
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    return Boolean(meta && !meta.hidden && meta.textContent.trim());
  }, null, { timeout: 30000 });
  await page.waitForTimeout(250);
}

async function waitForQuiet(page, ms = 3500) {
  await page.waitForTimeout(ms);
}

function check(cond, label, detail, findings) {
  if (!cond) findings.push(detail ? `${label}: ${detail}` : label);
}

async function runCase(page, c) {
  const logs = [];
  attachLogging(page, logs);
  await resetTool(page);
  if (c.files) await page.setInputFiles('#wb-pdf-compare-file', c.files);
  if (c.corpus) await page.setInputFiles('#wb-pdf-compare-file', c.corpus.map(C));
  if (c.after) await c.after(page);

  let explicit = null;
  let auto = null;
  if (c.kind === 'result') {
    await waitForResult(page);
  } else if (c.kind === 'silent-error') {
    await waitForQuiet(page);
    auto = await snapshot(page);
    if (c.runAfter) {
      await page.locator('[data-wb-run]').click();
      await page.waitForTimeout(1500);
      explicit = await snapshot(page);
    }
  } else if (c.kind === 'none') {
    await page.waitForTimeout(c.wait ?? 600);
  }

  const snap = await snapshot(page);
  const findings = [];
  if (c.check) c.check(snap, explicit, findings, auto);
  const real = logs.filter((l) => !/net::ERR_ABORTED/.test(l));
  if (real.length) findings.push(`runtime log: ${real.join(' | ')}`);
  if (c.shot) await page.screenshot({ path: shot(c.shot), fullPage: true });
  results.push({ case: c.name, findings, snap: { ...snap, rows: snap.rows.slice(0, 10), text: snap.text.slice(0, 300), overflow: { ...snap.overflow, bad: snap.overflow.bad.slice(0, 6) } }, explicit: explicit && { error: explicit.error, status: explicit.status, meta: explicit.meta } });
  console.log(`\n=== ${c.name} === ${findings.length ? 'FINDINGS' : 'ok'}`);
  if (findings.length) console.log(findings.join('\n'));
  console.log('meta:', snap.meta, '| status:', JSON.stringify(snap.status), '| error:', snap.error.slice(0, 160), '| stage:', snap.stage);
  if (snap.rows.length) console.log('rows:', JSON.stringify(snap.rows.slice(0, 6)));
  if (explicit) console.log('after Run click:', JSON.stringify({ error: explicit.error, status: explicit.status }));
  if (snap.overflow.bad.length) console.log('overflow:', JSON.stringify(snap.overflow));
}

// ================= DESKTOP =================
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const startupLogs = [];
attachLogging(page, startupLogs);
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await page.screenshot({ path: shot('desktop-empty.png'), fullPage: true });

const sBase = F('s-base-3p.pdf');
const sIdent = F('s-identical.pdf');
const sOnePage = F('s-one-page-changed.pdf');
const sOneWord = F('s-one-word-changed.pdf');
const sReordered = F('s-reordered.pdf');
const sExtra = F('s-extra-page.pdf');
const sExtraBlank = F('s-extra-blank-page.pdf');
const sTwo = F('s-two-pages.pdf');
const sLong = F('s-' + 'extremely-long-document-name-'.repeat(4) + 'base.pdf');

await runCase(page, {
  name: 'identical files', kind: 'result', files: [sBase, sIdent], shot: 'desktop-identical.png',
  check(snap, explicit, f, auto) {
    check(/Text differs on 0 of 3/.test(snap.meta), 'meta 0 of 3', snap.meta, f);
    check(snap.rows.length === 4, 'header + 3 rows', String(snap.rows.length), f);
    check(snap.rows.slice(1).every((r) => r[4] === 'same text' && r[3] === '100%'), 'all same text 100%', JSON.stringify(snap.rows), f);
  },
});

await runCase(page, {
  name: 'one page changed', kind: 'result', files: [sBase, sOnePage], shot: 'desktop-one-page-changed.png',
  check(snap, explicit, f, auto) {
    check(/Text differs on 1 of 3/.test(snap.meta), 'meta 1 of 3', snap.meta, f);
    check(snap.rows[2]?.[4] === 'different text', 'page 2 different', JSON.stringify(snap.rows[2]), f);
    check(snap.rows[1]?.[4] === 'same text' && snap.rows[3]?.[4] === 'same text', 'pages 1,3 same', JSON.stringify(snap.rows), f);
    check(Number(snap.rows[2]?.[3].replace('%', '')) < 100, 'page 2 similarity < 100', snap.rows[2]?.[3], f);
  },
});

await runCase(page, {
  name: 'one word changed', kind: 'result', files: [sBase, sOneWord], shot: 'desktop-one-word-changed.png',
  check(snap, explicit, f, auto) {
    check(/Text differs on 1 of 3/.test(snap.meta), 'meta 1 of 3', snap.meta, f);
    check(snap.rows[1]?.[4] === 'different text', 'page 1 different', JSON.stringify(snap.rows[1]), f);
    check(snap.rows[1]?.[1] === snap.rows[1]?.[2], 'word counts equal', JSON.stringify(snap.rows[1]), f);
    const sim = Number(snap.rows[1]?.[3].replace('%', ''));
    check(sim > 80 && sim < 100, 'similarity high but < 100', String(sim), f);
  },
});

await runCase(page, {
  name: 'reordered pages', kind: 'result', files: [sBase, sReordered], shot: 'desktop-reordered.png',
  check(snap, explicit, f, auto) {
    check(/Text differs on 2 of 3/.test(snap.meta), 'meta 2 of 3', snap.meta, f);
    check(snap.rows[1]?.[4] === 'same text', 'page 1 same', JSON.stringify(snap.rows[1]), f);
    check(snap.rows[2]?.[4] === 'different text' && snap.rows[3]?.[4] === 'different text', 'pages 2,3 different', JSON.stringify(snap.rows), f);
  },
});

await runCase(page, {
  name: 'B has extra page', kind: 'result', files: [sBase, sExtra],
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 5, 'header + 4 rows', String(snap.rows.length), f);
    check(/Text differs on 1 of 4/.test(snap.meta), 'meta 1 of 4', snap.meta, f);
    check(snap.rows[4]?.[4] === 'only in B' && snap.rows[4]?.[1] === '0', 'page 4 only in B, A words 0', JSON.stringify(snap.rows[4]), f);
  },
});

await runCase(page, {
  name: 'A has extra page (reverse order)', kind: 'result', files: [sExtra, sBase],
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 5, 'header + 4 rows', String(snap.rows.length), f);
    check(/Text differs on 1 of 4/.test(snap.meta), 'meta 1 of 4', snap.meta, f);
    check(snap.rows[4]?.[4] === 'only in A' && snap.rows[4]?.[2] === '0', 'page 4 only in A, B words 0', JSON.stringify(snap.rows[4]), f);
  },
});

await runCase(page, {
  name: 'B shorter than A', kind: 'result', files: [sBase, sTwo],
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 4, 'header + 3 rows', String(snap.rows.length), f);
    check(/Text differs on 1 of 3/.test(snap.meta), 'meta 1 of 3', snap.meta, f);
    check(snap.rows[3]?.[4] === 'only in A', 'page 3 only in A', JSON.stringify(snap.rows[3]), f);
  },
});

await runCase(page, {
  name: 'same file selected twice', kind: 'result', files: [sBase, sBase],
  check(snap, explicit, f, auto) {
    check(/Text differs on 0 of 3/.test(snap.meta), 'meta 0 of 3', snap.meta, f);
    check(snap.rows.slice(1).every((r) => r[4] === 'same text'), 'all same', JSON.stringify(snap.rows), f);
  },
});

await runCase(page, {
  name: 'extra blank page appended', kind: 'result', files: [sBase, sExtraBlank], shot: 'desktop-extra-blank.png',
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 5, 'header + 4 rows', String(snap.rows.length), f);
    check(snap.rows[4]?.[4] === 'only in B', 'page 4 should be only in B', JSON.stringify(snap.rows[4]), f);
    check(/Text differs on 1 of 4/.test(snap.meta), 'meta should count the extra page', snap.meta, f);
  },
});

await runCase(page, {
  name: 'extra blank page first (A longer)', kind: 'result', files: [sExtraBlank, sBase],
  check(snap, explicit, f, auto) {
    check(snap.rows[4]?.[4] === 'only in A', 'page 4 should be only in A', JSON.stringify(snap.rows[4]), f);
    check(/Text differs on 1 of 4/.test(snap.meta), 'meta should count the extra page', snap.meta, f);
  },
});

await runCase(page, {
  name: 'blank-mixed vs scanned', kind: 'result', corpus: ['blank-mixed.pdf', 'scanned.pdf'],
  check(snap, explicit, f, auto) {
    check(snap.rows[2]?.[4] === 'only in A', 'page 2 (blank, missing in B) should be only in A', JSON.stringify(snap.rows[2]), f);
    check(snap.rows[4]?.[4] === 'only in A', 'page 4 (blank, missing in B) should be only in A', JSON.stringify(snap.rows[4]), f);
    check(/Text differs on 3 of 4/.test(snap.meta), 'meta should count 3 differing pages', snap.meta, f);
  },
});

await runCase(page, {
  name: 'corpus simple-3p vs twelve-pages', kind: 'result', corpus: ['simple-3p.pdf', 'twelve-pages.pdf'],
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 13, 'header + 12 rows', String(snap.rows.length), f);
    check(snap.rows.slice(4).every((r) => r[4] === 'only in B'), 'pages 4-12 only in B', JSON.stringify(snap.rows.slice(1, 6)), f);
  },
});

await runCase(page, {
  name: 'corpus twelve-pages vs simple-3p (swapped)', kind: 'result', corpus: ['twelve-pages.pdf', 'simple-3p.pdf'],
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 13, 'header + 12 rows', String(snap.rows.length), f);
    check(snap.rows.slice(4).every((r) => r[4] === 'only in A'), 'pages 4-12 only in A', JSON.stringify(snap.rows.slice(1, 6)), f);
  },
});

await runCase(page, {
  name: 'corpus mixed-sizes vs rotated', kind: 'result', corpus: ['mixed-sizes.pdf', 'rotated.pdf'],
});

await runCase(page, {
  name: 'corpus images vs scanned', kind: 'result', corpus: ['images.pdf', 'scanned.pdf'],
});

await runCase(page, {
  name: 'corpus scanned vs scanned', kind: 'result', corpus: ['scanned.pdf', 'scanned.pdf'],
});

await runCase(page, {
  name: 'long file name pair', kind: 'result', files: [sLong, sIdent], shot: 'desktop-long-name.png',
  check(snap, explicit, f, auto) {
    check(snap.overflow.docScroll <= snap.overflow.vw, 'no horizontal overflow', JSON.stringify(snap.overflow), f);
    check(snap.overflow.bad.length === 0, 'no clipped/overflowing elements', JSON.stringify(snap.overflow.bad), f);
    check(/Text differs on 0 of 3/.test(snap.meta), 'meta 0 of 3', snap.meta, f);
  },
});

// ---- invalid inputs ----
await runCase(page, {
  name: 'valid + corrupt (auto run)', kind: 'silent-error', files: [sBase, C('corrupt.pdf')], runAfter: true, shot: 'desktop-corrupt.png',
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(!snap.meta && !snap.rows.length, 'no output after auto-run', JSON.stringify({ meta: snap.meta, rows: snap.rows.length }), f);
    check(Boolean(explicit?.error), 'explicit Run should surface an error', 'no error after Run', f);
  },
});

await runCase(page, {
  name: 'corrupt + valid (corrupt first)', kind: 'silent-error', files: [C('corrupt.pdf'), sBase], runAfter: true,
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(Boolean(explicit?.error), 'explicit Run should surface an error', 'no error after Run', f);
  },
});

await runCase(page, {
  name: 'valid + zero-byte', kind: 'silent-error', files: [sBase, C('zero-byte.pdf')], runAfter: true,
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(Boolean(explicit?.error), 'explicit Run should surface an error', 'no error after Run', f);
  },
});

await runCase(page, {
  name: 'valid + not-a-pdf', kind: 'silent-error', files: [sBase, C('not-a-pdf.pdf')], runAfter: true,
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(Boolean(explicit?.error), 'explicit Run should surface an error', 'no error after Run', f);
  },
});

await runCase(page, {
  name: 'valid + protected', kind: 'silent-error', files: [sBase, C('protected.pdf')], runAfter: true, shot: 'desktop-protected.png',
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(Boolean(explicit?.error), 'explicit Run should surface an error', 'no error after Run', f);
  },
});

await runCase(page, {
  name: 'protected + valid', kind: 'silent-error', files: [C('protected.pdf'), sBase], runAfter: true,
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
  },
});

await runCase(page, {
  name: 'single file only', kind: 'silent-error', files: [sBase], runAfter: true,
  check(snap, explicit, f, auto) {
    check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
    check(/Choose two PDFs/.test(explicit?.error ?? ''), 'explicit Run error asks for two PDFs', explicit?.error, f);
  },
});

// ---- order swap through re-selection ----
await runCase(page, {
  name: 'swap A/B by re-selecting', kind: 'result', files: [sBase, sOnePage],
});

{
  const logs = [];
  attachLogging(page, logs);
  const first = await snapshot(page);
  await page.setInputFiles('#wb-pdf-compare-file', [sOnePage, sBase]);
  await waitForResult(page);
  const second = await snapshot(page);
  const findings = [];
  const a1 = first.rows[2];
  const a2 = second.rows[2];
  check(a1 && a2 && a1[1] === a2[2] && a1[2] === a2[1], 'A/B word counts swap', `${JSON.stringify(a1)} -> ${JSON.stringify(a2)}`, findings);
  check(first.meta === second.meta, 'meta unchanged', `${first.meta} -> ${second.meta}`, findings);
  if (logs.length) findings.push(`runtime log: ${logs.join(' | ')}`);
  results.push({ case: 'swap A/B by re-selecting (verify)', findings, snap: second });
  console.log(`\n=== swap A/B by re-selecting (verify) === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '|', JSON.stringify(a1), '->', JSON.stringify(a2));
}

// ---- tabs, zoom, upload again ----
{
  const logs = [];
  attachLogging(page, logs);
  await resetTool(page);
  await page.setInputFiles('#wb-pdf-compare-file', [sBase, sIdent, sOneWord]);
  await waitForResult(page);
  const before = await snapshot(page);
  const findings = [];
  check(before.tabs.length === 3, 'three tabs', JSON.stringify(before.tabs), findings);
  await page.locator('.wb-file-tab').nth(1).click();
  await page.waitForTimeout(700);
  const afterTab = await snapshot(page);
  check(/^2\/3 · /.test(afterTab.previewMeta), 'preview meta 2/3 after tab click', afterTab.previewMeta, findings);
  check(afterTab.tabs[1]?.selected === 'true', 'tab 2 selected', JSON.stringify(afterTab.tabs), findings);

  const zoomBefore = afterTab.zoom;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(300);
  const zoomIn = await snapshot(page);
  check(zoomIn.zoom !== zoomBefore, 'zoom in changes label', `${zoomBefore} -> ${zoomIn.zoom}`, findings);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.waitForTimeout(300);
  const zoomOut = await snapshot(page);
  check(zoomOut.zoom !== zoomIn.zoom, 'zoom out changes label', `${zoomIn.zoom} -> ${zoomOut.zoom}`, findings);
  await page.getByRole('button', { name: 'Fit to width' }).click();
  await page.waitForTimeout(300);

  // Upload again removes the multi-selection and replaces with a single file
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles([F('s-two-pages.pdf')]);
  await page.waitForTimeout(2500);
  const afterReplace = await snapshot(page);
  check(/s-two-pages\.pdf/.test(afterReplace.fileLabel), 'file label replaced', afterReplace.fileLabel, findings);
  check(afterReplace.error === '', 'single replacement file auto-run is silent (expected current behavior)', `error: ${afterReplace.error}`, findings);
  if (logs.length) findings.push(`runtime log: ${logs.join(' | ')}`);
  results.push({ case: 'tabs / zoom / upload again', findings, snap: { ...afterReplace, rows: afterReplace.rows.slice(0, 6) } });
  console.log(`\n=== tabs / zoom / upload again === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '| zoom', zoomBefore, '->', zoomIn.zoom, '->', zoomOut.zoom, '| after replace:', afterReplace.fileLabel, '| error:', JSON.stringify(afterReplace.error));
}

// ---- drag & drop ----
{
  const logs = [];
  attachLogging(page, logs);
  await resetTool(page);
  const b1 = fs.readFileSync(sBase).toString('base64');
  const b2 = fs.readFileSync(sIdent).toString('base64');
  await page.evaluate(async ({ b1, b2 }) => {
    const toFile = (b64, name) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return new File([bytes], name, { type: 'application/pdf' });
    };
    const dt = new DataTransfer();
    dt.items.add(toFile(b1, 'drop-a.pdf'));
    dt.items.add(toFile(b2, 'drop-b.pdf'));
    document.querySelector('[data-wb-drop]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, { b1, b2 });
  await waitForResult(page);
  const snap = await snapshot(page);
  const findings = [];
  check(/2 files/.test(snap.fileLabel), 'label shows 2 files', snap.fileLabel, findings);
  check(/Text differs on 0 of 3/.test(snap.meta), 'dropped identical pair compares', snap.meta, findings);
  if (logs.length) findings.push(`runtime log: ${logs.join(' | ')}`);
  results.push({ case: 'drag & drop two files', findings, snap });
  console.log(`\n=== drag & drop two files === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '|', snap.fileLabel, '|', snap.meta);
}

// ---- three files ----
await runCase(page, {
  name: 'three files selected', kind: 'result', files: [sBase, sIdent, sOneWord], shot: 'desktop-three-files.png',
  check(snap, explicit, f, auto) {
    check(/3 files/.test(snap.fileLabel), 'label says 3 files', snap.fileLabel, f);
    check(/Text differs on 0 of 3/.test(snap.meta), 'only first two compared (third ignored)', snap.meta, f);
    check(snap.tabs.length === 3, 'three tabs shown', JSON.stringify(snap.tabs), f);
  },
});

// ---- sixty pages layout ----
await runCase(page, {
  name: 'sixty-pages vs twelve-pages (desktop)', kind: 'result', corpus: ['sixty-pages.pdf', 'twelve-pages.pdf'], shot: 'desktop-sixty-vs-twelve.png',
  check(snap, explicit, f, auto) {
    check(snap.rows.length === 61, 'header + 60 rows', String(snap.rows.length), f);
    check(snap.overflow.docScroll <= snap.overflow.vw, 'no document horizontal overflow', JSON.stringify(snap.overflow), f);
    check(snap.overflow.bad.length === 0, 'no overflowing elements', JSON.stringify(snap.overflow.bad), f);
  },
});

// ---- reset control ----
{
  const findings = [];
  await page.locator('[data-app-reset]').click();
  await page.waitForTimeout(500);
  const snap = await snapshot(page);
  check(snap.stage === 'app-empty', 'stage app-empty', snap.stage, findings);
  check(snap.rows.length === 0 && snap.meta === '', 'output cleared', JSON.stringify({ rows: snap.rows.length, meta: snap.meta }), findings);
  check(/drop files here/.test(snap.fileLabel), 'file label default', snap.fileLabel, findings);
  results.push({ case: 'header Reset tool', findings, snap });
  console.log(`\n=== header Reset tool === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '| stage:', snap.stage, '| label:', snap.fileLabel);
}

console.log('\nstartup logs (app):', startupLogs.join(' | ') || '(none)');
await page.close();

// ================= LANDING =================
for (const [label, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  const lp = await browser.newPage({ viewport: { width, height } });
  const logs = [];
  attachLogging(lp, logs);
  const resp = await lp.goto(`${BASE}/pdf-tools/pdf-compare/`, { waitUntil: 'networkidle' });
  await lp.waitForTimeout(700);
  const info = await lp.evaluate((overflowSrc) => {
    const overflowAudit = eval(`(${overflowSrc})`);
    return {
      title: document.title,
      h1: document.querySelector('h1')?.textContent?.trim(),
      fileInputs: document.querySelectorAll('input[type=file]').length,
      visibleButtons: [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()).slice(0, 12),
      overflow: overflowAudit(),
    };
  }, overflowAudit.toString());
  const findings = [];
  check(resp?.status() === 200, 'landing 200', String(resp?.status()), findings);
  check(info.overflow.docScroll <= info.overflow.vw, 'no document horizontal overflow', JSON.stringify({ docScroll: info.overflow.docScroll, vw: info.overflow.vw }), findings);
  check(info.overflow.bad.length === 0, 'no overflowing elements', JSON.stringify(info.overflow.bad), findings);
  if (logs.length) findings.push(`runtime log: ${logs.join(' | ')}`);
  await lp.screenshot({ path: shot(`landing-${label}.png`), fullPage: true });
  results.push({ case: `landing ${label}`, findings, snap: info });
  console.log(`\n=== landing ${label} === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '| title:', info.title, '| file inputs:', info.fileInputs, '| buttons:', JSON.stringify(info.visibleButtons));
  await lp.close();
}

// ================= MOBILE APP =================
{
  const mp = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const startup = [];
  attachLogging(mp, startup);
  await mp.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
  await mp.waitForTimeout(700);
  await mp.screenshot({ path: shot('mobile-empty.png'), fullPage: true });
  {
    const snap = await snapshot(mp);
    const findings = [];
    check(snap.overflow.docScroll <= snap.overflow.vw, 'empty state no horizontal overflow', JSON.stringify(snap.overflow), findings);
    check(snap.overflow.bad.length === 0, 'empty state no overflowing elements', JSON.stringify(snap.overflow.bad), findings);
    results.push({ case: 'mobile empty state', findings, snap });
    console.log(`\n=== mobile empty state === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), JSON.stringify(snap.overflow));
  }

  const mobileCases = [
    { name: 'mobile identical pair', files: [sBase, sIdent], shot: 'mobile-identical.png', kind: 'result' },
    { name: 'mobile changed pair', files: [sBase, sOnePage], shot: 'mobile-changed.png', kind: 'result' },
    { name: 'mobile long file name', files: [sLong, sIdent], shot: 'mobile-long-name.png', kind: 'result' },
    { name: 'mobile sixty vs twelve', corpus: ['sixty-pages.pdf', 'twelve-pages.pdf'], shot: 'mobile-sixty.png', kind: 'result' },
    {
      name: 'mobile valid + corrupt', files: [sBase, C('corrupt.pdf')], shot: 'mobile-corrupt.png', kind: 'silent-error', runAfter: true,
      check(snap, explicit, f, auto) {
        check(Boolean(auto?.error), 'auto run should surface an error', 'no error shown after auto-run', f);
      },
    },
  ];

  for (const c of mobileCases) {
    const logs = [];
    attachLogging(mp, logs);
    await resetTool(mp);
    if (c.files) await mp.setInputFiles('#wb-pdf-compare-file', c.files);
    if (c.corpus) await mp.setInputFiles('#wb-pdf-compare-file', c.corpus.map(C));
    if (c.kind === 'result') await waitForResult(mp);
    else { await waitForQuiet(mp); if (c.runAfter) { await mp.locator('[data-wb-run]').click(); await mp.waitForTimeout(1200); } }
    const snap = await snapshot(mp);
    const findings = [];
    check(snap.overflow.docScroll <= snap.overflow.vw, 'no document horizontal overflow', JSON.stringify({ docScroll: snap.overflow.docScroll, vw: snap.overflow.vw, wrap: snap.tableWrap }), findings);
    check(snap.overflow.bad.length === 0, 'no overflowing elements', JSON.stringify(snap.overflow.bad), findings);
    if (c.check) c.check(snap, null, findings);
    if (logs.length) findings.push(`runtime log: ${logs.join(' | ')}`);
    await mp.screenshot({ path: shot(c.shot), fullPage: true });
    results.push({ case: c.name, findings, snap: { ...snap, rows: snap.rows.slice(0, 6) } });
    console.log(`\n=== ${c.name} === ${findings.length ? 'FINDINGS' : 'ok'}`, findings.join('\n'), '| meta:', snap.meta, '| error:', snap.error, '| wrap:', JSON.stringify(snap.tableWrap), '| overflow:', JSON.stringify({ doc: snap.overflow.docScroll, vw: snap.overflow.vw, bad: snap.overflow.bad.length }));
  }
  console.log('\nmobile startup logs:', startup.join(' | ') || '(none)');
  await mp.close();
}

fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const allFindings = results.filter((r) => r.findings?.length);
console.log(`\nTOTAL CASES: ${results.length} · WITH FINDINGS: ${allFindings.length}`);
for (const r of allFindings) console.log(`- ${r.case}: ${r.findings.join(' | ')}`);
await browser.close();
