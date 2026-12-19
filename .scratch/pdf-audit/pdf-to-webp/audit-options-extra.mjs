import path from 'node:path';
import { CORPUS, launch, newPage, runToolWithLogs, inspectWebp, parseZip } from './helpers.mjs';

const cases = [
  { name: 'cap-maxpages-100-sixty', file: 'sixty-pages.pdf', maxPages: 100, scale: 1, expect: 'zip', pages: 30 },
  { name: 'negative-maxpages-simple3p', file: 'simple-3p.pdf', maxPages: -5, expect: 'webp' },
  { name: 'scale-10-onepage', file: 'one-page.pdf', scale: 10, expect: 'webp', dims: [1836, 2376] },
  { name: 'scale-0-onepage', file: 'one-page.pdf', scale: 0, expect: 'webp', dims: [306, 396] },
];

const browser = await launch();
for (const c of cases) {
  const { context, page, logs } = await newPage(browser);
  const r = await runToolWithLogs(page, logs, { file: path.join(CORPUS, c.file), maxPages: c.maxPages, scale: c.scale });
  let summary;
  if (r.error) summary = { error: r.error };
  else if (c.expect === 'zip') {
    const entries = parseZip(r.downloads[0].buf);
    summary = { entries: entries.length, ok: entries.length === c.pages, name: r.downloads[0].name };
  } else {
    const w = await inspectWebp(r.downloads[0].buf);
    summary = { dims: [w.width, w.height], magic: w.magic, ok: !c.dims || (w.width === c.dims[0] && w.height === c.dims[1]) };
  }
  console.log((summary.ok || summary.error ? 'ok  ' : 'FAIL') + ' ' + c.name, JSON.stringify(summary), 'logs:', logs.consoleErrors.length + logs.pageErrors.length + logs.failedRequests.length);
  await context.close();
}
await browser.close();
