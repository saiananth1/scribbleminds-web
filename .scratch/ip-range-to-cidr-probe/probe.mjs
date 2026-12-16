// Probe for the ip-range-to-cidr tool.
// convert() copies the slug branch in src/tools/suite/dev-extras.ts
// (ip-range-to-cidr at lines 633-647) verbatim, together with its two
// helpers at lines 13-21:
//   ipToInt: ip.trim().split('.').map(Number); throw
//     `Invalid IPv4 address: ${ip}` unless exactly 4 integer octets
//     in 0..255; return ((a << 24) >>> 0) + (b << 16) + (c << 8) + d.
//   intToIp: mask each octet back out with >>> shifts.
//   branch: parse String(values.start || '').trim() and
//     String(values.end || '').trim(); throw 'Enter both start and end
//     IPv4 addresses.' if either parse is non-finite (unreachable in
//     practice: ipToInt throws first for every invalid or empty text,
//     and returns a finite integer for every accepted one); swap the
//     pair when end < start; then, while start <= end, start maxSize
//     at 1 and double it while start % (maxSize * 2) === 0, the doubled
//     block still ends at or before end, and maxSize < 2 ** 31; emit
//     `${intToIp(start)}/${32 - Math.log2(maxSize)}` and advance start
//     by maxSize. Returns { meta: `${n} CIDR block(s) cover the range.`,
//     text: blocks.join('\n') } - one CIDR per line, ascending, no rows.
//
// The registry entry (src/tools/suite/registry.ts line 3955) defines
// two text fields, start then end, with no liveRun flag; makeJellyTool
// defaults liveRun to true (line 118). FIELD_LABELS_JELLY (line 77)
// labels them 'Start' and 'End'. WorkbenchWorkflow.astro line 30 lists
// 'ip-range-to-cidr': ['start', 'end'] as source fields, so both text
// boxes are primary (visible) on the landing stage.
//
// Hand derivations (independent of the code, then asserted):
// - Single: one address remains, so maxSize stays 1 -> /32.
// - Aligned /24: 192.168.1.0 is divisible by 256 and 256 addresses
//   remain (0..255), so one block -> 192.168.1.0/24.
// - Unaligned 192.168.1.10-192.168.1.20 (11 addresses):
//   .10 is even but not a multiple of 4 -> 2 addresses (.10-.11, /31);
//   .12 is a multiple of 4 but not 8 -> 4 (.12-.15, /30);
//   .16 is aligned to 16 but only 5 addresses remain (.16-.20), so the
//   largest power of two that fits is 4 (.16-.19, /30);
//   .20 alone remains -> /32. Sizes 2+4+4+1 = 11, in ascending order.
// - Crossing an octet, 192.168.1.250-192.168.2.5 (12 addresses):
//   .250/31 (2), .252/30 (4, .252-.255), 192.168.2.0/30 (4, .0-.3,
//   capped by the 6 remaining), 192.168.2.4/31 (2). 2+4+4+2 = 12.
// - Full range 0.0.0.0-255.255.255.255: 0 is divisible by every size,
//   but the doubling loop stops once maxSize reaches 2 ** 31, so the
//   prefix is 32 - 31 = 1. Two blocks: 0.0.0.0/1 then 128.0.0.0/1.
//   There is no 0.0.0.0/0 output - the cap in the code prevents /0.
// - Reversed (start 192.168.1.20, end 192.168.1.10): the pair is
//   swapped before the loop, so the output is identical to the
//   unaligned case above, ascending, with no note that it swapped.
// - Leading zeros: Number('010') is decimal 10, so 192.168.001.010
//   parses as 192.168.1.10 and prints without leading zeros.
// - Empty octet: split gives '', and Number('') is 0, so
//   192.168..10 parses as 192.168.0.10 (four parts, all in range).
// - Invalid octet 256, garbage 'not-an-ip', a 3-octet partial, a CIDR
//   suffix ('192.168.1.10/24' -> Number('10/24') is NaN), and empty
//   fields ('') all throw `Invalid IPv4 address: <trimmed text>`
//   from ipToInt before the finite check is ever reached. For empty
//   fields the message is 'Invalid IPv4 address: ' (nothing after
//   the colon and space).
//
// All cases are reachable from the two text boxes, so all are live.

import { mkdirSync, writeFileSync } from 'node:fs';

