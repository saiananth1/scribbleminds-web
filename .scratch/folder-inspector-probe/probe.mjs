// Probe for folder-inspector (Folder Overview).
//
// Replicates verbatim the folder-inspector branch of
// src/tools/suite/files-extras.ts (formatBytes lines 4-8, no-files guard
// lines 156-158, branch lines 219-250), adapted only to synthetic
// { name, size, webkitRelativePath } objects in place of browser File
// objects. The branch reads only name, size and webkitRelativePath, so
// synthetic objects with those fields aggregate identically.
//
// Equivalence for the Playwright spec (tests/folder-inspector-landing.spec.ts):
// - Production input (registry.ts:4005 + WorkbenchWorkflow.astro:122-130)
//   is an ordinary multiple-file input: accept="*", multiple, and NO
//   webkitdirectory attribute. Verified below by reading those files.
// - Playwright-core (inspected in node_modules) refuses a directory path
//   unless input.webkitdirectory is true ("File input does not support
//   directories, pass individual files instead"), and buffer payloads are
//   turned into `new File(...)` objects whose webkitRelativePath is "".
//   Buffer names containing "/" therefore CANNOT reproduce folder paths:
//   the processor never reads "/" in name, only webkitRelativePath.
// - The spec therefore replays path cases by enabling webkitdirectory on
//   the test page's input instance only, then setInputFiles(treeDir), so
//   Chromium supplies real File objects with real webkitRelativePath values
//   ("project-tree/...") to the unmodified processor. The production input
//   is separately asserted to have webkitdirectory === false.
// - Worked-example folder/extension totals are all distinct, so the exact
//   rows are independent of Chromium's directory enumeration order; the
//   spec also asserts the sorted set of name/webkitRelativePath/size it
//   actually received.
// - Mixed path+root, empty-name, equal-total tie, single-in-folder,
//   boundary-formatting and odd-path cases are probe-only (no faithful
//   live delivery exists); the guide claims for them rest on this verbatim
//   replication plus the stable-sort behaviour already established for
//   sibling tools. They are labelled probe-only in cases.json via the
//   "live" field (absent = probe-only).
//
// Run: node .scratch/folder-inspector-probe/probe.mjs
//      node .scratch/folder-inspector-probe/probe.mjs --write-fixtures
// The --write-fixtures mode (run once) writes the worked-example tree
// under tests/fixtures/examples/folder-inspector/project-tree/ with the
// exact byte lengths in WORKED_TREE below. Contents are never read by
// the processor; a repeated byte stands in for any file body.

import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = path.join(root, 'tests/fixtures/examples/folder-inspector');
const treeDir = path.join(fixtureDir, 'project-tree');

// Worked-example tree: [path relative to project-tree, exact bytes].
// Distinct folder totals (7000/1500/800/400/200) and distinct extension
// totals (5000/2000/1400/1200/300) make row order enumeration-independent.
const WORKED_TREE = [
  ['docs/guide.txt', 1200],
  ['docs/notes.md', 300],
  ['photos/family.png', 2000],
  ['photos/holiday.jpg', 5000],
  ['readme.txt', 200],
  ['src/app.ts', 800],
  ['src/deep/util.ts', 400],
];

// --- Verbatim replication (files-extras.ts lines 4-8, 156-158, 219-250) ---
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function processFolderInspector(files) {
  if (!files.length) throw new Error('Choose at least one file first.');
  const rel = (f) => f.webkitRelativePath || '';
  const folders = new Map();
  const exts = new Map();
  let total = 0;
  let largest;
  for (const f of files) {
    total += f.size;
    if (!largest || f.size > largest.size) largest = f;
    const p = rel(f);
    const folder = p.includes('/') ? p.split('/').slice(0, -1).join('/') : '(root / no folder path)';
    const cur = folders.get(folder) ?? { count: 0, bytes: 0 };
    cur.count += 1;
    cur.bytes += f.size;
    folders.set(folder, cur);
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '(none)';
    const ecur = exts.get(ext) ?? { count: 0, bytes: 0 };
    ecur.count += 1;
    ecur.bytes += f.size;
    exts.set(ext, ecur);
  }
  const hasPaths = files.some((f) => rel(f).includes('/'));
  return {
    meta: `${files.length} file(s) · ${formatBytes(total)} total${largest ? ` · largest ${largest.name} (${formatBytes(largest.size)})` : ''}. ${hasPaths ? '' : 'Tip: choose files from a folder drop to see folder paths.'}`,
    rows: [
      ['Folder', 'Files', 'Size'],
      ...[...folders.entries()].sort((a, b) => b[1].bytes - a[1].bytes).map(([name, v]) => [name, String(v.count), formatBytes(v.bytes)]),
      ['— Extension breakdown —', '', ''],
      ...[...exts.entries()].sort((a, b) => b[1].bytes - a[1].bytes).map(([ext, v]) => [`*.${ext}`, String(v.count), formatBytes(v.bytes)]),
    ],
  };
}

