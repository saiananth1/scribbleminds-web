// Probe for the github-url-parser tool.
// parse() copies the slug branch in src/tools/suite/dev-extras.ts (lines
// 487-509) verbatim in behaviour:
//   const raw = input.trim();
//   const m = /^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(.*))?$/.exec(raw);
//   if (!m) throw new Error('Enter a github.com repository, blob, or tree URL.');
//   const [, owner, repo, rest = ''] = m;
//   const parts = rest.split('/').filter(Boolean);
//   const kind = parts[0] === 'blob' ? 'file (blob)' : parts[0] === 'tree' ? 'tree'
//     : parts[0] === 'commit' ? 'commit' : 'repository root';
//   const branch = parts[1] ?? '';
//   const path = parts.slice(2).join('/');
//   rows: Field|Value header, Owner, Repository, Kind, Branch/ref (branch||'—'),
//   Path (path||'—'), Clone (HTTPS), Clone (SSH), ZIP archive
//   (refs/heads/${branch || 'main'}.zip), plus Raw file only when branch && path.
//   meta: `${owner}/${repo} — ${kind}.`
//   text: rows.slice(1).map(([k, v]) => `${k}: ${v}`).join('\n')
// The registry entry (src/tools/suite/registry.ts line 3944) defines one
// field: textarea id 'input', rows 7, no initial value. processDevExtras
// reads it as String(values.input || '') (line 95). Label resolves to
// 'Input text' via FIELD_LABELS_JELLY; action text is 'GitHub URL Parser'.
//
// Expected outputs below were derived by reading that branch, then checked
// against parse(); the tricky edges (branch with slashes, query/fragment
// kept in Path, issues/pull fall-through to 'repository root', ZIP default
// 'main', .git stripping) carry explicit spot assertions. The Playwright
// spec replays the emitted cases.json live cases against the real workbench.

import { writeFileSync } from 'node:fs';

function parse(input) {
  const raw = String(input || '').trim();
  const m = /^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(.*))?$/.exec(raw);
  if (!m) throw new Error('Enter a github.com repository, blob, or tree URL.');
  const [, owner, repo, rest = ''] = m;
  const parts = rest.split('/').filter(Boolean);
  const kind = parts[0] === 'blob' ? 'file (blob)' : parts[0] === 'tree' ? 'tree' : parts[0] === 'commit' ? 'commit' : 'repository root';
  const branch = parts[1] ?? '';
  const path = parts.slice(2).join('/');
  const rows = [
    ['Field', 'Value'],
    ['Owner', owner],
    ['Repository', repo],
    ['Kind', kind],
    ['Branch/ref', branch || '—'],
    ['Path', path || '—'],
    ['Clone (HTTPS)', `https://github.com/${owner}/${repo}.git`],
    ['Clone (SSH)', `git@github.com:${owner}/${repo}.git`],
    ['ZIP archive', `https://github.com/${owner}/${repo}/archive/refs/heads/${branch || 'main'}.zip`],
  ];
  if (branch && path) rows.push(['Raw file', `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`]);
  return { meta: `${owner}/${repo} — ${kind}.`, rows, text: rows.slice(1).map(([k, v]) => `${k}: ${v}`).join('\n') };
}

const ERROR = 'Enter a github.com repository, blob, or tree URL.';

