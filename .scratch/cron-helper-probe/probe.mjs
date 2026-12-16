// Probe for the cron-helper breakdown.
// explain() copies the slug branch in src/tools/suite/dev-suite.ts
// (cron-helper, lines 261-274) verbatim in behaviour, types stripped:
//   const expr = input.trim().split(/\s+/);
//   if (expr.length !== 5) throw new Error('Enter a 5-field cron expression (minute hour day month weekday).');
//   const labels = ['Minute (0-59)', 'Hour (0-23)', 'Day of Month (1-31)', 'Month (1-12)', 'Day of Week (0-6)'];
//   const describe = (field) =>
//     field === '*' ? 'Every' : field.startsWith('*/') ? `Every ${field.slice(2)}` : field;
//   return {
//     meta: `Cron expression: ${expr.join(' ')}`,
//     rows: [
//       ['Field', 'Expression', 'Meaning'],
//       ...expr.map((part, i) => [labels[i], part, describe(part)]),
//     ],
//   };
// with input derived as in processDevSuite: const input = String(values.input || '');
//
// The branch reads no clock: there is no Date.now(), no next-run list and no
// DOM/DOW combination anywhere in it. The injected `now` argument below is
// therefore accepted and deliberately unused; running every case at two
// different instants and requiring identical output proves that equivalence.
// Classic cron semantics from external references (ranges, lists, steps,
// JAN/MON names, L/W/#/? extensions, DOM/DOW OR when both day fields are
// restricted) are NOT implemented here: every token other than '*' and the
// '*/' prefix is echoed back unchanged as its own Meaning, and field values
// are never range-checked. Cases marked live:false document processor
// behaviour the single-line text field cannot replay (tab characters).

import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const ERROR_TEXT = 'Enter a 5-field cron expression (minute hour day month weekday).';
const LABELS = ['Minute (0-59)', 'Hour (0-23)', 'Day of Month (1-31)', 'Month (1-12)', 'Day of Week (0-6)'];

function explain(values, now) {
  void now; // Injected on purpose: the branch never reads the clock.
  const input = String(values.input || '');
  const expr = input.trim().split(/\s+/);
  if (expr.length !== 5) throw new Error(ERROR_TEXT);
  const describe = (field) =>
    field === '*' ? 'Every' : field.startsWith('*/') ? `Every ${field.slice(2)}` : field;
  return {
    meta: `Cron expression: ${expr.join(' ')}`,
    rows: [
      ['Field', 'Expression', 'Meaning'],
      ...expr.map((part, i) => [LABELS[i], part, describe(part)]),
    ],
  };
}

