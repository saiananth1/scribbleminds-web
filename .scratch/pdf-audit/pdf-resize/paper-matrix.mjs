import { launch, newPage, loadTool, pickFile, setPaper, runTool, downloadResult, analyzePdf, expectedSize, PAPERS, CORPUS, resetEvents } from './lib.mjs';

const browser = await launch();
const page = await newPage(browser);
const results = [];
const sources = ['simple-3p.pdf', 'mixed-sizes.pdf'];
const papers = Object.keys(PAPERS);
const routes = ['/pdf-tools/pdf-resize/', '/app/pdf-resize/'];

for (const route of routes) {
  for (const source of sources) {
    for (const paper of papers) {
      resetEvents(page);
      const row = { route, source, paper };
      try {
        await loadTool(page, route);
        await pickFile(page, `${CORPUS}/${source}`);
        await setPaper(page, paper);
        const run = await runTool(page, { timeout: 30000 });
        row.error = run.error;
        if (run.links.length) {
          const { bytes, filename } = await downloadResult(page);
          row.filename = filename;
          const info = await analyzePdf(bytes);
          row.pageCount = info.pageCount;
          row.pages = info.pages;
          const srcDoc = await analyzePdf(await (await import('node:fs/promises')).readFile(`${CORPUS}/${source}`));
          row.expected = srcDoc.pages.map((p) => expectedSize(paper, p));
          row.mismatches = info.pages.map((p, i) => {
            const e = row.expected[i];
            const ok = e && Math.abs(p.width - e.width) <= 1 && Math.abs(p.height - e.height) <= 1;
            return ok ? null : { page: i + 1, actual: `${p.width}x${p.height}`, expected: e ? `${e.width}x${e.height}` : '?' };
          }).filter(Boolean);
          row.pageCountOk = info.pageCount === srcDoc.pageCount;
        }
      } catch (e) {
        row.harnessError = e.message.split('\n')[0];
      }
      row.events = { ...page.events, consoleErrors: [...page.events.consoleErrors], pageErrors: [...page.events.pageErrors], failedRequests: [...page.events.failedRequests] };
      results.push(row);
      console.log(JSON.stringify(row));
    }
  }
}
await (await import('node:fs/promises')).writeFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-resize/paper-results.json', JSON.stringify(results, null, 2));
await browser.close();
