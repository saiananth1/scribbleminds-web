// Plain-JS replication of the subnet-calculator branch in
// src/tools/suite/dev-suite.ts (lines 436-462), copied verbatim.
// Registry (src/tools/suite/registry.ts lines 2693-2703): slug
// 'subnet-calculator', developer suite, action "Calculate Subnet",
// single text field `input` labelled
// "IPv4 CIDR (e.g. 192.168.10.25/24)".
// Equivalence: this probe runs the same regex, octet/prefix checks,
// 32-bit mask arithmetic, /31+/32 special-casing and toLocaleString()
// formatting in Node, so its meta/rows/error strings are byte-identical
// to the processor output for the same input string. The processor
// reads String(values.input || '') (dev-suite.ts line 96).
//
// Hand-derived expectations (asserted below, network = address AND mask,
// broadcast = network OR wildcard, total = 2^(32-prefix)):
// - 192.168.10.25/24: mask 255.255.255.0, host bits (last octet) zeroed
//   -> network 192.168.10.0, broadcast 192.168.10.255, total 2^8=256,
//   usable 254, first .1, last .254.
// - 192.168.1.5/30: mask 255.255.255.252, block size 4 in last octet,
//   5 sits in 4-7 -> network 192.168.1.4, broadcast 192.168.1.7,
//   total 2^2=4, usable 2, first .5, last .6.
// - 10.0.0.1/32: mask 255.255.255.255, network=broadcast=the address,
//   total 2^0=1, usable special-cased to total (prefix>=31) = 1,
//   first=last=network.
// - 10.0.0.1/31: mask 255.255.255.254, block size 2, 1 sits in 0-1 ->
//   network 10.0.0.0, broadcast 10.0.0.1, total 2, usable special-cased
//   to total = 2, first=network, last=broadcast.
// - 192.168.10.25/0: mask 0.0.0.0 (prefix 0 branch), network 0.0.0.0,
//   broadcast 255.255.255.255, total 2^32=4294967296, usable total-2,
//   first 0.0.0.1, last 255.255.255.254.
// - 172.16.5.4/16: mask 255.255.0.0, last two octets zeroed ->
//   network 172.16.0.0, broadcast 172.16.255.255, total 2^16=65536,
//   usable 65534, first 172.16.0.1, last 172.16.255.254.
// - No slash / empty: regex fails -> first error message.
// - /33 and octet 256: regex passes (1-3 / 1-2 digits) but the range
//   check fails -> second error message (en dash in "0–255" / "0–32").
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function processSubnet(input) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(input.trim());
  if (!m) throw new Error('Enter IPv4 CIDR notation like 192.168.1.0/24.');
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const prefix = Number(m[5]);
  if (octets.some((o) => o > 255) || prefix > 32) throw new Error('IPv4 octets must be 0–255 and prefix 0–32.');
  const ip = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
  const mask = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const toIp = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
  const total = 2 ** (32 - prefix);
  const usable = prefix >= 31 ? total : Math.max(0, total - 2);
  return {
    meta: `${toIp(network)}/${prefix} · ${usable.toLocaleString()} usable host(s)`,
    rows: [
      ['Field', 'Value'],
      ['Network Address', toIp(network)],
      ['Broadcast Address', toIp(broadcast)],
      ['Subnet Mask', toIp(mask)],
      ['Wildcard Mask', toIp((~mask) >>> 0)],
      ['First Usable Host', prefix >= 31 ? toIp(network) : toIp((network + 1) >>> 0)],
      ['Last Usable Host', prefix >= 31 ? toIp(broadcast) : toIp((broadcast - 1) >>> 0)],
      ['Total / Usable IPs', `${total.toLocaleString()} / ${usable.toLocaleString()}`],
    ],
  };
}

const FIRST_ERROR = 'Enter IPv4 CIDR notation like 192.168.1.0/24.';
const RANGE_ERROR = 'IPv4 octets must be 0–255 and prefix 0–32.';

