// Probe for the http-status tool.
// Catalogue method: parsed programmatically from the CODES literal inside
// the http-status branch in src/tools/suite/dev-suite.ts (lines 644-667)
// — every ['code', 'status', 'meaning'] triple between
// "if (slug === 'http-status')" and its closing "];" is extracted by
// regex and unescaped. No entry is hand-copied into this probe.
// lookup() replicates that branch verbatim in behaviour, with the input
// read from processDevSuite (line 96: String(values.input || '')):
//   const q = input.trim().toLowerCase();
//   const filtered = q ? CODES.filter(([c, t, d]) =>
//     `${c} ${t} ${d}`.toLowerCase().includes(q)) : CODES;
//   return { meta: `${filtered.length} matching status code(s)`,
//            rows: [['Code', 'Status', 'Meaning'], ...filtered] };
// The registry entry (src/tools/suite/registry.ts lines 2862-2873)
// defines one text field: id "input", label "Code or keyword (or blank
// for full table)", action "Lookup Status", title "HTTP Status Code
// Reference Lookup". There is no category/class select, no numeric
// field, and no second field. There is no throw in this branch: blank
// or whitespace-only input (trimmed to empty) returns all coded rows,
// and an unknown code or word returns the header row only, both with
// a meta line and no error. Because the query IS trimmed (unlike the
// git-commands branch), padded text such as "  429  " still matches;
// internal spacing is kept, so "404  Not" (double space) matches
// nothing. There is no plain-text return in this branch, so the rows
// table is the whole output.
// Expected meta/rows per case below were hand-derived from the branch
// (entry indices into the parsed catalogue), then checked against
// lookup(); a mismatch fails the probe. The probe writes
// tests/fixtures/examples/http-status/cases.json for the Playwright
// spec. External research (IANA HTTP Status Code Registry; MDN HTTP
// response status codes) was used only for context: both list many
// codes absent from the 17 coded entries here (1xx codes, 202, 303,
// 307, 405, 408, 418, 501, 505 and more), so the guide states the
// coded size/range and never claims registry completeness. Catalogue
// code/name/meaning wording in the guide comes from this source only.
// No external text is copied.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sourcePath = new URL('../../src/tools/suite/dev-suite.ts', import.meta.url);
const source = readFileSync(sourcePath, 'utf8');
const branchMatch = source.match(/if \(slug === 'http-status'\) \{([\s\S]*?)\n  \}\n/);
if (!branchMatch) {
  console.error("http-status branch not found in dev-suite.ts");
  process.exit(1);
}
const blockMatch = branchMatch[1].match(/const CODES: \[string, string, string\]\[\] = \[([\s\S]*?)\];/);
if (!blockMatch) {
  console.error('CODES literal not found inside http-status branch');
  process.exit(1);
}
const tripleRe = /\[\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\]/g;
const unescape = (s) => s.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const CODES = [...blockMatch[1].matchAll(tripleRe)].map((m) => [unescape(m[1]), unescape(m[2]), unescape(m[3])]);
const PROBED_CATALOGUE_SIZE = CODES.length;

function lookup(input) {
  const q = String(input || '').trim().toLowerCase();
  const filtered = q ? CODES.filter(([c, t, d]) => `${c} ${t} ${d}`.toLowerCase().includes(q)) : CODES;
  return {
    meta: `${filtered.length} matching status code(s)`,
    rows: [['Code', 'Status', 'Meaning'], ...filtered.map((r) => [...r])],
  };
}

const H = ['Code', 'Status', 'Meaning'];
const metaFor = (n) => `${n} matching status code(s)`;
// Entry indices into the parsed catalogue (source order):
//  0 200 OK                      1 201 Created        2 204 No Content
//  3 301 Moved Permanently       4 302 Found          5 304 Not Modified
//  6 400 Bad Request             7 401 Unauthorized   8 403 Forbidden
//  9 404 Not Found              10 409 Conflict      11 422 Unprocessable Entity
// 12 429 Too Many Requests      13 500 Internal...   14 502 Bad Gateway
// 15 503 Service Unavailable    16 504 Gateway Timeout
const pick = (...idx) => idx.map((i) => CODES[i]);
const ALL = [...CODES];

