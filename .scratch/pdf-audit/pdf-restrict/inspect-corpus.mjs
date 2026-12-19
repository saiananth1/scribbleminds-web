import { run } from '@arshad-shah/qpdf-wasm';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
for (const name of names) {
  const bytes = new Uint8Array(await readFile(path.join(CORPUS, name)));
  const r = await run(['--json', '--json-key=encrypt', '--json-key=pages', 'input.pdf'], { 'input.pdf': bytes });
  let summary;
  try {
    const j = JSON.parse(r.stdout);
    summary = { exit: r.exitCode, encrypted: j.encrypt?.encrypted, userPw: j.encrypt?.userpasswordmatched, ownerPw: j.encrypt?.ownerpasswordmatched, pages: j.pages?.length };
  } catch {
    summary = { exit: r.exitCode, stderr: r.stderr.slice(0, 200) };
  }
  console.log(name, bytes.length, JSON.stringify(summary));
}
