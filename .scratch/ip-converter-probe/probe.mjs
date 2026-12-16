// Probe replicating the ip-converter branch of src/tools/suite/dev-suite.ts
// (lines 464-482) verbatim, to verify every claim in the landing guide:
//   const parts = input.trim().split('.').map(Number);
//   if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
//     throw new Error('Enter a valid IPv4 address (e.g. 192.168.1.1).');
//   }
//   const intVal = (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
//   const hex = parts.map((p) => p.toString(16).padStart(2, '0')).join('');
//   meta: `IPv4 ${parts.join('.')}`
//   rows: Dotted Decimal parts.join('.') | 32-bit Integer String(intVal)
//         Binary per-octet padStart(8,'0') joined '.'
//         Hexadecimal `0x${hex.toUpperCase()}` (0x + 8 uppercase digits)
//         IPv6-Mapped `::ffff:${hex.slice(0, 4)}:${hex.slice(4)}` (lowercase hex)
// There is NO bare-integer or hex input branch: detection is only
// trim -> split('.') -> Number() per segment. That is the
// description-vs-code gap (registry label promises "32-bit integer" input).
// Writes tests/fixtures/examples/ip-converter/cases.json with the exact
// outputs this replica produces; tests/ip-converter-landing.spec.ts replays
// those cases through the real controls.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ERROR = 'Enter a valid IPv4 address (e.g. 192.168.1.1).';

function convertIp(input) {
  const parts = input.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new Error(ERROR);
  }
  const intVal = (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
  const hex = parts.map((p) => p.toString(16).padStart(2, '0')).join('');
  return {
    meta: `IPv4 ${parts.join('.')}`,
    rows: [
      ['Format', 'Value'],
      ['Dotted Decimal', parts.join('.')],
      ['32-bit Integer', String(intVal)],
      ['Binary', parts.map((p) => p.toString(2).padStart(8, '0')).join('.')],
      ['Hexadecimal', `0x${hex.toUpperCase()}`],
      ['IPv6-Mapped', `::ffff:${hex.slice(0, 4)}:${hex.slice(4)}`],
    ],
  };
}

const validCases = [
  ['192.168.0.1 worked example', '192.168.0.1'],
  ['0.0.0.0 bottom of range', '0.0.0.0'],
  ['255.255.255.255 top of range', '255.255.255.255'],
  ['10.0.0.1 single-digit and zero octets', '10.0.0.1'],
  ['leading-zero octets read decimally', '192.168.000.001'],
  ['leading zero 010 is decimal 10 not octal 8', '010.0.0.1'],
  ['outer spaces trimmed', ' 192.168.0.1 '],
  ['space after a dot survives Number()', '192. 168.0.1'],
  ['empty segment reads as 0 via Number("")', '192.168..1'],
  ['trailing dot empty segment reads as 0', '192.168.0.'],
  ['hex-looking octet 0xc0 reads as 192 via Number()', '0xc0.168.0.1'],
  ['scientific octet 1e2 reads as 100 via Number()', '1e2.168.0.1'],
  ['plus-signed octet reads as 192 via Number()', '+192.168.0.1'],
];

const refusalCases = [
  ['bare integer for 192.168.0.1 rejected', '3232235521'],
  ['bare max integer rejected', '4294967295'],
  ['bare over-max integer rejected', '4294967296'],
  ['whole hex rejected', '0xC0A80001'],
  ['bare hex digits rejected', 'C0A80001'],
  ['octet 256 rejected', '256.168.0.1'],
  ['last octet 256 rejected', '192.168.0.256'],
  ['three octets rejected', '192.168.0'],
  ['five octets rejected', '192.168.0.1.1'],
  ['negative octet rejected', '-1.168.0.1'],
  ['negative bare integer rejected', '-1'],
  ['non-integer octet via exponent rejected', '192.168.0.1e-1'],
  ['empty input rejected', ''],
  ['spaces only rejected', '   '],
  ['CIDR suffix rejected', '192.168.0.1/24'],
  ['letters rejected', 'abc.def.ghi.jkl'],
];

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
const rowValue = (rows, label) => rows.find(([l]) => l === label)?.[1];

console.log('VALID CASES:');
for (const [name, input] of validCases) {
  const out = convertIp(input);
  console.log(`  ${name} ${JSON.stringify(input)} -> meta=${JSON.stringify(out.meta)}`);
  for (const row of out.rows) console.log('    ', JSON.stringify(row));
}

console.log('\nREFUSAL CASES (expect verbatim error):');
for (const [name, input] of refusalCases) {
  let msg = null;
  try { convertIp(input); } catch (e) { msg = e.message; }
  console.log(`  ${name} ${JSON.stringify(input)} ->`, JSON.stringify(msg));
  assert(msg === ERROR, `refusal ${name} throws verbatim error (got ${JSON.stringify(msg)})`);
}

