// Verbatim port of the ipv6-calculator branch in
// src/tools/suite/dev-extras.ts lines 649-707 (processDevExtras reads
// String(values.input || '') at line 95). Registry
// src/tools/suite/registry.ts line 3956: makeJellyTool, slug
// 'ipv6-calculator', action 'IPv6 Calculator', one textarea field
// `input` rows 7; jelly label map (registry.ts line 68) labels it
// "Input text".
//
// Hand-derived expectations (RFC 5952-style reasoning first, then the
// coded behaviour traced line by line where they part company):
// - ::1 -> seven zero groups + 1: expanded
//   0000:0000:0000:0000:0000:0000:0000:0001, compressed ::1, no slash
//   means /128, total 2^0 = 1.
// - 2001:0db8:0000:0000:0000:ff00:0042:8329 -> longest zero run is
//   groups 3-5 (three groups), so compressed 2001:db8::ff00:42:8329.
// - fe80::1ff:fe23:4567:890a -> written groups are fe80,1ff,fe23,4567,
//   890a (5), so :: stands for 8-5 = 3 zero groups; expanded
//   fe80:0000:0000:0000:01ff:fe23:4567:890a; recompressing gives the
//   same :: run (3 groups) -> fe80::1ff:fe23:4567:890a.
// - :: -> all eight groups zero; expanded is eight 0000 groups.
// - Loopback expanded input -> same outputs as ::1.
// - 2001:db8::1/64 -> expanded 2001:0db8:0000:0000:0000:0000:0000:0001,
//   compressed 2001:db8::1, host bits 64, total 2^64, network keeps the
//   first four groups and zeroes the rest. CODED NOTE: the Network
//   address row joins unpadded hex with ':' and never compresses, so
//   it reads 2001:db8:0:0:0:0:0:0/64, not 2001:db8::/64 (line 694).
// - Uppercase 2001:DB8::FF00:42:8329 -> whole input lowercased (line
//   652), so identical outputs to the full-form case above.
// - Tie 2001:db8:0:0:1:0:0:1 -> two zero runs of length 2; the scan
//   uses strict > (line 676), so the first run wins:
//   2001:db8::1:0:0:1 (RFC 5952 agrees).
// - Single zero 2001:db8:0:1:1:1:1:1 -> RFC 5952 canonical form keeps
//   the lone 0 (2001:db8:0:1:1:1:1:1), BUT the code only replaces a
//   run when bestLen >= 2 (line 679) and otherwise leaves
//   compressed = expanded (line 678), so the Compressed row is the
//   padded 2001:0db8:0000:0001:0001:0001:0001:0001. Asserted as coded.
// - Mid-group prefix 2001:db8:abcd:1234::1/56 -> /56 keeps 3 groups
//   plus the top 8 bits of group 4: 0x1234 & 0xff00 = 0x1200, rest 0;
//   host bits 72, total 2^72 = 4722366482869645213696; longest zero
//   run is groups 5-7 (three) -> 2001:db8:abcd:1234::1.
// - Prefix /129 -> NOT an error: line 685 clamps p into 0..128, so
//   /129 behaves exactly as /128. Asserted as coded.
// - Two :: 2001:db8::1::2 -> NOT an error either: split('::') keeps
//   only [left, right] (line 655), so everything after the second ::
//   is silently dropped and the rows equal those for 2001:db8::1.
//   Asserted as coded (a divergence to flag, not a feature to sell).
// - IPv4-embedded ::ffff:192.0.2.1 -> NOT parsed as IPv4: the last
//   colon-part is '192.0.2.1' and parseInt(...,16) stops at the first
//   dot, giving 0x192 = 402 (padded 0192), so Compressed reads
//   ::ffff:192. The true hex tail for 192.0.2.1 would be c000:0201.
//   Asserted as coded.
// - Zone id fe80::1ff:fe23:4567:890a%eth0 -> parseInt stops at '%',
//   giving 0x890a, so the rows equal the zoneless case. Asserted.
// - Invalids: no-:: inputs must have exactly 8 parts (line 663) ->
//   "Enter a valid IPv6 address or CIDR (e.g. 2001:db8::1/64)."; a ::
//   input with missing < 0 (line 659) -> "Invalid IPv6 address.";
//   a group that is NaN or outside 0..0xffff (line 666) ->
//   "Invalid IPv6 group.".
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ---- verbatim port (dev-extras.ts lines 650-707) ----
function ipv6Calculator(input) {
  const rawAddr = input.trim().split('/')[0];
  const prefix = input.includes('/') ? Number(input.split('/')[1]) : 128;
  const groups = rawAddr.toLowerCase();
  let full;
  if (groups.includes('::')) {
    const [left, right] = groups.split('::');
    const leftParts = left ? left.split(':') : [];
    const rightParts = right ? right.split(':') : [];
    const missing = 8 - leftParts.length - rightParts.length;
    if (missing < 0) throw new Error('Invalid IPv6 address.');
    full = [...leftParts, ...Array(missing).fill('0'), ...rightParts].map((g) => parseInt(g || '0', 16));
  } else {
    const parts = groups.split(':');
    if (parts.length !== 8) throw new Error('Enter a valid IPv6 address or CIDR (e.g. 2001:db8::1/64).');
    full = parts.map((g) => parseInt(g, 16));
  }
  if (full.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) throw new Error('Invalid IPv6 group.');
  const expanded = full.map((g) => g.toString(16).padStart(4, '0')).join(':');
  // compress longest zero run (>=2 groups)
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  const ext = [...full, -1];
  for (let i = 0; i < ext.length; i += 1) {
    if (ext[i] === 0) { if (curStart < 0) { curStart = i; curLen = 1; } else curLen += 1; }
    else { if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; } curStart = -1; curLen = 0; }
  }
  let compressed = expanded;
  if (bestLen >= 2 && bestStart >= 0) {
    const left = full.slice(0, bestStart).map((g) => g.toString(16)).join(':');
    const right = full.slice(bestStart + bestLen).map((g) => g.toString(16)).join(':');
    compressed = `${left}::${right}`.replace(/:{3,}/g, '::');
    if (compressed === ':') compressed = '::';
  }
  const p = Math.max(0, Math.min(128, Number.isFinite(prefix) ? prefix : 128));
  const hostBits = 128 - p;
  const networkGroups = full.map((g, i) => {
    const bitsLeft = p - i * 16;
    if (bitsLeft >= 16) return g;
    if (bitsLeft <= 0) return 0;
    const mask = (0xffff << (16 - bitsLeft)) & 0xffff;
    return g & mask;
  });
  const network = networkGroups.map((g) => g.toString(16)).join(':');
  return {
    meta: `${compressed}/${p} · ${hostBits >= 53 ? `${(2n ** BigInt(hostBits)).toString()} addresses` : `${2 ** hostBits} addresses`}`,
    rows: [
      ['Property', 'Value'],
      ['Expanded', expanded],
      ['Compressed', compressed],
      ['Prefix length', `/${p}`],
      ['Network address', `${network}/${p}`],
      ['Host bits', String(hostBits)],
      ['Total addresses', hostBits >= 53 ? (2n ** BigInt(hostBits)).toString() : String(2 ** hostBits)],
      ['Groups', full.join(' · ')],
    ],
  };
}
// ---- end verbatim port ----

