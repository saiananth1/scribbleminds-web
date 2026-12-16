// Probe for the git-branch-name generator.
// generate() copies the slug branch in src/tools/suite/dev-extras.ts
// (processDevExtras, slug === 'git-branch-name', lines 446-452) plus its
// toWords helper (lines 9-11) and the input binding at line 95 verbatim
// in behaviour:
//   const input = String(values.input || '');
//   function toWords(input) {
//     return input.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2')
//       .split(/[\s_\-./]+/).filter(Boolean);
//   }
//   const type = String(values.type || 'feat');
//   const ticket = String(values.ticket || '').trim()
//     .replace(/[^a-zA-Z0-9-]/g, '-').replace(/^-+|-+$/g, '');
//   const desc = toWords(String(values.description || input))
//     .map((w) => w.toLowerCase()).join('-')
//     .replace(/[^a-z0-9-]/g, '').slice(0, 50).replace(/-+$/g, '');
//   const name = [type, ticket, desc].filter(Boolean).join('/');
//   return { meta: 'Branch name generated.',
//            text: name || `${type}/unnamed-change` };
// The registry entry (src/tools/suite/registry.ts, slug git-branch-name)
// defines the fields this probe feeds, in order: type text (initial
// 'feat', no maxlength), ticket text (initial 'PROJ-123', no maxlength),
// description textarea rows 3 (no initial, no maxlength). There is no
// select for type, no 'input' field, no randomness, no suffix and no
// error branch. On screen Description is the primary field;
// Type and Ticket ID are secondary (see WorkbenchWorkflow).
//
// Every expected string below was written by reading that branch and then
// checked against generate(); a mismatch fails the probe. The one
// processor-only case (live:false — an empty description falling back to
// a values.input this page has no field for) documents processor
// behaviour only and is not replayed in the Playwright spec.

import { writeFileSync } from 'node:fs';

function toWords(input) {
  return input.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_\-./]+/).filter(Boolean);
}

function generate(values) {
  const input = String(values.input || '');
  const type = String(values.type || 'feat');
  const ticket = String(values.ticket || '').trim().replace(/[^a-zA-Z0-9-]/g, '-').replace(/^-+|-+$/g, '');
  const desc = toWords(String(values.description || input)).map((w) => w.toLowerCase()).join('-').replace(/[^a-z0-9-]/g, '').slice(0, 50).replace(/-+$/g, '');
  const name = [type, ticket, desc].filter(Boolean).join('/');
  return { meta: 'Branch name generated.', text: name || `${type}/unnamed-change` };
}

const META = 'Branch name generated.';