// name, input, hand-derived expected {meta, rows} or error string
const specs = [
  [
    'host bits set in a /24 192.168.10.25/24',
    '192.168.10.25/24',
    {
      meta: '192.168.10.0/24 · 254 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '192.168.10.0'],
        ['Broadcast Address', '192.168.10.255'],
        ['Subnet Mask', '255.255.255.0'],
        ['Wildcard Mask', '0.0.0.255'],
        ['First Usable Host', '192.168.10.1'],
        ['Last Usable Host', '192.168.10.254'],
        ['Total / Usable IPs', '256 / 254'],
      ],
    },
  ],
  [
    'small /30 block 192.168.1.5/30',
    '192.168.1.5/30',
    {
      meta: '192.168.1.4/30 · 2 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '192.168.1.4'],
        ['Broadcast Address', '192.168.1.7'],
        ['Subnet Mask', '255.255.255.252'],
        ['Wildcard Mask', '0.0.0.3'],
        ['First Usable Host', '192.168.1.5'],
        ['Last Usable Host', '192.168.1.6'],
        ['Total / Usable IPs', '4 / 2'],
      ],
    },
  ],
  [
    'host route /32 10.0.0.1/32',
    '10.0.0.1/32',
    {
      meta: '10.0.0.1/32 · 1 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '10.0.0.1'],
        ['Broadcast Address', '10.0.0.1'],
        ['Subnet Mask', '255.255.255.255'],
        ['Wildcard Mask', '0.0.0.0'],
        ['First Usable Host', '10.0.0.1'],
        ['Last Usable Host', '10.0.0.1'],
        ['Total / Usable IPs', '1 / 1'],
      ],
    },
  ],
  [
    'point-to-point /31 10.0.0.1/31',
    '10.0.0.1/31',
    {
      meta: '10.0.0.0/31 · 2 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '10.0.0.0'],
        ['Broadcast Address', '10.0.0.1'],
        ['Subnet Mask', '255.255.255.254'],
        ['Wildcard Mask', '0.0.0.1'],
        ['First Usable Host', '10.0.0.0'],
        ['Last Usable Host', '10.0.0.1'],
        ['Total / Usable IPs', '2 / 2'],
      ],
    },
  ],
  [
    'whole IPv4 space edge /0 192.168.10.25/0',
    '192.168.10.25/0',
    {
      meta: '0.0.0.0/0 · 4,294,967,294 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '0.0.0.0'],
        ['Broadcast Address', '255.255.255.255'],
        ['Subnet Mask', '0.0.0.0'],
        ['Wildcard Mask', '255.255.255.255'],
        ['First Usable Host', '0.0.0.1'],
        ['Last Usable Host', '255.255.255.254'],
        ['Total / Usable IPs', '4,294,967,296 / 4,294,967,294'],
      ],
    },
  ],
  [
    '/16 block 172.16.5.4/16',
    '172.16.5.4/16',
    {
      meta: '172.16.0.0/16 · 65,534 usable host(s)',
      rows: [
        ['Field', 'Value'],
        ['Network Address', '172.16.0.0'],
        ['Broadcast Address', '172.16.255.255'],
        ['Subnet Mask', '255.255.0.0'],
        ['Wildcard Mask', '0.0.255.255'],
        ['First Usable Host', '172.16.0.1'],
        ['Last Usable Host', '172.16.255.254'],
        ['Total / Usable IPs', '65,536 / 65,534'],
      ],
    },
  ],
  ['no slash refused 192.168.1.0', '192.168.1.0', FIRST_ERROR],
  ['prefix 33 refused 192.168.1.0/33', '192.168.1.0/33', RANGE_ERROR],
  ['octet 256 refused 256.168.1.0/24', '256.168.1.0/24', RANGE_ERROR],
  ['empty input refused', '', FIRST_ERROR],
];

const cases = specs.map(([name, input, hand]) => {
  try {
    const actual = processSubnet(input);
    assert.equal(typeof hand, 'object', `${name}: expected success, hand-derived as error`);
    assert.deepEqual(actual, hand, `${name}: probe output differs from hand-derived expectation`);
    console.log(`${name}: meta=${JSON.stringify(actual.meta)} rows=${JSON.stringify(actual.rows)}`);
    return { name, input, expected: actual, error: null, live: true };
  } catch (err) {
    if (err instanceof assert.AssertionError) throw err;
    assert.equal(typeof hand, 'string', `${name}: expected success, hand-derived as error`);
    assert.equal(err.message, hand, `${name}: error differs from hand-derived expectation`);
    console.log(`${name}: error=${JSON.stringify(err.message)}`);
    return { name, input, expected: null, error: err.message, live: true };
  }
});

const out = fileURLToPath(new URL('../../tests/fixtures/examples/subnet-calculator/cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
