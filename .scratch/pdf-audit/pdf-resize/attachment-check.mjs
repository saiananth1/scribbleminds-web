import { launch, newPage, loadTool, pickFile, runTool, downloadResult, CORPUS } from './lib.mjs';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';

const countEmbedded = async (bytes) => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const names = doc.catalog.lookup(PDFName.of('Names'), PDFDict);
  if (!names) return 0;
  const embedded = names.lookup(PDFName.of('EmbeddedFiles'), PDFDict);
  if (!embedded) return 0;
  const arr = embedded.lookup(PDFName.of('Names'));
  return arr ? Math.floor(arr.size() / 2) : 0;
};
const src = await countEmbedded(await readFile(`${CORPUS}/attachment.pdf`));
const browser = await launch();
const page = await newPage(browser);
await loadTool(page, '/app/pdf-resize/');
await pickFile(page, `${CORPUS}/attachment.pdf`);
await runTool(page);
const att = await downloadResult(page);
const out = await countEmbedded(att.bytes);
console.log(JSON.stringify({ attachmentsSource: src, attachmentsOutput: out }));
await browser.close();
