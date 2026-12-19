// Structural oddities: a 0-page PDF and a 0x0 page.
import { PDFDocument } from 'pdf-lib';
import { launch, newPage, gotoApp, upload, runTool, readPdf } from './lib.mjs';
import path from 'node:path';

const browser = await launch();
const { context, page } = await newPage(browser);
try {
  for (const [name, build] of [
    ['zero-pages.pdf', async () => (await PDFDocument.create()).save()],
    ['zero-size-page.pdf', async () => {
      const doc = await PDFDocument.create();
      doc.addPage([0, 0]);
      return doc.save();
    }],
  ]) {
    const bytes = await build();
    const file = path.join('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-header-footer', name);
    await (await import('node:fs/promises')).writeFile(file, bytes);
    await gotoApp(page);
    const preview = await upload(page, file);
    const run = preview.ok ? await runTool(page) : { ok: false, error: preview.error };
    let ver = null;
    if (run.ok) {
      try {
        const pdf = await readPdf(run.bytes);
        ver = { pages: pdf.numPages };
      } catch (error) {
        ver = { reopenError: String(error) };
      }
    }
    console.log(JSON.stringify({ name, preview, run: { ok: run.ok, error: run.error, meta: run.meta }, ver }));
  }
} finally {
  await context.close();
  await browser.close();
}