// Hand arithmetic for the worked example: 192*2^24 + 168*2^16 + 0*2^8 + 1.
assert(192 * 2 ** 24 + 168 * 2 ** 16 + 0 * 2 ** 8 + 1 === 3232235521, 'hand arithmetic 192.168.0.1 = 3232235521');
assert(192 * 16777216 === 3221225472 && 168 * 65536 === 11010048, 'hand products 3221225472 + 11010048 + 1');

const main = convertIp('192.168.0.1');
assert(main.meta === 'IPv4 192.168.0.1', 'meta 192.168.0.1');
assert(rowValue(main.rows, 'Dotted Decimal') === '192.168.0.1', 'dotted 192.168.0.1');
assert(rowValue(main.rows, '32-bit Integer') === '3232235521', 'integer 3232235521');
assert(rowValue(main.rows, 'Binary') === '11000000.10101000.00000000.00000001', 'binary dotted padded');
assert(rowValue(main.rows, 'Binary').length === 35, 'binary is 32 bits + 3 dots');
assert(rowValue(main.rows, 'Hexadecimal') === '0xC0A80001', 'hex 0x uppercase 8 digits');
assert(rowValue(main.rows, 'IPv6-Mapped') === '::ffff:c0a8:0001', 'mapped lowercase hex groups');

const zero = convertIp('0.0.0.0');
assert(rowValue(zero.rows, '32-bit Integer') === '0', '0.0.0.0 integer 0');
assert(rowValue(zero.rows, 'Hexadecimal') === '0x00000000', '0.0.0.0 hex padded');
assert(rowValue(zero.rows, 'Binary') === '00000000.00000000.00000000.00000000', '0.0.0.0 binary padded');
assert(rowValue(zero.rows, 'IPv6-Mapped') === '::ffff:0000:0000', '0.0.0.0 mapped');

const max = convertIp('255.255.255.255');
assert(rowValue(max.rows, '32-bit Integer') === '4294967295', 'max integer 4294967295 (2^32-1)');
assert(rowValue(max.rows, 'Hexadecimal') === '0xFFFFFFFF', 'max hex');
assert(rowValue(max.rows, 'Binary') === '11111111.11111111.11111111.11111111', 'max binary');
assert(rowValue(max.rows, 'IPv6-Mapped') === '::ffff:ffff:ffff', 'max mapped');

const ten = convertIp('10.0.0.1');
assert(rowValue(ten.rows, '32-bit Integer') === '167772161', '10.0.0.1 integer');
assert(rowValue(ten.rows, 'Hexadecimal') === '0x0A000001', '10.0.0.1 hex keeps leading zero of first octet, uppercase A');
assert(rowValue(ten.rows, 'Binary') === '00001010.00000000.00000000.00000001', '10.0.0.1 binary');
assert(rowValue(ten.rows, 'IPv6-Mapped') === '::ffff:0a00:0001', '10.0.0.1 mapped lowercase');

// Round-trip claim check: the integer the tool prints cannot be fed back in.
assert(rowValue(main.rows, '32-bit Integer') === '3232235521', 'printed integer');
let roundTripMsg = null;
try { convertIp('3232235521'); } catch (e) { roundTripMsg = e.message; }
assert(roundTripMsg === ERROR, 'bare integer round trip is REFUSED by the code despite the field label');

// Number() quirks, asserted exactly as coded.
assert(JSON.stringify(convertIp('192.168.000.001').rows) === JSON.stringify(main.rows), 'leading zeros canonicalised decimally');
assert(rowValue(convertIp('010.0.0.1').rows, 'Dotted Decimal') === '10.0.0.1', '010 -> 10 decimal, not octal 8');
assert(JSON.stringify(convertIp(' 192.168.0.1 ').rows) === JSON.stringify(main.rows), 'outer trim');
assert(JSON.stringify(convertIp('192. 168.0.1').rows) === JSON.stringify(main.rows), 'inner space Number()');
assert(JSON.stringify(convertIp('192.168..1').rows) === JSON.stringify(main.rows), 'empty segment Number("") = 0');
assert(rowValue(convertIp('192.168.0.').rows, 'Dotted Decimal') === '192.168.0.0', 'trailing dot -> last octet 0');
assert(JSON.stringify(convertIp('0xc0.168.0.1').rows) === JSON.stringify(main.rows), '0xc0 octet via Number()');
assert(rowValue(convertIp('1e2.168.0.1').rows, 'Dotted Decimal') === '100.168.0.1', '1e2 octet via Number()');
assert(JSON.stringify(convertIp('+192.168.0.1').rows) === JSON.stringify(main.rows), 'plus octet via Number()');

console.log('\nAll assertions passed.');

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'ip-converter');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  cases: validCases.map(([name, input]) => {
    const out = convertIp(input);
    return { name, input, meta: out.meta, rows: out.rows };
  }),
  refusals: refusalCases.map(([name, input]) => ({ name, input, error: ERROR })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/ip-converter/cases.json');