// --- Static code checks (read-only evidence for the equivalence notes) ---
async function staticChecks() {
  const registry = await readFile(path.join(root, 'src/tools/suite/registry.ts'), 'utf8');
  const workflow = await readFile(path.join(root, 'src/components/WorkbenchWorkflow.astro'), 'utf8');
  const client = await readFile(path.join(root, 'src/tools/workbench-client.ts'), 'utf8');
  const extras = await readFile(path.join(root, 'src/tools/suite/files-extras.ts'), 'utf8');
  const checks = [
    ["registry folder-inspector field: multiple file, accept *",
      registry.includes("slug: 'folder-inspector'") && registry.includes("fields: [{ kind: 'file', id: 'file', accept: [\"*\"], multiple: true }], liveRun: false")],
    ['registry file label is Choose file(s)',
      registry.includes("file: 'Choose file(s)'")],
    ['workflow file input has no webkitdirectory attribute',
      !workflow.includes('webkitdirectory')],
    ['workflow drop hint for multiple is Or drop files here',
      workflow.includes("field.multiple ? 'Or drop files here'")],
    ['client drop spreads e.dataTransfer.files only (no entry traversal)',
      client.includes('[...e.dataTransfer.files]') && !client.includes('webkitGetAsEntry')],
    ['processor reads webkitRelativePath',
      extras.includes("(f as File & { webkitRelativePath?: string }).webkitRelativePath || ''")],
    ['processor tip verbatim present',
      extras.includes('Tip: choose files from a folder drop to see folder paths.')],
  ];
  // Playwright-core directory guard (installed version)
  try {
    const pw = await readFile(path.join(root, 'node_modules/playwright-core/lib/coreBundle.js'), 'utf8');
    checks.push(['playwright refuses directory path without webkitdirectory input',
      pw.includes('File input does not support directories, pass individual files instead')]);
  } catch {
    checks.push(['playwright-core not readable (skipped)', true]);
  }
  for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
}

// --- Fixture writing / reading ---
async function writeFixtures() {
  for (const [relName, size] of WORKED_TREE) {
    const dest = path.join(treeDir, relName);
    await mkdir(path.dirname(dest), { recursive: true });
    // .ts fixtures must be valid TypeScript: tests/tsconfig includes
    // ./**/*.ts, so fill them with a comment of the exact byte length.
    const body = relName.endsWith('.ts')
      ? Buffer.from(`//${'a'.repeat(size - 3)}\n`)
      : Buffer.alloc(size, 97);
    if (body.length !== size) throw new Error(`fixture ${relName}: generated ${body.length} bytes, spec ${size}`);
    await writeFile(dest, body);
  }
  console.log(`wrote ${WORKED_TREE.length} fixture files under ${treeDir}`);
}

async function readWorkedTree() {
  const found = [];
  async function walk(dir, prefix) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const relName = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(path.join(dir, e.name), relName);
      else if (e.isFile()) found.push(relName);
    }
  }
  await walk(treeDir, '');
  found.sort();
  const expected = WORKED_TREE.map(([n]) => n).sort();
  if (JSON.stringify(found) !== JSON.stringify(expected)) {
    throw new Error(`fixture tree mismatch: on disk ${JSON.stringify(found)} vs spec ${JSON.stringify(expected)}`);
  }
  const files = [];
  for (const [relName, size] of WORKED_TREE) {
    const actual = (await stat(path.join(treeDir, relName))).size;
    if (actual !== size) throw new Error(`fixture ${relName}: expected ${size} bytes, found ${actual}`);
  }
  for (const relName of found) {
    const size = (await stat(path.join(treeDir, relName))).size;
    files.push({ name: path.posix.basename(relName), size, webkitRelativePath: `project-tree/${relName}` });
  }
  return files;
}

