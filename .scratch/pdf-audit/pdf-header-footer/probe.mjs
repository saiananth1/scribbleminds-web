import { launch, newPage, gotoApp, upload, runTool, readPdf, stampsOnPage, summarizeLog } from './lib.mjs';
import { CORPUS } from './lib.mjs';
import path from 'node:path';

const browser = await launch();
const { context, page } = await newPage(browser);
try {
  await gotoApp(page);
  const preview = await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
  console.log('preview', preview);
  const run = await runTool(page);
  console.log('run', { ok: run.ok, meta: run.meta, name: run.name });
  if (run.ok) {
    const pdf = await readPdf(run.bytes);
    console.log('pages', pdf.numPages, pdf.pages.map((p) => stampsOnPage(p, 'CONFIDENTIAL').length));
    console.log('sizes', pdf.pages.map((p) => `${p.width}x${p.height}`));
  }
  console.log(summarizeLog(page.__log));
} finally {
  await context.close();
  await browser.close();
}
