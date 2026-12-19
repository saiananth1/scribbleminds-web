// Corpus audit for watermark-pdf on /app/watermark-pdf/: every corpus PDF,
// accepted files must produce a stamped copy with the same page count and the
// watermark on every page; rejected files must explain why. Console/network
// errors are captured per case.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  APP, BASE, CORPUS, DL, OUT, ensureDirs, launch, open, upload, waitForFileState,
  setText, run, downloadFirst, verifyWatermark,
} from './lib.mjs';

const CORPUS_FILES = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];
const EXPECTED_REJECT = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf']);

await ensureDirs();
const browser = await launch();
const rows = [];

for (const name of CORPUS_FILES) {
  const logs = [];
  const page = await open(browser, { logs });
  const row = { file: name, route: APP, logs };
  try {
    await upload(page, path.join(CORPUS, name));
    const state = await waitForFileState(page);
    Object.assign(row, { state });

    if (name === 'zero-byte.pdf' || state.workspaceHidden === true) {
      row.outcome = 'rejected-at-upload';
      row.message = state.error;
    } else {
      await setText(page, 'DRAFT');
      const outcome = await run(page);
      row.outcome = outcome.outcome;
      row.message = outcome.error || outcome.status;
      row.downloadNames = outcome.downloadNames;
      row.notes = outcome.notes;
      row.previewPages = state.previewPapers;
      row.inputPages = state.previewPapers;
      if (outcome.outcome === 'result') {
        const saved = await downloadFirst(page, path.join(DL, `corpus-${name.replace(/\.pdf$/, '')}-watermarked.pdf`));
        row.download = saved.suggested;
        const verification = await verifyWatermark({
          inputFile: path.join(CORPUS, name),
          outputFile: saved.path,
          text: 'DRAFT',
        });
        row.verification = { ok: verification.ok, problems: verification.problems, pages: verification.pages, inputPages: verification.inputPages };
      }
    }
    row.expected = EXPECTED_REJECT.has(name) ? 'reject' : 'accept';
    row.ok = row.expected === 'reject'
      ? row.outcome !== 'result' && Boolean(row.message) && !logs.length
      : row.outcome === 'result' && row.verification?.ok === true && !logs.length;
  } catch (error) {
    row.outcome = 'threw';
    row.message = error.message;
    row.ok = false;
  } finally {
    await page.close();
  }
  rows.push(row);
  console.log(`${row.ok ? 'OK  ' : 'FAIL'} ${name}: expected=${row.expected} outcome=${row.outcome} message=${(row.message ?? '').slice(0, 120)}${row.verification ? ` verify=${row.verification.ok ? 'ok' : JSON.stringify(row.verification.problems).slice(0, 300)}` : ''}${logs.length ? ` LOGS=${JSON.stringify(logs).slice(0, 300)}` : ''}`);
}

await browser.close();
await writeFile(path.join(OUT, 'corpus-report.json'), JSON.stringify(rows, null, 2));
console.log(`\nCORPUS: ${rows.filter((r) => r.ok).length}/${rows.length} ok`);
