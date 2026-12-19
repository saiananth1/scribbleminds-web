import { readdir, writeFile } from 'node:fs/promises';
import { launch, newPage, loadTool, pickFile, runTool, downloadResult, analyzePdf, CORPUS, resetEvents } from './lib.mjs';

const browser = await launch();
const page = await newPage(browser);
const results = [];
const names = (await readdir(CORPUS)).filter((n) => n.endsWith('.pdf')).sort();

for (const name of names) {
  resetEvents(page);
  const path = `${CORPUS}/${name}`;
  const row = { name };
  try {
    await loadTool(page, '/pdf-tools/pdf-resize/');
    await pickFile(page, path);
    const run = await runTool(page, { timeout: name === 'sixty-pages.pdf' ? 120000 : 25000 });
    row.elapsedMs = run.elapsedMs;
    row.error = run.error;
    row.links = run.links;
    if (run.links.length) {
      const { filename, bytes } = await downloadResult(page);
      row.filename = filename;
      row.bytes = bytes.length;
      try {
        const info = await analyzePdf(bytes);
        row.output = info;
      } catch (e) {
        row.outputError = e.message;
      }
    }
  } catch (e) {
    row.harnessError = e.message.split('\n')[0];
  }
  row.events = { ...page.events, consoleErrors: [...page.events.consoleErrors], pageErrors: [...page.events.pageErrors], failedRequests: [...page.events.failedRequests] };
  results.push(row);
  console.log(JSON.stringify(row));
}
await writeFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-resize/corpus-results.json', JSON.stringify(results, null, 2));
await browser.close();
