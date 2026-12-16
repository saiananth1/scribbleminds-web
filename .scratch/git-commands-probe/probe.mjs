// Probe for the git-commands tool.
// Catalogue method: parsed programmatically from the GIT_COMMANDS literal
// in src/tools/suite/dev-extras.ts (lines 54-75) — every ['cmd', 'desc']
// pair between "const GIT_COMMANDS" and its closing "];" is extracted by
// regex and unescaped. No entry is hand-copied into this probe.
// lookup() replicates the slug branch in the same file (lines 424-432)
// and processDevExtras' input read (line 95) verbatim in behaviour:
//   const input = String(values.input || '');
//   const q = input.toLowerCase();            // NOTE: no trim()
//   const filtered = GIT_COMMANDS.filter(([c, d]) =>
//     !q || `${c} ${d}`.toLowerCase().includes(q));
//   return {
//     meta: `${filtered.length} command(s). Undo recipes: git restore <file> discards edits · git revert <sha> safely undoes a commit · git reset --soft HEAD~1 undoes the last commit but keeps changes staged.`,
//     rows: [['Command', 'What it does'], ...filtered],
//     text: filtered.map(([c, d]) => `${c}  — ${d}`).join('\n'),
//   };
// The registry entry (src/tools/suite/registry.ts line 3940, via
// makeJellyTool) defines one textarea field: id "input", rows 7, label
// "Input text" (FIELD_LABELS_JELLY), action "Git Command Reference",
// title "Git Command Reference". There is no category select and no
// second field. There is no throw in this branch: empty input returns
// all coded rows, an unknown query returns the header row only, and
// because the query is NOT trimmed, whitespace-only or padded text
// matches nothing (three spaces / leading spaces occur in no searched
// string), while a single space matches every row.
// Expected meta/rows per case below were hand-derived from the branch
// (entry indices into the parsed catalogue), then checked against
// lookup(); a mismatch fails the probe. The probe writes
// tests/fixtures/examples/git-commands/cases.json for the Playwright
// spec. External research (git-scm.com cheat sheet; a common-commands
// cheat sheet) was used only for context: both list everyday commands
// such as git clone, git pull, git push and git merge that are absent
// from the 20 coded entries, so the guide states the coded size and
// never claims completeness. No external text is copied.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sourcePath = new URL('../../src/tools/suite/dev-extras.ts', import.meta.url);
const source = readFileSync(sourcePath, 'utf8');
const blockMatch = source.match(/const GIT_COMMANDS: \[string, string\]\[\] = \[([\s\S]*?)\];/);
if (!blockMatch) {
  console.error('GIT_COMMANDS literal not found in dev-extras.ts');
  process.exit(1);
}
const pairRe = /\[\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\]/g;
const unescape = (s) => s.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const GIT_COMMANDS = [...blockMatch[1].matchAll(pairRe)].map((m) => [unescape(m[1]), unescape(m[2])]);
const PROBED_CATALOGUE_SIZE = GIT_COMMANDS.length;

const UNDO_SUFFIX =
  'Undo recipes: git restore <file> discards edits · git revert <sha> safely undoes a commit · git reset --soft HEAD~1 undoes the last commit but keeps changes staged.';

function lookup(input) {
  const q = String(input || '').toLowerCase();
  const filtered = GIT_COMMANDS.filter(([c, d]) => !q || `${c} ${d}`.toLowerCase().includes(q));
  return {
    meta: `${filtered.length} command(s). ${UNDO_SUFFIX}`,
    rows: [['Command', 'What it does'], ...filtered.map((r) => [...r])],
    text: filtered.map(([c, d]) => `${c}  — ${d}`).join('\n'),
  };
}

const H = ['Command', 'What it does'];
const metaFor = (n) => `${n} command(s). ${UNDO_SUFFIX}`;
// Entry indices into the parsed catalogue (source order):
//  0 git status                1 git add -p               2 git commit -m "..."
//  3 git commit --amend...     4 git switch -c feat/name  5 git checkout/restore <file>
//  6 git stash push -m "..."   7 git stash pop            8 git log --oneline -20
//  9 git diff HEAD~1          10 git blame <file>        11 git rebase -i HEAD~3
// 12 git cherry-pick <sha>    13 git revert <sha>        14 git reset --soft HEAD~1
// 15 git tag -a v1.0.0 -m "..." 16 git remote -v         17 git fetch --all --prune
// 18 git worktree list        19 git clean -nd
const pick = (...idx) => idx.map((i) => GIT_COMMANDS[i]);
const ALL = [...GIT_COMMANDS];