// name, input query, expected data rows (without header), live
const rows = [
  ['empty query returns full table', '', ALL, true],
  ['whitespace-only query returns full table (trimmed empty)', '   ', ALL, true],
  ['exact code 200 finds OK', '200', pick(0), true],
  ['exact code 301 finds Moved Permanently', '301', pick(3), true],
  ['exact code 404 finds Not Found', '404', pick(9), true],
  ['exact code 429 finds Too Many Requests', '429', pick(12), true],
  ['exact code 504 finds Gateway Timeout', '504', pick(16), true],
  ['uppercase NOT FOUND normalised', 'NOT FOUND', pick(9), true],
  ['meaning words Rate limit find Too Many Requests', 'Rate limit', pick(12), true],
  ['gateway word finds Bad Gateway and Gateway Timeout', 'gateway', pick(14, 16), true],
  ['timeout word finds only Gateway Timeout among coded rows', 'timeout', pick(16), true],
  ['server word widens to four coded 5xx rows', 'server', pick(13, 14, 15, 16), true],
  ['redirect word finds permanent and temporary rows', 'redirect', pick(3, 4), true],
  ['two-digit prefix 40 finds five coded 4xx rows', '40', pick(6, 7, 8, 9, 10), true],
  ['two-digit prefix 50 finds four coded 5xx rows', '50', pick(13, 14, 15, 16), true],
  ['single digit 2 catches every coded code containing a 2', '2', pick(0, 1, 2, 4, 11, 12, 14), true],
  ['auth fragment finds Unauthorized and Forbidden rows', 'auth', pick(7, 8), true],
  ['padded 429 trimmed to exact code', '  429  ', pick(12), true],
  ['uppercase GATEWAY normalised', 'GATEWAY', pick(14, 16), true],
  ['cross-boundary code and status 404 Not matches', '404 Not', pick(9), true],
  ['cross-boundary status and meaning Not Found Requested matches', 'Not Found Requested', pick(9), true],
  ['cross-boundary name and meaning Gateway Timeout Upstream matches', 'Gateway Timeout Upstream', pick(16), true],
  ['partial name creat finds Created', 'creat', pick(1), true],
  ['error word finds validation error and Internal Server Error', 'error', pick(11, 13), true],
  ['double space inside text finds nothing', '404  Not', [], true],
  ['class text 5xx is not a filter and finds nothing', '5xx', [], true],
  ['class text 4xx is not a filter and finds nothing', '4xx', [], true],
  ['unknown code 999 returns header only', '999', [], true],
  ['uncoded code 418 returns header only', '418', [], true],
  ['uncoded code 202 returns header only', '202', [], true],
  ['uncoded code 100 returns header only', '100', [], true],
  ['uncoded code 501 returns header only', '501', [], true],
  ['uncoded code 405 returns header only', '405', [], true],
  ['unknown text returns header only', 'zzzz-not-a-code', [], true],
];

const failures = [];
const cases = [];
for (const [name, query, dataRows, live] of rows) {
  const actual = lookup(query);
  const expected = { meta: metaFor(dataRows.length), rows: [H, ...dataRows.map((r) => [...r])] };
  if (actual.meta !== expected.meta || JSON.stringify(actual.rows) !== JSON.stringify(expected.rows)) {
    failures.push({ name, query, expected, actual });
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
// parsed catalogue in source order, and each entry's own code text and
// full combined string must find its row.
let probedEntries = 0;
const emptyActual = lookup('');
if (emptyActual.rows.length - 1 === PROBED_CATALOGUE_SIZE) probedEntries = PROBED_CATALOGUE_SIZE;
for (const [c, t, d] of CODES) {
  for (const probeQuery of [c, `${c} ${t} ${d}`]) {
    const hit = lookup(probeQuery);
    if (!hit.rows.some((r) => r[0] === c && r[1] === t && r[2] === d)) {
      failures.push({ name: `entry probe ${probeQuery}`, expected: [c, t, d], actual: hit });
    }
  }
}

if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}

mkdirSync(new URL('../../tests/fixtures/examples/http-status/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../../tests/fixtures/examples/http-status/cases.json', import.meta.url),
  `${JSON.stringify({ cases }, null, 2)}\n`,
);
const classCounts = {};
for (const [c] of CODES) classCounts[c[0] + 'xx'] = (classCounts[c[0] + 'xx'] || 0) + 1;
console.log(`Catalogue parsed from dev-suite.ts http-status CODES literal: ${PROBED_CATALOGUE_SIZE} entries`);
console.log(`Range: ${CODES[0][0]}-${CODES[CODES.length - 1][0]}; classes: ${JSON.stringify(classCounts)}`);
for (const [i, [c, t, d]] of CODES.entries()) console.log(`  ${i}: ${c} — ${t} — ${d}`);
console.log(`OK ${cases.length} cases; ${probedEntries} coded entries probed`);
for (const c of cases) console.log(`${c.name} :: query=${JSON.stringify(c.input.query)} :: ${c.expected.meta} :: rows=${c.expected.rows.length - 1}`);