// name, input (field values in registry order, plus input for the
// processor-only fallback case), expected branch name, live (replayable
// through the real controls?)
const rows = [
  // Worked examples, and the basic segment combinations.
  ['feat with ticket and description',
    { type: 'feat', ticket: 'PROJ-123', description: 'Add token refresh to API client' },
    'feat/PROJ-123/add-token-refresh-to-api-client', true],
  ['fix without ticket',
    { type: 'fix', ticket: '', description: 'Correct null check on empty cart' },
    'fix/correct-null-check-on-empty-cart', true],
  ['feat with padded ticket and camelCase description',
    { type: 'feat', ticket: '  PROJ-789  ', description: 'refreshTokenOnExpiry' },
    'feat/PROJ-789/refresh-token-on-expiry', true],
  ['chore without ticket',
    { type: 'chore', ticket: '', description: 'Update dependencies and build scripts' },
    'chore/update-dependencies-and-build-scripts', true],
  // Description slug: punctuation inside a word is removed, not hyphenated.
  ['description punctuation removed not hyphenated',
    { type: 'fix', ticket: 'PROJ-456', description: 'Fix: login redirect loop!!' },
    'fix/PROJ-456/fix-login-redirect-loop', true],
  ['punctuation without space merges words',
    { type: 'feat', ticket: '', description: 'hello,world fix' },
    'feat/helloworld-fix', true],
  ['apostrophe removed from word',
    { type: 'feat', ticket: '', description: "don't break the build" },
    'feat/dont-break-the-build', true],
  // Separator runs in toWords: whitespace, underscore, hyphen, dot, slash.
  ['underscore dot slash hyphen are separators',
    { type: 'feat', ticket: '', description: 'user_profile/settings.page-two' },
    'feat/user-profile-settings-page-two', true],
  // Word finding: only a lower-case letter or digit before an upper-case
  // letter is a break, so upper-case runs stay fused.
  ['acronym fused after lowercase word',
    { type: 'fix', ticket: '', description: 'parseHTTPServer logs' },
    'fix/parse-httpserver-logs', true],
  ['digit before capital breaks',
    { type: 'feat', ticket: '', description: 'version2Update check' },
    'feat/version2-update-check', true],
  ['uppercase description lowercased in slug',
    { type: 'feat', ticket: '', description: 'ADD DARK MODE' },
    'feat/add-dark-mode', true],
  // Unicode: lowercasing is ASCII-preserving here, then every character
  // outside [a-z0-9-] is deleted (not replaced with a hyphen).
  ['accented letters deleted from slug',
    { type: 'feat', ticket: '', description: 'café résumé fix' },
    'feat/caf-rsum-fix', true],
  ['emoji-only word leaves double hyphen',
    { type: 'fix', ticket: '', description: 'fix 🚀 rocket launch' },
    'fix/fix--rocket-launch', true],
  ['punctuation-only leading word leaves leading hyphen in slug',
    { type: 'feat', ticket: 'PROJ-1', description: '!!! Add login' },
    'feat/PROJ-1/-add-login', true],
  // Ticket ID: case preserved, each disallowed character becomes '-',
  // runs are not collapsed, only leading/trailing hyphens are stripped.
  ['ticket punctuation each becomes hyphen doubles kept',
    { type: 'fix', ticket: 'PROJ!!123', description: 'Fix header bug' },
    'fix/PROJ--123/fix-header-bug', true],
  ['ticket leading and trailing hyphens stripped',
    { type: 'feat', ticket: '--PROJ-123--', description: 'Add login form' },
    'feat/PROJ-123/add-login-form', true],
  ['ticket spaces and underscores become hyphens',
    { type: 'chore', ticket: ' PROJ_123 x ', description: 'Bump build script' },
    'chore/PROJ-123-x/bump-build-script', true],
  ['ticket case preserved lowercase',
    { type: 'feat', ticket: 'proj-123', description: 'Add login' },
    'feat/proj-123/add-login', true],
  ['ticket unicode letter becomes hyphen',
    { type: 'feat', ticket: 'PROJé123', description: 'Add thing' },
    'feat/PROJ-123/add-thing', true],
  ['ticket only punctuation becomes empty and omitted',
    { type: 'fix', ticket: '!!!', description: 'Fix bug' },
    'fix/fix-bug', true],
  // Type: free text, used verbatim — no trim, no lowercasing, no cleaning.
  ['type case preserved verbatim',
    { type: 'Feature', ticket: '', description: 'Add login' },
    'Feature/add-login', true],
  ['type slash preserved verbatim',
    { type: 'feat/ui', ticket: '', description: 'Add login' },
    'feat/ui/add-login', true],
  ['type trailing space preserved verbatim',
    { type: 'feat ', ticket: '', description: 'Add login' },
    'feat /add-login', true],
  ['type spaces only passes through verbatim',
    { type: '   ', ticket: '', description: '' },
    '   ', true],
  // Empty segments are omitted; an empty type falls back to 'feat'.
  ['empty description keeps type and ticket only',
    { type: 'feat', ticket: 'PROJ-123', description: '' },
    'feat/PROJ-123', true],
  ['all fields empty gives feat only',
    { type: '', ticket: '', description: '' },
    'feat', true],
  ['empty type falls back to feat with ticket and description',
    { type: '', ticket: 'PROJ-123', description: 'Add thing' },
    'feat/PROJ-123/add-thing', true],
  ['separators-only description omitted',
    { type: 'feat', ticket: 'PROJ-123', description: '___ --- ... ///' },
    'feat/PROJ-123', true],
  ['whitespace-only description omitted',
    { type: 'fix', ticket: '', description: '   ' },
    'fix', true],
  // Slug length: sliced to 50 characters after cleaning, then any
  // trailing hyphens left by the cut are stripped. Type and ticket
  // have no length cap in the processor or the fields.
  ['long single-word description truncated to 50 characters',
    { type: 'feat', ticket: '', description: 'x'.repeat(60) },
    `feat/${'x'.repeat(50)}`, true],
  ['long description cut at hyphen position 50 strips trailing hyphen',
    { type: 'feat', ticket: '', description: `${'a'.repeat(49)} beta gamma` },
    `feat/${'a'.repeat(49)}`, true],
  ['long description cut mid-word at 50 characters',
    { type: 'feat', ticket: '', description: `${'a'.repeat(30)} ${'b'.repeat(30)}` },
    `feat/${'a'.repeat(30)}-${'b'.repeat(19)}`, true],
  // Processor-only: description empty falls back to values.input, for
  // which this tool has no on-screen field.
  ['empty description falls back to processor input',
    { type: 'feat', ticket: 'PROJ-9', description: '', input: 'Fallback Words Here' },
    'feat/PROJ-9/fallback-words-here', false],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let meta = null;
  try {
    const out = generate(input);
    actual = out.text;
    meta = out.meta;
  } catch (err) {
    failures.push(`${name}: unexpected throw ${err.message}`);
  }
  if (actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
  if (meta !== META) failures.push(`${name}: expected meta ${JSON.stringify(META)}, got ${JSON.stringify(meta)}`);
  cases.push({ name, input, expected, meta: META, error: null, format: 'plain', live });
  console.log(`${name}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual)}`);
}

// Structural invariants read from the branch: deterministic (no random
// suffix), single line, meta always the same sentence, and the
// `${type}/unnamed-change` fallback is unreachable for string field
// values because an empty type already falls back to 'feat' — an
// all-empty run yields 'feat', never 'feat/unnamed-change'.
const sample = generate({ type: 'feat', ticket: 'PROJ-123', description: 'Add thing' });
if (sample.text !== 'feat/PROJ-123/add-thing') failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);
if (generate({ type: '', ticket: '', description: '' }).text !== 'feat') {
  failures.push('all-empty run must yield feat (type fallback), not feat/unnamed-change');
}
if (generate({ type: 'feat', ticket: 'PROJ-123', description: 'Add thing' }).text !== sample.text) {
  failures.push('generation must be deterministic for identical inputs');
}
if (sample.text.includes('\n')) failures.push('branch name must be a single line');
if ('downloads' in sample) failures.push('branch must return no downloads');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 9-11 and 446-452.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/git-branch-name/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
