import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { launch, newPage, loadTool, pickFile, setPaper, runTool, downloadResult, CORPUS } from './lib.mjs';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-resize/renders';
await mkdir(OUT, { recursive: true });

function render(sourcePath, pageIndex, name) {
  // sips only renders the first page, so split the page out first.
  const split = spawnSync('node', ['--input-type=module', '-e', `
    import { PDFDocument } from 'pdf-lib';
    import { readFile, writeFile } from 'node:fs/promises';
    const src = await PDFDocument.load(await readFile(${JSON.stringify(sourcePath)}), { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const [p] = await out.copyPages(src, [${pageIndex}]);
    out.addPage(p);
    await writeFile(${JSON.stringify(`${OUT}/${name}.pdf`)}, await out.save());
  `], { cwd: '/Users/sai/Documents/Scribbleminds', encoding: 'utf8' });
  if (split.status !== 0) console.log('split failed', split.stderr);
  const sips = spawnSync('sips', ['-s', 'format', 'png', `${OUT}/${name}.pdf`, '--out', `${OUT}/${name}.png`], { encoding: 'utf8' });
  if (sips.status !== 0) console.log('sips failed', sips.stderr);
  return `${OUT}/${name}.png`;
}

const browser = await launch();
const page = await newPage(browser);
await loadTool(page, '/pdf-tools/pdf-resize/');
await pickFile(page, `${CORPUS}/rotated.pdf`);
await setPaper(page, 'a4');
await runTool(page);
const { bytes } = await downloadResult(page);
await writeFile(`${OUT}/rotated-resized.pdf`, bytes);

await page.goto('about:blank');
await loadTool(page, '/pdf-tools/pdf-resize/');
await pickFile(page, `${CORPUS}/acroform.pdf`);
await setPaper(page, 'a4');
await runTool(page);
const form = await downloadResult(page);
await writeFile(`${OUT}/acroform-resized.pdf`, form.bytes);
await browser.close();

for (const i of [0, 1, 3]) {
  console.log('source page', i + 1, render(`${CORPUS}/rotated.pdf`, i, `rotated-src-p${i + 1}`));
  console.log('output page', i + 1, render(`${OUT}/rotated-resized.pdf`, i, `rotated-out-p${i + 1}`));
}
console.log('form source', render(`${CORPUS}/acroform.pdf`, 0, 'acroform-src'));
console.log('form output', render(`${OUT}/acroform-resized.pdf`, 0, 'acroform-out'));