const INVALID_SHAPE = 'Enter a valid IPv6 address or CIDR (e.g. 2001:db8::1/64).';
const INVALID_ADDRESS = 'Invalid IPv6 address.';
const INVALID_GROUP = 'Invalid IPv6 group.';

// Hand-derived expected object; `groups` is the decimal Groups row.
function hand(meta, expanded, compressed, prefixLen, network, hostBits, total, groups) {
  return {
    meta,
    rows: [
      ['Property', 'Value'],
      ['Expanded', expanded],
      ['Compressed', compressed],
      ['Prefix length', prefixLen],
      ['Network address', network],
      ['Host bits', hostBits],
      ['Total addresses', total],
      ['Groups', groups],
    ],
  };
}

const specs = [
  [
    'loopback ::1',
    '::1',
    hand(
      '::1/128 · 1 addresses',
      '0000:0000:0000:0000:0000:0000:0000:0001',
      '::1',
      '/128',
      '0:0:0:0:0:0:0:1/128',
      '0',
      '1',
      '0 · 0 · 0 · 0 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    'full eight-group form 2001:0db8:0000:0000:0000:ff00:0042:8329',
    '2001:0db8:0000:0000:0000:ff00:0042:8329',
    hand(
      '2001:db8::ff00:42:8329/128 · 1 addresses',
      '2001:0db8:0000:0000:0000:ff00:0042:8329',
      '2001:db8::ff00:42:8329',
      '/128',
      '2001:db8:0:0:0:ff00:42:8329/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 0 · 0 · 65280 · 66 · 33577',
    ),
  ],
  [
    'link-local fe80::1ff:fe23:4567:890a',
    'fe80::1ff:fe23:4567:890a',
    hand(
      'fe80::1ff:fe23:4567:890a/128 · 1 addresses',
      'fe80:0000:0000:0000:01ff:fe23:4567:890a',
      'fe80::1ff:fe23:4567:890a',
      '/128',
      'fe80:0:0:0:1ff:fe23:4567:890a/128',
      '0',
      '1',
      '65152 · 0 · 0 · 0 · 511 · 65059 · 17767 · 35082',
    ),
  ],
  [
    'all zeros ::',
    '::',
    hand(
      '::/128 · 1 addresses',
      '0000:0000:0000:0000:0000:0000:0000:0000',
      '::',
      '/128',
      '0:0:0:0:0:0:0:0/128',
      '0',
      '1',
      '0 · 0 · 0 · 0 · 0 · 0 · 0 · 0',
    ),
  ],
  [
    'loopback expanded 0000:0000:0000:0000:0000:0000:0000:0001',
    '0000:0000:0000:0000:0000:0000:0000:0001',
    hand(
      '::1/128 · 1 addresses',
      '0000:0000:0000:0000:0000:0000:0000:0001',
      '::1',
      '/128',
      '0:0:0:0:0:0:0:1/128',
      '0',
      '1',
      '0 · 0 · 0 · 0 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    'prefix input 2001:db8::1/64',
    '2001:db8::1/64',
    hand(
      '2001:db8::1/64 · 18446744073709551616 addresses',
      '2001:0db8:0000:0000:0000:0000:0000:0001',
      '2001:db8::1',
      '/64',
      '2001:db8:0:0:0:0:0:0/64',
      '64',
      '18446744073709551616',
      '8193 · 3512 · 0 · 0 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    'uppercase input 2001:DB8::FF00:42:8329',
    '2001:DB8::FF00:42:8329',
    hand(
      '2001:db8::ff00:42:8329/128 · 1 addresses',
      '2001:0db8:0000:0000:0000:ff00:0042:8329',
      '2001:db8::ff00:42:8329',
      '/128',
      '2001:db8:0:0:0:ff00:42:8329/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 0 · 0 · 65280 · 66 · 33577',
    ),
  ],
  [
    'tie zero runs 2001:db8:0:0:1:0:0:1',
    '2001:db8:0:0:1:0:0:1',
    hand(
      '2001:db8::1:0:0:1/128 · 1 addresses',
      '2001:0db8:0000:0000:0001:0000:0000:0001',
      '2001:db8::1:0:0:1',
      '/128',
      '2001:db8:0:0:1:0:0:1/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 0 · 1 · 0 · 0 · 1',
    ),
  ],
  [
    // CODED divergence from RFC 5952: no run >= 2, so Compressed = Expanded.
    'single zero group 2001:db8:0:1:1:1:1:1 (compressed row repeats expanded)',
    '2001:db8:0:1:1:1:1:1',
    hand(
      '2001:0db8:0000:0001:0001:0001:0001:0001/128 · 1 addresses',
      '2001:0db8:0000:0001:0001:0001:0001:0001',
      '2001:0db8:0000:0001:0001:0001:0001:0001',
      '/128',
      '2001:db8:0:1:1:1:1:1/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 1 · 1 · 1 · 1 · 1',
    ),
  ],
  [
    'prefix ending mid-group 2001:db8:abcd:1234::1/56',
    '2001:db8:abcd:1234::1/56',
    hand(
      '2001:db8:abcd:1234::1/56 · 4722366482869645213696 addresses',
      '2001:0db8:abcd:1234:0000:0000:0000:0001',
      '2001:db8:abcd:1234::1',
      '/56',
      '2001:db8:abcd:1200:0:0:0:0/56',
      '72',
      '4722366482869645213696',
      '8193 · 3512 · 43981 · 4660 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    // CODED: prefix clamped to 128, never refused (line 685).
    'prefix above 128 clamped 2001:db8::1/129',
    '2001:db8::1/129',
    hand(
      '2001:db8::1/128 · 1 addresses',
      '2001:0db8:0000:0000:0000:0000:0000:0001',
      '2001:db8::1',
      '/128',
      '2001:db8:0:0:0:0:0:1/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 0 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    // CODED divergence: second :: and everything after it dropped (line 655).
    'two :: silently truncated 2001:db8::1::2',
    '2001:db8::1::2',
    hand(
      '2001:db8::1/128 · 1 addresses',
      '2001:0db8:0000:0000:0000:0000:0000:0001',
      '2001:db8::1',
      '/128',
      '2001:db8:0:0:0:0:0:1/128',
      '0',
      '1',
      '8193 · 3512 · 0 · 0 · 0 · 0 · 0 · 1',
    ),
  ],
  [
    // CODED divergence: dotted tail truncated by parseInt at the first dot.
    'ipv4-embedded tail truncated ::ffff:192.0.2.1',
    '::ffff:192.0.2.1',
    hand(
      '::ffff:192/128 · 1 addresses',
      '0000:0000:0000:0000:0000:0000:ffff:0192',
      '::ffff:192',
      '/128',
      '0:0:0:0:0:0:ffff:192/128',
      '0',
      '1',
      '0 · 0 · 0 · 0 · 0 · 0 · 65535 · 402',
    ),
  ],
  [
    // CODED: parseInt stops at '%', so the zone suffix is dropped.
    'zone id ignored fe80::1ff:fe23:4567:890a%eth0',
    'fe80::1ff:fe23:4567:890a%eth0',
    hand(
      'fe80::1ff:fe23:4567:890a/128 · 1 addresses',
      'fe80:0000:0000:0000:01ff:fe23:4567:890a',
      'fe80::1ff:fe23:4567:890a',
      '/128',
      'fe80:0:0:0:1ff:fe23:4567:890a/128',
      '0',
      '1',
      '65152 · 0 · 0 · 0 · 511 · 65059 · 17767 · 35082',
    ),
  ],
  ['empty input refused', '', INVALID_SHAPE],
  ['too few groups without :: 2001:db8:1:2:3', '2001:db8:1:2:3', INVALID_SHAPE],
  ['too many groups without :: 2001:db8:1:2:3:4:5:6:7', '2001:db8:1:2:3:4:5:6:7', INVALID_SHAPE],
  ['too many groups with :: 2001:db8:1:2:3:4:5:6:7::1', '2001:db8:1:2:3:4:5:6:7::1', INVALID_ADDRESS],
  ['group above ffff 2001:db8::10000', '2001:db8::10000', INVALID_GROUP],
  ['non-hex group 2001:db8::gggg', '2001:db8::gggg', INVALID_GROUP],
];

const cases = specs.map(([name, input, handExpected]) => {
  try {
    const actual = ipv6Calculator(input);
    assert.equal(typeof handExpected, 'object', `${name}: expected failure, hand-derived as success`);
    assert.deepEqual(actual, handExpected, `${name}: probe output differs from hand-derived expectation`);
    console.log(`${name}: meta=${JSON.stringify(actual.meta)} rows=${JSON.stringify(actual.rows)}`);
    return { name, input, expected: actual, error: null, live: true };
  } catch (err) {
    if (err instanceof assert.AssertionError) throw err;
    assert.equal(typeof handExpected, 'string', `${name}: expected success, hand-derived as error`);
    assert.equal(err.message, handExpected, `${name}: error differs from hand-derived expectation`);
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input, expected: null, error: err.message, live: true };
  }
});

// Exploratory checks (not written to the fixture): behaviours traced
// from the same lines, asserted here so the guide's limits wording is
// evidence-backed without adding fragile live replays.
const exploratory = [
  // parseInt('12g4', 16) stops at 'g' -> 0x12; trailing junk ignored.
  ['trailing junk in group 2001:db8::12g4', () => ipv6Calculator('2001:db8::12g4').rows[2][1], '2001:db8::12'],
  // :: may stand for zero groups in the input (missing === 0 is allowed);
  // with no zero run >= 2 the Compressed row repeats Expanded.
  [
    ':: standing for zero groups 2001:db8::1:2:3:4:5:6',
    () => ipv6Calculator('2001:db8::1:2:3:4:5:6').rows[2][1],
    '2001:0db8:0001:0002:0003:0004:0005:0006',
  ],
  // Negative prefix clamps to /0.
  [
    'negative prefix clamped 2001:db8::1/-1',
    () => ipv6Calculator('2001:db8::1/-1').meta,
    '2001:db8::1/0 · 340282366920938463463374607431768211456 addresses',
  ],
  // Non-numeric prefix -> Number is NaN -> treated as 128 (line 685).
  ['non-numeric prefix 2001:db8::1/abc', () => ipv6Calculator('2001:db8::1/abc').meta, '2001:db8::1/128 · 1 addresses'],
  // Surrounding spaces on the address part are trimmed (line 650).
  ['surrounding spaces trimmed', () => ipv6Calculator(' 2001:db8::1 ').meta, '2001:db8::1/128 · 1 addresses'],
];
for (const [name, run, expected] of exploratory) {
  const actual = run();
  assert.equal(actual, expected, `${name}: differs from traced expectation`);
  console.log(`exploratory ${name}: ${JSON.stringify(actual)}`);
}
// Fractional prefix: p = 64.5 survives the clamp, hostBits = 63.5, and
// BigInt(63.5) throws while building the meta/total strings.
assert.throws(() => ipv6Calculator('2001:db8::1/64.5'), /BigInt/, 'fractional prefix should throw via BigInt');
try {
  ipv6Calculator('2001:db8::1/64.5');
} catch (err) {
  console.log(`exploratory fractional prefix 2001:db8::1/64.5: throws ${err.constructor.name}: ${err.message}`);
}

const out = fileURLToPath(new URL('../../tests/fixtures/examples/ipv6-calculator/cases.json', import.meta.url));
mkdirSync(new URL('../../tests/fixtures/examples/ipv6-calculator/', import.meta.url), { recursive: true });
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
