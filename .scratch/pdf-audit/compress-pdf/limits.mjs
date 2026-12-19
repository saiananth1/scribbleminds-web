import fs from 'node:fs';
import path from 'node:path';
import { OUT, compress, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const fixtures = path.join(OUT, 'fixtures');

// Exact 10 MB boundary and 10 MB + 1 byte, built by padding a valid PDF with a
// trailing comment after %%EOF (PDF readers ignore trailing bytes).
for (const [name, target] of [['exact-10mb.pdf', 10 * 1024 * 1024], ['over-10mb.pdf', 10 * 1024 * 1024 + 1]]) {
  const base = fs.readFileSync(path.join(fixtures, 'pages-101.pdf')).length ? fs.readFileSync('.scratch/pdf-edge-corpus/files/acroform.pdf') : null;
  const padding = target - base.length;
  const out = Buffer.concat([base, Buffer.from('\n%' + 'A'.repeat(padding - 3) + '\n')]);
  if (out.length !== target) throw new Error(`bad size ${out.length} != ${target}`);
  fs.writeFileSync(path.join(fixtures, name), out);
}

const cases = [
  ['text file (.txt)', path.join(fixtures, 'unicode.txt')],
  ['csv file', path.join(fixtures, 'wide-200.csv')],
  ['101 pages', path.join(fixtures, 'pages-101.pdf')],
  ['11 MB file', path.join(fixtures, 'oversize-11mb.pdf')],
  ['exactly 10 MB', path.join(fixtures, 'exact-10mb.pdf')],
  ['10 MB + 1 byte', path.join(fixtures, 'over-10mb.pdf')],
  ['long unicode filename', path.join(fixtures, '日本語のとても長いファイル名_書類_圧縮テスト_2026年12月19日_abcdefghijklmnopqrstuvwxyz_0123456789_さらに長い名前.pdf')],
];

const browser = await launch();
const report = [];
for (const [label, file] of cases) {
  const { page, logs } = await open(browser);
  const entry = { label, file: path.basename(file), bytes: fs.statSync(file).size };
  try {
    await selectFile(page, file);
    entry.settled = await settle(page, 60000);
    entry.before = await readUi(page);
    const runVisible = await page.locator('[data-run]').isVisible().catch(() => false);
    entry.runVisible = runVisible;
    if (runVisible && !entry.before.runDisabled) {
      const run = await compress(page, { level: 'basic', savePath: path.join(OUT, `limits-${label.replace(/[^a-z0-9]+/gi, '-')}.pdf`) });
      entry.result = run.ui;
      entry.download = run.download;
      if (run.download?.path) entry.outputBytes = fs.statSync(run.download.path).size;
    } else {
      entry.result = await readUi(page);
    }
    entry.screenshot = path.join(OUT, `limits-${label.replace(/[^a-z0-9]+/gi, '-')}.png`);
    await page.screenshot({ path: entry.screenshot, fullPage: true });
  } catch (error) {
    entry.harnessError = String(error);
  }
  entry.logs = logs;
  report.push(entry);
  console.log(JSON.stringify({ label, bytes: entry.bytes, runVisible: entry.runVisible, groupError: entry.result?.groupError, summary: entry.result?.summary, status: entry.result?.status, dl: entry.download?.suggestedFilename, outBytes: entry.outputBytes, logs }));
  await page.close();
}
await browser.close();
saveJson('limits-results.json', report);
