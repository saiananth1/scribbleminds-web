import fs from 'node:fs';
import path from 'node:path';
import {
  BASE, CORPUS, OUT, launch, newPage, runToolWithLogs, inspectWebp, parseZip, saveJson,
} from './helpers.mjs';

const PAGE_COUNTS = {
  'acroform.pdf': 1, 'attachment.pdf': 1, 'blank-mixed.pdf': 4, 'images.pdf': 2,
  'mixed-sizes.pdf': 5, 'one-page.pdf': 1, 'rotated.pdf': 4, 'scanned.pdf': 1,
  'simple-3p.pdf': 3, 'sixty-pages.pdf': 60, 'tables.pdf': 2, 'twelve-pages.pdf': 12,
};

const cases = [];
const add = (name, file, opts = {}, expect = {}) => cases.push({ name, file, opts, expect });

for (const file of Object.keys(PAGE_COUNTS)) {
  add(`corpus:${file}`, file, {}, { kind: 'auto', pages: Math.min(10, PAGE_COUNTS[file]) });
}
add('maxpages-1-simple3p', 'simple-3p.pdf', { maxPages: 1 }, { kind: 'webp' });
add('maxpages-2-simple3p', 'simple-3p.pdf', { maxPages: 2 }, { kind: 'zip', pages: 2 });
add('maxpages-30-simple3p', 'simple-3p.pdf', { maxPages: 30 }, { kind: 'zip', pages: 3 });
add('maxpages-30-onepage', 'one-page.pdf', { maxPages: 30 }, { kind: 'webp' });
add('maxpages-1-onepage', 'one-page.pdf', { maxPages: 1 }, { kind: 'webp' });
add('maxpages-12-twelve', 'twelve-pages.pdf', { maxPages: 12 }, { kind: 'zip', pages: 12 });
add('maxpages-30-sixty-scale1', 'sixty-pages.pdf', { maxPages: 30, scale: 1 }, { kind: 'zip', pages: 30 });
add('maxpages-empty-onepage', 'one-page.pdf', { maxPages: '' }, { kind: 'webp' });
add('maxpages-zero-onepage', 'one-page.pdf', { maxPages: 0 }, { kind: 'webp' });
add('scale-3-onepage', 'one-page.pdf', { scale: 3 }, { kind: 'webp', dims: [1836, 2376] });
add('scale-0.5-onepage', 'one-page.pdf', { scale: 0.5 }, { kind: 'webp', dims: [306, 396] });
add('rotated-upright', 'rotated.pdf', { maxPages: 4, scale: 1.5 }, {
  kind: 'zip', pages: 4,
  entryDims: [[918, 1188], [1188, 918], [918, 1188], [1188, 918]],
});
add('invalid:zero-byte', 'zero-byte.pdf', {}, { kind: 'error' });
add('invalid:not-a-pdf', 'not-a-pdf.pdf', {}, { kind: 'error' });
add('invalid:corrupt', 'corrupt.pdf', {}, { kind: 'error' });
add('invalid:txt', 'unicode.txt', {}, { kind: 'error' });
add('protected-pdf', 'protected.pdf', {}, { kind: 'conditional' });

const browser = await launch();
const results = [];
let failures = 0;