// name, field values, expected (null = branch throws), live (replayable
// through the real text field?)
const rows = [
  ['every 15 minutes', { input: '*/15 * * * *' },
    {
      meta: 'Cron expression: */15 * * * *',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '*/15', 'Every 15'],
        ['Hour (0-23)', '*', 'Every'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '*', 'Every'],
      ],
    }, true],
  ['weekday 9am', { input: '0 9 * * 1-5' },
    {
      meta: 'Cron expression: 0 9 * * 1-5',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0', '0'],
        ['Hour (0-23)', '9', '9'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '1-5', '1-5'],
      ],
    }, true],
  ['registry example business hours', { input: '*/15 9-18 * * 1-5' },
    {
      meta: 'Cron expression: */15 9-18 * * 1-5',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '*/15', 'Every 15'],
        ['Hour (0-23)', '9-18', '9-18'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '1-5', '1-5'],
      ],
    }, true],
  ['midnight daily', { input: '0 0 * * *' },
    {
      meta: 'Cron expression: 0 0 * * *',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0', '0'],
        ['Hour (0-23)', '0', '0'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '*', 'Every'],
      ],
    }, true],
  // Both day fields restricted: the branch lists them independently. It
  // computes no union and no intersection, because it computes no schedule
  // at all — classic DOM/DOW OR semantics never enter the output.
  ['dom and dow both restricted', { input: '30 4 1,15 * 5' },
    {
      meta: 'Cron expression: 30 4 1,15 * 5',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '30', '30'],
        ['Hour (0-23)', '4', '4'],
        ['Day of Month (1-31)', '1,15', '1,15'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '5', '5'],
      ],
    }, true],
  // Names are echoed, never expanded to numbers.
  ['month name echoed', { input: '0 0 * JAN *' },
    {
      meta: 'Cron expression: 0 0 * JAN *',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0', '0'],
        ['Hour (0-23)', '0', '0'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', 'JAN', 'JAN'],
        ['Day of Week (0-6)', '*', 'Every'],
      ],
    }, true],
  ['weekday name range echoed', { input: '0 9 * * MON-FRI' },
    {
      meta: 'Cron expression: 0 9 * * MON-FRI',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0', '0'],
        ['Hour (0-23)', '9', '9'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', 'MON-FRI', 'MON-FRI'],
      ],
    }, true],
  // Lists and range-steps are echoed; only a leading '*/' is reworded.
  ['list and range step echoed', { input: '0,30 9-17/2 * * *' },
    {
      meta: 'Cron expression: 0,30 9-17/2 * * *',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0,30', '0,30'],
        ['Hour (0-23)', '9-17/2', '9-17/2'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '*', 'Every'],
      ],
    }, true],
  // L / # / ? extensions are ordinary tokens to this branch.
  ['extensions echoed verbatim', { input: '0 0 L * 5L' },
    {
      meta: 'Cron expression: 0 0 L * 5L',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '0', '0'],
        ['Hour (0-23)', '0', '0'],
        ['Day of Month (1-31)', 'L', 'L'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '5L', '5L'],
      ],
    }, true],
  // No range validation: out-of-label values are explained, not refused.
  // (Day of Week is labelled 0-6 yet '7' is accepted untouched.)
  ['out of range values still explained', { input: '99 25 32 13 7' },
    {
      meta: 'Cron expression: 99 25 32 13 7',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '99', '99'],
        ['Hour (0-23)', '25', '25'],
        ['Day of Month (1-31)', '32', '32'],
        ['Month (1-12)', '13', '13'],
        ['Day of Week (0-6)', '7', '7'],
      ],
    }, true],
  // Surrounding and repeated spaces collapse in the meta line.
  ['extra spaces collapsed', { input: '  */15   9-18  * * 1-5  ' },
    {
      meta: 'Cron expression: */15 9-18 * * 1-5',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '*/15', 'Every 15'],
        ['Hour (0-23)', '9-18', '9-18'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '1-5', '1-5'],
      ],
    }, true],
  // A tab is whitespace to the split; the single-line field is not asked to
  // replay it.
  ['tab separated fields', { input: '*/15\t9-18 * * 1-5' },
    {
      meta: 'Cron expression: */15 9-18 * * 1-5',
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ['Minute (0-59)', '*/15', 'Every 15'],
        ['Hour (0-23)', '9-18', '9-18'],
        ['Day of Month (1-31)', '*', 'Every'],
        ['Month (1-12)', '*', 'Every'],
        ['Day of Week (0-6)', '1-5', '1-5'],
      ],
    }, false],
  // Refusals: anything that is not exactly five whitespace-separated fields.
  ['four fields refused', { input: '* * * *' }, null, true],
  ['six fields refused', { input: '* * * * * *' }, null, true],
  ['empty input refused', { input: '' }, null, true],
  ['whitespace only refused', { input: '   ' }, null, true],
  ['nickname refused', { input: '@daily' }, null, true],
];

const failures = [];
const cases = [];
const NOW_A = new Date('2026-05-20T12:00:00.000Z');
const NOW_B = new Date('2030-12-31T23:59:59.000Z');

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = explain(input, NOW_A);
  } catch (err) {
    error = err.message;
  }
  if (expected === null) {
    if (error !== ERROR_TEXT) failures.push(`${name}: expected error ${JSON.stringify(ERROR_TEXT)}, got ${JSON.stringify(error ?? actual)}`);
  } else if (error !== null || JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  // Clock equivalence: the same input at a different injected instant must
  // produce byte-identical output (or the identical refusal).
  let again = null;
  let againError = null;
  try {
    again = explain(input, NOW_B);
  } catch (err) {
    againError = err.message;
  }
  try {
    assert.deepEqual(again, actual);
    assert.equal(againError, error);
  } catch {
    failures.push(`${name}: output depends on the injected now — branch must ignore the clock`);
  }
  cases.push({ name, input, expected, error: expected === null ? ERROR_TEXT : null, live });
  console.log(`${name}\n  input:    ${JSON.stringify(input.input)}\n  meta:     ${JSON.stringify(actual?.meta ?? `ERROR: ${error}`)}${actual ? `\n  meanings: ${actual.rows.slice(1).map((r) => r[2]).join(' | ')}` : ''}`);
}

// Structural invariants read from the branch: meta + rows only. No text
// payload, no next-run timestamps, no clock-derived value of any kind.
const sample = explain({ input: '*/15 * * * *' }, NOW_A);
if ('text' in sample) failures.push('branch must return no text payload');
if (Object.keys(sample).sort().join(',') !== 'meta,rows') failures.push(`branch must return only meta and rows, got ${Object.keys(sample)}`);
if (sample.rows.length !== 6) failures.push(`rows must be header + 5 fields, got ${sample.rows.length}`);
if (JSON.stringify(sample).includes('2026')) failures.push('output must contain no clock-derived timestamp');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match expectations derived from dev-suite.ts cron-helper branch; outputs identical at ${NOW_A.toISOString()} and ${NOW_B.toISOString()} (branch reads no clock, so there are no next-run timestamps to freeze).`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/cron-helper/cases.json', import.meta.url);
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