// name, input query, expected data rows (without header), live
const rows = [
  ['empty query returns full table', '', ALL, true],
  ['whitespace-only three spaces returns header only (no trim)', '   ', [], true],
  ['padded stash with surrounding spaces returns header only (no trim)', '  stash  ', [], true],
  ['single space matches every row', ' ', ALL, true],
  ['stash word finds push and pop', 'stash', pick(6, 7), true],
  ['uppercase STASH normalised', 'STASH', pick(6, 7), true],
  ['exact command git status', 'git status', pick(0), true],
  ['description word Shelve finds stash push', 'Shelve', pick(6), true],
  ['commit widens to command and description hits (incl. uncommitted)', 'commit', pick(2, 3, 6, 9, 11, 12, 13, 14), true],
  ['undo finds revert and reset rows', 'undo', pick(13, 14), true],
  ['HEAD~1 finds diff and reset rows', 'HEAD~1', pick(9, 14), true],
  ['branch finds switch row and branches wording in fetch row', 'branch', pick(4, 17), true],
  ['Restore capitalised finds restore wording rows', 'Restore', pick(5, 7), true],
  ['worktree single row', 'worktree', pick(18), true],
  ['cross-boundary git status Show matches', 'git status Show', pick(0), true],
  ['git prefix matches every row', 'git', ALL, true],
  ['common but uncoded clone finds nothing', 'clone', [], true],
  ['push finds only git stash push, not git push', 'push', pick(6), true],
  ['common but uncoded pull finds nothing', 'pull', [], true],
  ['common but uncoded merge finds nothing', 'merge', [], true],
  ['common but uncoded init finds nothing', 'init', [], true],
  ['unknown query returns header only', 'zzzz-not-real-cmd', [], true],
];

const failures = [];
const cases = [];
for (const [name, query, dataRows, live] of rows) {
  const actual = lookup(query);
  const expected = { meta: metaFor(dataRows.length), rows: [H, ...dataRows.map((r) => [...r])] };
  if (actual.meta !== expected.meta || JSON.stringify(actual.rows) !== JSON.stringify(expected.rows)) {
    failures.push({ name, query, expected, actual: { meta: actual.meta, rows: actual.rows } });
  }
  cases.push({
    name,
    input: { query },
    expected: { meta: actual.meta, rows: actual.rows },
    error: null,
    live,
  });
}

// Count every coded entry probed: the empty query must return the whole
// parsed catalogue in source order, and each entry's own command text
// must find its row.
let probedEntries = 0;
const emptyActual = lookup('');
if (emptyActual.rows.length - 1 === PROBED_CATALOGUE_SIZE) probedEntries = PROBED_CATALOGUE_SIZE;
for (const [c, d] of GIT_COMMANDS) {
  const hit = lookup(c);
  if (!hit.rows.some((r) => r[0] === c && r[1] === d)) {
    failures.push({ name: `entry probe ${c}`, expected: d, actual: hit });
  }
}

if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}

mkdirSync(new URL('../../tests/fixtures/examples/git-commands/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../../tests/fixtures/examples/git-commands/cases.json', import.meta.url),
  `${JSON.stringify({ cases }, null, 2)}\n`,
);
console.log(`Catalogue parsed from dev-extras.ts GIT_COMMANDS literal: ${PROBED_CATALOGUE_SIZE} entries`);
for (const [i, [c, d]] of GIT_COMMANDS.entries()) console.log(`  ${i}: ${c} — ${d}`);
console.log(`OK ${cases.length} cases; ${probedEntries} coded entries probed`);
for (const c of cases) console.log(`${c.name} :: query=${JSON.stringify(c.input.query)} :: ${c.expected.meta} :: rows=${c.expected.rows.length - 1}`);