function ipToInt(ip) {
  const parts = ip.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) throw new Error(`Invalid IPv4 address: ${ip}`);
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function intToIp(n) {
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

function convert(values) {
  let start = ipToInt(String(values.start || '').trim());
  let end = ipToInt(String(values.end || '').trim());
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Enter both start and end IPv4 addresses.');
  if (end < start) [start, end] = [end, start];
  const out = [];
  while (start <= end) {
    let maxSize = 1;
    while (start % (maxSize * 2) === 0 && start + maxSize * 2 - 1 <= end && maxSize < 2 ** 31) maxSize *= 2;
    let prefix = 32 - Math.log2(maxSize);
    out.push(`${intToIp(start)}/${prefix}`);
    start += maxSize;
  }
  return { meta: `${out.length} CIDR block(s) cover the range.`, text: out.join('\n') };
}

const UNALIGNED = '192.168.1.10/31\n192.168.1.12/30\n192.168.1.16/30\n192.168.1.20/32';
const UNALIGNED_META = '4 CIDR block(s) cover the range.';

// name, values, expected text (null when it throws), expected meta, expected error, live
const rows = [
  ['single address gives one /32', { start: '203.0.113.7', end: '203.0.113.7' },
    '203.0.113.7/32', '1 CIDR block(s) cover the range.', null, true],
  ['aligned /24 range gives one /24', { start: '192.168.1.0', end: '192.168.1.255' },
    '192.168.1.0/24', '1 CIDR block(s) cover the range.', null, true],
  ['unaligned small range 192.168.1.10 to 192.168.1.20', { start: '192.168.1.10', end: '192.168.1.20' },
    UNALIGNED, UNALIGNED_META, null, true],
  ['range crossing an octet boundary 192.168.1.250 to 192.168.2.5', { start: '192.168.1.250', end: '192.168.2.5' },
    '192.168.1.250/31\n192.168.1.252/30\n192.168.2.0/30\n192.168.2.4/31',
    '4 CIDR block(s) cover the range.', null, true],
  ['full IPv4 range gives two /1 blocks not a /0', { start: '0.0.0.0', end: '255.255.255.255' },
    '0.0.0.0/1\n128.0.0.0/1', '2 CIDR block(s) cover the range.', null, true],
  ['reversed start and end are swapped', { start: '192.168.1.20', end: '192.168.1.10' },
    UNALIGNED, UNALIGNED_META, null, true],
  ['leading zeros are read as decimal', { start: '192.168.001.010', end: '192.168.001.020' },
    UNALIGNED, UNALIGNED_META, null, true],
  ['empty octet reads as zero', { start: '192.168..10', end: '192.168..20' },
    '192.168.0.10/31\n192.168.0.12/30\n192.168.0.16/30\n192.168.0.20/32',
    '4 CIDR block(s) cover the range.', null, true],
  ['invalid octet above 255', { start: '192.168.1.256', end: '192.168.1.20' },
    null, null, 'Invalid IPv4 address: 192.168.1.256', true],
  ['garbage text is refused', { start: 'not-an-ip', end: '192.168.1.20' },
    null, null, 'Invalid IPv4 address: not-an-ip', true],
  ['empty fields are refused', { start: '', end: '' },
    null, null, 'Invalid IPv4 address: ', true],
  ['partial address with three octets is refused', { start: '192.168.1', end: '192.168.1.20' },
    null, null, 'Invalid IPv4 address: 192.168.1', true],
  ['CIDR suffix in a field is refused', { start: '192.168.1.10/24', end: '192.168.1.20' },
    null, null, 'Invalid IPv4 address: 192.168.1.10/24', true],
];

const failures = [];
const cases = [];

for (const [name, values, expectedText, expectedMeta, expectedError, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = convert(values);
  } catch (err) {
    error = err.message;
  }
  if (expectedError !== null) {
    if (error !== expectedError) failures.push(`${name}: expected error ${JSON.stringify(expectedError)}, got ${JSON.stringify(error ?? actual)}`);
  } else if (error !== null) {
    failures.push(`${name}: branch threw ${JSON.stringify(error)}, expected success`);
  } else if (actual.text !== expectedText) {
    failures.push(`${name}: expected text ${JSON.stringify(expectedText)}, got ${JSON.stringify(actual.text)}`);
  } else if (actual.meta !== expectedMeta) {
    failures.push(`${name}: expected meta ${JSON.stringify(expectedMeta)}, got ${JSON.stringify(actual.meta)}`);
  }
  cases.push({ name, input: values, expected: expectedText, meta: expectedMeta, error: expectedError, live });
  console.log(`${name}\n  input:  ${JSON.stringify(values)}\n  output: ${JSON.stringify(actual?.text ?? `ERROR: ${error}`)}\n  meta:   ${JSON.stringify(actual?.meta ?? '')}`);
}

// Structural invariants read from the branch.
const unaligned = convert({ start: '192.168.1.10', end: '192.168.1.20' });
const sizes = unaligned.text.split('\n').map((b) => 2 ** (32 - Number(b.split('/')[1])));
if (sizes.reduce((a, b) => a + b, 0) !== 11) failures.push('unaligned block sizes must sum to 11 addresses (20 - 10 + 1)');
if (!unaligned.text.startsWith('192.168.1.10/') || !unaligned.text.endsWith('192.168.1.20/32')) failures.push('unaligned output must start at .10 and end at .20/32 in ascending order');

const full = convert({ start: '0.0.0.0', end: '255.255.255.255' });
if (full.text !== '0.0.0.0/1\n128.0.0.0/1') failures.push(`full range must give two /1 blocks (the 2 ** 31 cap blocks /0), got ${JSON.stringify(full.text)}`);
if (full.text.includes('/0')) failures.push('full range must not emit a /0 block');

const reversed = convert({ start: '192.168.1.20', end: '192.168.1.10' });
if (reversed.text !== unaligned.text || reversed.meta !== unaligned.meta) failures.push('reversed fields must be swapped to the identical ascending output');

const single = convert({ start: '203.0.113.7', end: '203.0.113.7' });
if (single.text !== '203.0.113.7/32') failures.push('start equal to end must give a single /32');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 13-21 and 633-647.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/ip-range-to-cidr/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/ip-range-to-cidr/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