for (const c of cases) {
  const { context, page, logs } = await newPage(browser);
  const filePath = path.join(CORPUS, c.file);
  let result;
  const started = Date.now();
  try {
    result = await runToolWithLogs(page, logs, { file: filePath, maxPages: c.opts.maxPages, scale: c.opts.scale });
  } catch (e) {
    result = { error: 'HARNESS: ' + e.message.split('\n')[0], meta: '', downloads: [], imgs: [], logs };
  }
  const elapsed = Math.round((Date.now() - started) / 1000);
  const problems = [];
  const info = {};

  if (result.error.startsWith('HARNESS')) {
    problems.push(result.error);
  } else if (c.expect.kind === 'error') {
    if (!result.error) problems.push('expected an error message, got none');
    if (result.downloads.length) problems.push('unexpected download on invalid input');
  } else if (c.expect.kind === 'conditional') {
    info.conditional = result.error ? `rejected: ${result.error}` : 'accepted';
  } else if (result.error) {
    problems.push('unexpected error: ' + result.error);
  } else {
    const dl = result.downloads;
    if (dl.length !== 1) problems.push(`expected 1 download, got ${dl.length}`);
    const isZip = dl.length === 1 && /\.zip$/i.test(dl[0].name);
    const expectZip = c.expect.kind === 'zip' || (c.expect.kind === 'auto' && c.expect.pages > 1);
    if (dl.length === 1 && isZip !== expectZip) problems.push(`expected ${expectZip ? 'ZIP' : 'WEBP'}, got ${dl[0].name}`);
    if (dl.length === 1 && !isZip) {
      const w = await inspectWebp(dl[0].buf);
      info.dims = [w.width, w.height];
      if (!w.magic) problems.push('download is not a WEBP (RIFF/WEBP magic missing)');
      if (w.error) problems.push('WEBP decode failed: ' + w.error);
      if (c.expect.dims && (w.width !== c.expect.dims[0] || w.height !== c.expect.dims[1])) {
        problems.push(`dims ${w.width}x${w.height} != expected ${c.expect.dims.join('x')}`);
      }
      if (result.imgs.length !== 1) problems.push(`expected 1 preview <img>, got ${result.imgs.length}`);
    } else if (dl.length === 1) {
      let entries;
      try { entries = parseZip(dl[0].buf); } catch (e) { problems.push(e.message); entries = []; }
      info.entries = entries.length;
      if (c.expect.pages !== undefined && entries.length !== c.expect.pages) {
        problems.push(`ZIP entries ${entries.length} != expected ${c.expect.pages}`);
      }
      for (const [i, entry] of entries.entries()) {
        if (!/-page-\d{2}\.webp$/.test(entry.name)) problems.push(`entry ${i} bad name ${entry.name}`);
        if (!entry.data) { problems.push(`entry ${entry.name} unreadable`); continue; }
        const w = await inspectWebp(entry.data);
        if (!w.magic) problems.push(`entry ${entry.name} missing WEBP magic`);
        if (w.error) problems.push(`entry ${entry.name} decode failed: ${w.error}`);
        if (entry.uncompSize && entry.data.length !== entry.uncompSize) problems.push(`entry ${entry.name} size mismatch`);
        if (c.expect.entryDims?.[i]) {
          const [ew, eh] = c.expect.entryDims[i];
          if (w.width !== ew || w.height !== eh) problems.push(`entry ${entry.name} dims ${w.width}x${w.height} != ${ew}x${eh}`);
        }
      }
    }
  }

  for (const e of logs.consoleErrors) problems.push('console error: ' + e);
  for (const e of logs.pageErrors) problems.push('pageerror: ' + e);
  for (const e of logs.failedRequests) problems.push('requestfailed: ' + e);

  if (problems.length) {
    failures += 1;
    const shot = path.join(OUT, `fail-${c.name.replace(/[^a-z0-9.-]+/gi, '_')}.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    info.screenshot = path.relative(process.cwd(), shot);
  }

  results.push({
    case: c.name, file: c.file, opts: c.opts, elapsed: `${elapsed}s`,
    error: result.error, meta: result.meta, status: result.status,
    downloads: result.downloads.map((d) => ({ name: d.name, size: d.size })),
    info, problems,
  });
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${c.name} (${elapsed}s) ${JSON.stringify(info)} ${problems.length ? '\n      ' + problems.join('\n      ') : ''}`);
  await context.close();
}

await browser.close();
saveJson('functional-report.json', results);
console.log(`\n${failures ? failures + ' failing case(s)' : 'ALL FUNCTIONAL CASES PASSED'} of ${results.length}`);
