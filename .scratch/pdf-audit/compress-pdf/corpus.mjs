import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import { CORPUS, OUT, compress, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const files = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf',
  'protected.pdf',
];

async function pageCount(file) {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(file), { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

const browser = await launch();
const report = [];
for (const name of files) {
  const input = path.join(CORPUS, name);
  const { page, logs } = await open(browser);
  const entry = { file: name, inputBytes: fs.statSync(input).size, inputPages: await pageCount(input) };
  try {
    await selectFile(page, input);
    entry.settled = await settle(page);
    entry.before = await readUi(page);
    if (!entry.before.runDisabled) {
      const run = await compress(page, { level: 'basic', savePath: path.join(OUT, `out-basic-${name}`) });
      entry.result = run.ui;
      entry.download = run.download;
      if (run.download?.path && fs.existsSync(run.download.path)) {
        const out = run.download.path;
        entry.outputBytes = fs.statSync(out).size;
        entry.outputPages = await pageCount(out);
        entry.outputHeader = fs.readFileSync(out).subarray(0, 8).toString('latin1');
      }
    } else {
      entry.result = await readUi(page);
    }
    const shot = path.join(OUT, `corpus-${name.replace(/[^a-z0-9.-]/gi, '_')}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    entry.screenshot = shot;
  } catch (error) {
    entry.harnessError = String(error);
    await page.screenshot({ path: path.join(OUT, `corpus-ERROR-${name}.png`), fullPage: true }).catch(() => {});
  }
  entry.logs = logs;
  report.push(entry);
  console.log(JSON.stringify({ file: name, estimate: entry.before?.estimate, runDisabled: entry.before?.runDisabled, summary: entry.result?.summary, ready: entry.result?.readyText, dl: entry.download?.suggestedFilename, inBytes: entry.inputBytes, outBytes: entry.outputBytes, inPages: entry.inputPages, outPages: entry.outputPages, logs: logs.length }));
  await page.close();
}
await browser.close();
saveJson('corpus-results.json', report);
