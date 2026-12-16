// Probe replicating src/tools/suite/files-extras.ts verbatim:
// formatBytes lines 4-8, no-files guard line 156-158, file-size-analyzer
// branch lines 180-199. The branch reads only f.name and f.size, so
// synthetic File-like { name, size } objects are exactly equivalent to
// browser File objects for this aggregation (no content, hash or MIME
// is consulted). Worked-example sizes are taken from the real fixture
// files on disk via stat.
import { stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function analyze(files) {
  if (!files.length) throw new Error('Choose at least one file first.');
  const sorted = [...files].sort((a, b) => b.size - a.size);
  const total = files.reduce((s, f) => s + f.size, 0);
  const extTotals = new Map();
  for (const f of files) {
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '(none)';
    const cur = extTotals.get(ext) ?? { count: 0, bytes: 0 };
    cur.count += 1;
    cur.bytes += f.size;
    extTotals.set(ext, cur);
  }
  return {
    meta: `${files.length} file(s) · ${formatBytes(total)} total · largest ${sorted[0].name} (${formatBytes(sorted[0].size)}).`,
    rows: [
      ['File', 'Size', 'Share'],
      ...sorted.map((f) => [f.name, formatBytes(f.size), total ? `${((f.size / total) * 100).toFixed(1)}%` : '—']),
      ...[...extTotals.entries()].map(([ext, v]) => [`*.${ext} (${v.count} file(s))`, formatBytes(v.bytes), total ? `${((v.bytes / total) * 100).toFixed(1)}%` : '—']),
    ],
  };
}

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/file-size-analyzer/', import.meta.url));
const workedNames = ['notes.txt', 'holiday-photo.jpg', 'todo.txt', 'holiday-video.mp4'];
const workedFiles = [];
for (const name of workedNames) {
  const st = await stat(new URL(name, `file://${fixtureDir}/`).pathname);
  workedFiles.push({ name, size: st.size });
}

const fixedCases = [
  ['worked example fixture set', workedFiles],
  ['uppercase extensions merge', [
    { name: 'PHOTO.JPG', size: 100 },
    { name: 'doc.PDF', size: 600 },
    { name: 'portrait.jpg', size: 300 },
  ]],
  ['two empty files', [
    { name: 'empty-a.txt', size: 0 },
    { name: 'empty-b.log', size: 0 },
  ]],
  ['zero-byte beside nonzero', [
    { name: 'blank.txt', size: 0 },
    { name: 'full.txt', size: 1024 },
  ]],
  ['equal sizes keep selection order', [
    { name: 'first.txt', size: 256 },
    { name: 'second.txt', size: 256 },
    { name: 'third.txt', size: 256 },
  ]],
  ['equal sizes reversed selection', [
    { name: 'third.txt', size: 256 },
    { name: 'second.txt', size: 256 },
    { name: 'first.txt', size: 256 },
  ]],
  ['odd names and extensions', [
    { name: 'README', size: 10 },
    { name: 'archive.tar.gz', size: 20 },
    { name: '.hidden', size: 30 },
    { name: 'trailing.', size: 40 },
  ]],
  ['single file', [{ name: 'only.txt', size: 42 }]],
  ['megabyte formatting', [
    { name: 'huge.bin', size: 1048576 },
    { name: 'small.bin', size: 1024 },
  ]],
];

const cases = fixedCases.map(([name, files]) => {
  const out = analyze(files);
  // Determinism check: same input order must give identical output
  // (sort is applied by the code; ties are stable in JS engines).
  const again = analyze(files);
  if (JSON.stringify(out) !== JSON.stringify(again)) throw new Error(`nondeterministic: ${name}`);
  return { name, files, meta: out.meta, rows: out.rows };
});

let noFilesError = null;
try { analyze([]); } catch (e) { noFilesError = e.message; }
cases.push({ name: 'no files', files: [], error: noFilesError });

const boundaries = [0, 1, 1023, 1024, 1536, 1048575, 1048576, 1572864]
  .map((n) => [n, formatBytes(n)]);

await writeFile(
  new URL('cases.json', `file://${fixtureDir}/`),
  JSON.stringify({ cases }, null, 2) + '\n',
);

for (const c of cases) {
  console.log(`\n=== ${c.name} ===`);
  console.log('files:', c.files.map((f) => `${f.name} (${f.size})`).join(', ') || '(none)');
  if (c.error) { console.log('error:', c.error); continue; }
  console.log('meta:', c.meta);
  for (const row of c.rows) console.log(row.join(' | '));
}
console.log('\n=== formatBytes boundaries ===');
for (const [n, s] of boundaries) console.log(`${n} -> ${s}`);
console.log('\nworked fixture sizes:', workedFiles.map((f) => `${f.name}=${f.size}`).join(', '));
