import { launch, newPage, loadTool, pickFile, setPaper, runTool, downloadResult, analyzePdf, CORPUS } from './lib.mjs';
import { PDFDocument, PDFName } from 'pdf-lib';

const browser = await launch();
const page = await newPage(browser);

// Rotation on the app route.
await loadTool(page, '/app/pdf-resize/');
await pickFile(page, `${CORPUS}/rotated.pdf`);
await setPaper(page, 'a4');
const run = await runTool(page);
const rotated = await downloadResult(page);
console.log('app-route rotated:', JSON.stringify(await analyzePdf(rotated.bytes)));

// Form fields on the app route.
await loadTool(page, '/app/pdf-resize/');
await pickFile(page, `${CORPUS}/acroform.pdf`);
const run2 = await runTool(page);
const form = await downloadResult(page);
console.log('app-route acroform:', JSON.stringify(await analyzePdf(form.bytes)));

// Attachments.
await loadTool(page, '/app/pdf-resize/');
await pickFile(page, `${CORPUS}/attachment.pdf`);
const run3 = await runTool(page);
const att = await downloadResult(page);
const countEmbedded = async (bytes) => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const names = doc.catalog.lookup(PDFName.of('Names'));
  const embedded = names && typeof names.lookup === 'function' ? names.lookup(PDFName.of('EmbeddedFiles'), undefined) : undefined;
  return embedded ? 1 : 0;
};
const src = await countEmbedded(await (await import('node:fs/promises')).readFile(`${CORPUS}/attachment.pdf`));
const out = await countEmbedded(att.bytes);
console.log('attachments source/output present:', src, out);
await browser.close();