// name, input URL, live (replayable through the real textarea?)
const rows = [
  ['repository root', 'https://github.com/octocat/Hello-World', true],
  ['repository root with trailing slash', 'https://github.com/octocat/Hello-World/', true],
  ['http repository root', 'http://github.com/octocat/Hello-World', true],
  ['repository with .git suffix', 'https://github.com/octocat/Hello-World.git', true],
  ['blob file on main', 'https://github.com/octocat/Hello-World/blob/main/README.md', true],
  ['blob file in nested folder', 'https://github.com/octocat/Hello-World/blob/main/src/app/index.ts', true],
  ['tree branch only', 'https://github.com/octocat/Hello-World/tree/main', true],
  ['tree folder', 'https://github.com/morluto/rea/tree/main/docs', true],
  ['commit SHA', 'https://github.com/octocat/Hello-World/commit/0123456789abcdef0123456789abcdef01234567', true],
  ['issues fall through to repository root', 'https://github.com/octocat/Hello-World/issues/42', true],
  ['pull falls through to repository root', 'https://github.com/octocat/Hello-World/pull/123', true],
  ['release tag falls through to repository root', 'https://github.com/octocat/Hello-World/releases/tag/v1.2.3', true],
  ['blob branch containing slashes takes first segment only', 'https://github.com/octocat/Hello-World/blob/feature/login/src/app.ts', true],
  ['blob with query and line fragment kept in path', 'https://github.com/octocat/Hello-World/blob/main/README.md?plain=1#L10', true],
  ['blob with trailing slash', 'https://github.com/octocat/Hello-World/blob/main/README.md/', true],
  ['blob branch only, no path', 'https://github.com/octocat/Hello-World/blob/main', true],
  ['padded input trimmed', '  https://github.com/octocat/Hello-World/tree/main/docs  ', true],
  ['non-github host refused', 'https://gitlab.com/octocat/Hello-World', true],
  ['www host refused', 'https://www.github.com/octocat/Hello-World', true],
  ['ssh form refused', 'git@github.com:octocat/Hello-World.git', true],
  ['owner only refused', 'https://github.com/octocat', true],
  ['empty input refused', '', true],
  ['repo name containing .git before a slash', 'https://github.com/octocat/my.git.repo/blob/main/README.md', true],
  ['capital Blob segment falls through', 'https://github.com/octocat/Hello-World/Blob/main/README.md', true],
  ['pull subpage still produces a Raw row', 'https://github.com/octocat/Hello-World/pull/123/files', true],
];

const failures = [];
const cases = [];

for (const [name, input, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = parse(input);
  } catch (err) {
    error = err.message;
  }
  cases.push({
    name,
    input: { input },
    expected: actual,
    error: actual ? null : error,
    live,
  });
  console.log(`${name}\n  input:  ${JSON.stringify(input)}\n  output: ${actual ? JSON.stringify(actual) : `ERROR: ${error}`}`);
}

