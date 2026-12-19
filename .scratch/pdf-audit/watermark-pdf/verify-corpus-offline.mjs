// Re-verify already-downloaded corpus outputs offline (no browser) with the fixed checker.
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { CORPUS, DL, verifyWatermark } from './lib.mjs';

for (const entry of (await readdir(DL)).filter((f) => /^corpus-.*-watermarked\.pdf$/.test(f)).sort()) {
  const name = entry.replace(/^corpus-/, '').replace(/-watermarked\.pdf$/, '');
  const input = path.join(CORPUS, `${name}.pdf`);
  const result = await verifyWatermark({ inputFile: input, outputFile: path.join(DL, entry), text: 'DRAFT' });
  console.log(`${result.ok ? 'OK  ' : 'FAIL'} ${entry} pages=${result.pages}/${result.inputPages}${result.ok ? '' : ' ' + JSON.stringify(result.problems).slice(0, 500)}`);
}