// --- Cases ---
async function buildCases() {
  const worked = await readWorkedTree();
  const F = (name, size, webkitRelativePath = '') => ({ name, size, webkitRelativePath });
  const raw = [
    { name: 'worked example fixture set', live: 'directory', files: worked },
    {
      name: 'root files no folder path', live: 'buffers',
      files: [F('notes.txt', 400), F('holiday-photo.jpg', 3000), F('todo.txt', 100)],
    },
    {
      name: 'mixed paths and root files',
      files: [
        F('alpha.txt', 100, 'bundle/alpha.txt'),
        F('loose.csv', 50),
        F('deep.log', 1000, 'bundle/docs/deep.log'),
        F('beta.txt', 200, 'bundle/beta.txt'),
      ],
    },
    {
      name: 'odd names and extensions', live: 'buffers',
      files: [F('README', 10), F('archive.tar.gz', 20), F('.hidden', 30), F('trailing.', 40), F('UPPER.TXT', 50), F('lower.txt', 60)],
    },
    {
      // Synthetic only: a picker/directory File name is a basename and is
      // never empty. Included to pin the code path for ext === ''.
      name: 'empty name merges empty extension',
      files: [F('', 10), F('trailing.', 40), F('note.txt', 5, 'x/note.txt')],
    },
    {
      name: 'equal folder totals keep first-seen order',
      files: [F('a.txt', 100, 'one/a.txt'), F('b.txt', 100, 'two/b.txt')],
    },
    {
      name: 'equal folder totals reversed selection',
      files: [F('b.txt', 100, 'two/b.txt'), F('a.txt', 100, 'one/a.txt')],
    },
    {
      name: 'largest tie keeps first file', live: 'buffers',
      files: [F('first.bin', 256), F('second.bin', 256), F('third.txt', 256)],
    },
    {
      name: 'two empty files', live: 'buffers',
      files: [F('empty-a.txt', 0), F('empty-b.log', 0)],
    },
    { name: 'single file in folder', files: [F('only.txt', 42, 'solo/only.txt')] },
    { name: 'single root file', live: 'buffers', files: [F('only.txt', 42)] },
    {
      name: 'megabyte formatting', live: 'buffers',
      files: [F('huge.bin', 1048576), F('small.bin', 1024)],
    },
    {
      name: 'size formatting boundaries',
      files: [F('just-under.bin', 1048575), F('mega.bin', 1048576), F('huge.bin', 2147483648)],
    },
    {
      name: 'path shape edges',
      files: [
        F('a.txt', 10, 'top.txt'),
        F('b.txt', 20, '/lead.txt'),
        F('c.txt', 30, 'x//c.txt'),
        F('d.txt', 40, 'x\\d.txt'),
      ],
    },
  ];
  const cases = raw.map((entry) => {
    try {
      const out = processFolderInspector(entry.files);
      return { name: entry.name, ...(entry.live ? { live: entry.live } : {}), files: entry.files, meta: out.meta, rows: out.rows };
    } catch (err) {
      return { name: entry.name, files: entry.files, error: err.message };
    }
  });
  cases.push({ name: 'no files', files: [], error: (() => { try { processFolderInspector([]); return ''; } catch (e) { return e.message; } })() });
  return cases;
}

async function main() {
  await staticChecks();
  if (process.argv.includes('--write-fixtures')) await writeFixtures();
  const cases = await buildCases();
  await mkdir(fixtureDir, { recursive: true });
  await writeFile(path.join(fixtureDir, 'cases.json'), `${JSON.stringify({ cases }, null, 2)}\n`);
  for (const c of cases) {
    console.log(`\n=== ${c.name}${c.live ? ` [live: ${c.live}]` : ' [probe-only]'}`);
    for (const f of c.files) console.log(`  ${JSON.stringify(f.webkitRelativePath)}  ${f.name || '(empty name)'}  ${f.size} B`);
    if (c.error) console.log(`  ERROR ${JSON.stringify(c.error)}`);
    else {
      console.log(`  meta ${JSON.stringify(c.meta)}`);
      for (const row of c.rows) console.log(`  row  ${JSON.stringify(row)}`);
    }
  }
  console.log(`\nwrote ${cases.length} cases to tests/fixtures/examples/folder-inspector/cases.json`);
}

await main();