// Spot assertions derived by reading dev-extras.ts lines 487-509.
function rowOf(name, label) {
  const entry = cases.find((c) => c.name === name);
  return entry?.expected?.rows.find(([k]) => k === label)?.[1];
}
function metaOf(name) {
  return cases.find((c) => c.name === name)?.expected?.meta;
}
function check(name, actual, expected) {
  if (actual !== expected) failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

check('root kind', rowOf('repository root', 'Kind'), 'repository root');
check('root branch dash', rowOf('repository root', 'Branch/ref'), '—');
check('root path dash', rowOf('repository root', 'Path'), '—');
check('root ZIP defaults to main', rowOf('repository root', 'ZIP archive'), 'https://github.com/octocat/Hello-World/archive/refs/heads/main.zip');
check('root has no Raw row', rowOf('repository root', 'Raw file'), undefined);
check('root meta', metaOf('repository root'), 'octocat/Hello-World — repository root.');
check('trailing slash same kind', rowOf('repository root with trailing slash', 'Kind'), 'repository root');
check('http same owner', rowOf('http repository root', 'Owner'), 'octocat');
check('.git stripped from repo', rowOf('repository with .git suffix', 'Repository'), 'Hello-World');
check('.git clone re-adds suffix', rowOf('repository with .git suffix', 'Clone (HTTPS)'), 'https://github.com/octocat/Hello-World.git');
check('internal .git in repo name kept whole', rowOf('repo name containing .git before a slash', 'Repository'), 'my.git.repo');
check('blob kind label', rowOf('blob file on main', 'Kind'), 'file (blob)');
check('blob branch', rowOf('blob file on main', 'Branch/ref'), 'main');
check('blob path', rowOf('blob file on main', 'Path'), 'README.md');
check('blob raw', rowOf('blob file on main', 'Raw file'), 'https://raw.githubusercontent.com/octocat/Hello-World/main/README.md');
check('blob meta', metaOf('blob file on main'), 'octocat/Hello-World — file (blob).');
check('nested path kept whole', rowOf('blob file in nested folder', 'Path'), 'src/app/index.ts');
check('tree branch only path dash', rowOf('tree branch only', 'Path'), '—');
check('tree branch only no raw', rowOf('tree branch only', 'Raw file'), undefined);
check('tree folder path', rowOf('tree folder', 'Path'), 'docs');
check('tree folder raw present beside directory', rowOf('tree folder', 'Raw file'), 'https://raw.githubusercontent.com/morluto/rea/main/docs');
check('commit kind', rowOf('commit SHA', 'Kind'), 'commit');
check('commit SHA in branch slot', rowOf('commit SHA', 'Branch/ref'), '0123456789abcdef0123456789abcdef01234567');
check('commit ZIP uses SHA as ref', rowOf('commit SHA', 'ZIP archive'), 'https://github.com/octocat/Hello-World/archive/refs/heads/0123456789abcdef0123456789abcdef01234567.zip');
check('issues kind fall-through', rowOf('issues fall through to repository root', 'Kind'), 'repository root');
check('issues number in branch slot', rowOf('issues fall through to repository root', 'Branch/ref'), '42');
check('pull number in branch slot', rowOf('pull falls through to repository root', 'Branch/ref'), '123');
check('release tag segments in branch/path slots', rowOf('release tag falls through to repository root', 'Path'), 'v1.2.3');
check('slash branch first segment only', rowOf('blob branch containing slashes takes first segment only', 'Branch/ref'), 'feature');
check('slash branch rest is path', rowOf('blob branch containing slashes takes first segment only', 'Path'), 'login/src/app.ts');
check('slash branch raw built from first segment', rowOf('blob branch containing slashes takes first segment only', 'Raw file'), 'https://raw.githubusercontent.com/octocat/Hello-World/feature/login/src/app.ts');
check('query and fragment stay in path', rowOf('blob with query and line fragment kept in path', 'Path'), 'README.md?plain=1#L10');
check('query carried into raw', rowOf('blob with query and line fragment kept in path', 'Raw file'), 'https://raw.githubusercontent.com/octocat/Hello-World/main/README.md?plain=1#L10');
check('blob trailing slash path clean', rowOf('blob with trailing slash', 'Path'), 'README.md');
check('blob branch only no raw', rowOf('blob branch only, no path', 'Raw file'), undefined);
check('padded input path', rowOf('padded input trimmed', 'Path'), 'docs');
check('capital Blob kind fall-through', rowOf('capital Blob segment falls through', 'Kind'), 'repository root');
check('pull subpage branch slot', rowOf('pull subpage still produces a Raw row', 'Branch/ref'), '123');
check('pull subpage raw row', rowOf('pull subpage still produces a Raw row', 'Raw file'), 'https://raw.githubusercontent.com/octocat/Hello-World/123/files');

for (const name of ['non-github host refused', 'www host refused', 'ssh form refused', 'owner only refused', 'empty input refused']) {
  const entry = cases.find((c) => c.name === name);
  if (entry.error !== ERROR) failures.push(`${name}: expected error ${JSON.stringify(ERROR)}, got ${JSON.stringify(entry.error ?? entry.expected)}`);
}

// Structural: text is exactly the rows below the header joined as "Key: Value".
for (const entry of cases) {
  if (!entry.expected) continue;
  const rebuilt = entry.expected.rows.slice(1).map(([k, v]) => `${k}: ${v}`).join('\n');
  if (rebuilt !== entry.expected.text) failures.push(`${entry.name}: text does not match rows`);
  if (entry.expected.rows[0][0] !== 'Field' || entry.expected.rows[0][1] !== 'Value') failures.push(`${entry.name}: header row must be Field/Value`);
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 487-509.`);

const fixturePath = new URL('../../tests/fixtures/examples/github-url-parser/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
