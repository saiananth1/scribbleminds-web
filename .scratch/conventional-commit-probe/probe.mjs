// Probe for the conventional-commit builder.
// assemble() copies the slug branch in src/tools/suite/dev-suite.ts (lines
// 695-703) verbatim in behaviour:
//   const type = String(values.type || 'feat');
//   const scope = String(values.scope || '').trim();
//   const subject = String(values.subject || '').trim();
//   if (!subject) throw new Error('Enter a commit subject.');
//   const breaking = Boolean(values.breaking);
//   const header = `${type}${scope ? `(${scope})` : ''}${breaking ? '!' : ''}: ${subject}`;
//   return { text: header, format: 'code' };
// The registry entry (src/tools/suite/registry.ts, slug conventional-commit)
// defines the fields this probe feeds: type select (initial 'feat', values
// feat/fix/docs/style/refactor/perf/test/chore), scope text maxlength 40,
// subject text maxlength 120, breaking checkbox initial false. There is no
// body field, no footer field and no BREAKING CHANGE footer text in the code.
//
// Every expected string below was written by reading that branch and then
// checked against assemble(); a mismatch fails the probe. Cases the live
// controls cannot produce (empty type fallback, subject longer than the
// input's maxlength) are marked live:false and are NOT replayed in the
// Playwright spec; they document processor behaviour only.

import { writeFileSync } from 'node:fs';

function assemble(values) {
  const type = String(values.type || 'feat');
  const scope = String(values.scope || '').trim();
  const subject = String(values.subject || '').trim();
  if (!subject) throw new Error('Enter a commit subject.');
  const breaking = Boolean(values.breaking);
  const header = `${type}${scope ? `(${scope})` : ''}${breaking ? '!' : ''}: ${subject}`;
  return { text: header, format: 'code' };
}

const ERROR = 'Enter a commit subject.';

// name, input (field values in registry order), expected header (or null when
// the branch throws), live (replayable through the real controls?)
const rows = [
  // Every type in the select, each at least once.
  ['feat with scope', { type: 'feat', scope: 'api', subject: 'add token refresh', breaking: false },
    'feat(api): add token refresh', true],
  ['fix without scope', { type: 'fix', scope: '', subject: 'correct null check on empty cart', breaking: false },
    'fix: correct null check on empty cart', true],
  ['docs without scope', { type: 'docs', scope: '', subject: 'clarify local development setup', breaking: false },
    'docs: clarify local development setup', true],
  ['style with scope', { type: 'style', scope: 'format', subject: 'run formatter on checkout files', breaking: false },
    'style(format): run formatter on checkout files', true],
  ['refactor with scope', { type: 'refactor', scope: 'parser', subject: 'separate tokenization from validation', breaking: false },
    'refactor(parser): separate tokenization from validation', true],
  ['perf without scope', { type: 'perf', scope: '', subject: 'cache avatar lookups', breaking: false },
    'perf: cache avatar lookups', true],
  ['test with scope', { type: 'test', scope: 'checkout', subject: 'cover empty input behavior', breaking: false },
    'test(checkout): cover empty input behavior', true],
  ['chore breaking without scope', { type: 'chore', scope: '', subject: 'drop Node 14 support', breaking: true },
    'chore!: drop Node 14 support', true],
  // Breaking-change marker placement.
  ['feat with scope and breaking', { type: 'feat', scope: 'api', subject: 'send an email when an order ships', breaking: true },
    'feat(api)!: send an email when an order ships', true],
  ['fix breaking without scope', { type: 'fix', scope: '', subject: 'return 404 for unknown routes', breaking: true },
    'fix!: return 404 for unknown routes', true],
  ['feat without scope, not breaking', { type: 'feat', scope: '', subject: 'add dark mode toggle', breaking: false },
    'feat: add dark mode toggle', true],
  // Trimming and omitted-scope edges.
  ['padded scope and subject trimmed', { type: 'feat', scope: '  api  ', subject: '  add pagination  ', breaking: false },
    'feat(api): add pagination', true],
  ['whitespace-only scope omitted', { type: 'feat', scope: '   ', subject: 'add thing', breaking: false },
    'feat: add thing', true],
  ['scope with inner space kept verbatim', { type: 'feat', scope: 'my scope', subject: 'add thing', breaking: false },
    'feat(my scope): add thing', true],
  // Subject text is kept character for character after trimming its ends.
  ['subject trailing period kept', { type: 'feat', scope: '', subject: 'add thing.', breaking: false },
    'feat: add thing.', true],
  ['subject colon kept verbatim', { type: 'fix', scope: '', subject: 'handle edge: empty cart', breaking: false },
    'fix: handle edge: empty cart', true],
  // Refusal: an empty or whitespace-only subject.
  ['empty subject refused', { type: 'feat', scope: 'api', subject: '', breaking: false }, null, true],
  ['whitespace-only subject refused', { type: 'feat', scope: '', subject: '   ', breaking: true }, null, true],
  // Processor-only cases the controls cannot produce.
  ['missing type falls back to feat', { type: '', scope: '', subject: 'add thing', breaking: false },
    'feat: add thing', false],
  ['subject longer than input maxlength passes through processor',
    { type: 'feat', scope: '', subject: 'x'.repeat(130), breaking: false },
    `feat: ${'x'.repeat(130)}`, false],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = assemble(input).text;
  } catch (err) {
    error = err.message;
  }
  if (expected === null) {
    if (error !== ERROR) failures.push(`${name}: expected error ${JSON.stringify(ERROR)}, got ${JSON.stringify(error ?? actual)}`);
  } else if (error !== null || actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  cases.push({
    name,
    input,
    expected,
    error: expected === null ? ERROR : null,
    format: 'code',
    live,
  });
  console.log(`${name}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual ?? `ERROR: ${error}`)}`);
}

// Structural invariants read from the branch: one line, no trailing newline,
// no meta, no body/footer text ever appended.
const sample = assemble({ type: 'feat', scope: 'api', subject: 'add thing', breaking: true });
if (sample.text.includes('\n') || sample.text.endsWith('\n')) failures.push('header must be a single line without trailing newline');
if ('meta' in sample) failures.push('branch must return no meta');
if (sample.text !== 'feat(api)!: add thing') failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-suite.ts lines 695-703.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/conventional-commit/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
