// Probe for the http-headers-reference tool.
// Catalogue method: parsed programmatically from the HTTP_HEADERS literal
// in src/tools/suite/dev-extras.ts (lines 35-52) — every ['name', 'desc']
// pair between "const HTTP_HEADERS" and its closing "];" is extracted by
// regex and unescaped. No entry is hand-copied into this probe.
// lookup() replicates the slug branch in the same file (lines 418-422)
// and processDevExtras' input read (line 95) verbatim in behaviour:
//   const input = String(values.input || '');
//   const q = input.toLowerCase();            // NOTE: no trim()
//   const filtered = HTTP_HEADERS.filter(([n, d]) =>
//     !q || `${n} ${d}`.toLowerCase().includes(q));
//   return {
//     meta: `${filtered.length} header(s).`,
//     rows: [['Header', 'Purpose'], ...filtered],
//     text: filtered.map(([n, d]) => `${n}: ${d}`).join('\n'),
//   };
// The registry entry (src/tools/suite/registry.ts line 3939, via
// makeJellyTool) defines one textarea field: id "input", rows 7, label
// "Input text", action "HTTP Headers Reference", title
// "HTTP Headers Reference". There is no category select and no second
// field. There is no throw in this branch: empty input returns all
// coded rows, an unknown query returns the header row only, and because
// the query is NOT trimmed, whitespace-only or padded text matches
// nothing (three spaces / leading spaces occur in no searched string),
// while a single space matches every row.
// Expected meta/rows per case below were hand-derived from the branch
// (entry indices into the parsed catalogue), then checked against
// lookup(); a mismatch fails the probe. The probe writes
// tests/fixtures/examples/http-headers-reference/cases.json for the
// Playwright spec. External research (REST Guide HTTP headers page;
// HTTP Debugger HTTP headers page, opened 2026) was used only for
// context: both list everyday headers such as Location, Set-Cookie,
// Date, Server, Access-Control-Allow-Origin, WWW-Authenticate and
// Accept-Encoding that are absent from the 16 coded entries, so the
// guide states the coded size and never claims completeness. No
// external text is copied.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const sourcePath = new URL('../../src/tools/suite/dev-extras.ts', import.meta.url);
const source = readFileSync(sourcePath, 'utf8');
const blockMatch = source.match(/const HTTP_HEADERS: \[string, string\]\[\] = \[([\s\S]*?)\];/);
if (!blockMatch) {
  console.error('HTTP_HEADERS literal not found in dev-extras.ts');
  process.exit(1);
}
const pairRe = /\[\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\]/g;
const unescape = (s) => s.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const HTTP_HEADERS = [...blockMatch[1].matchAll(pairRe)].map((m) => [unescape(m[1]), unescape(m[2])]);
const PROBED_CATALOGUE_SIZE = HTTP_HEADERS.length;

function lookup(input) {
  const q = String(input || '').toLowerCase();
  const filtered = HTTP_HEADERS.filter(([n, d]) => !q || `${n} ${d}`.toLowerCase().includes(q));
  return {
    meta: `${filtered.length} header(s).`,
    rows: [['Header', 'Purpose'], ...filtered.map((r) => [...r])],
    text: filtered.map(([n, d]) => `${n}: ${d}`).join('\n'),
  };
}

const H = ['Header', 'Purpose'];
const metaFor = (n) => `${n} header(s).`;
// Entry indices into the parsed catalogue (source order):
//  0 Accept              1 Accept-Language    2 Authorization
//  3 Cache-Control       4 Content-Language   5 Content-Length
//  6 Content-Type        7 Cookie             8 ETag
//  9 Host               10 If-Modified-Since 11 If-None-Match
// 12 Origin             13 Referer            14 User-Agent
// 15 X-Request-Id
const pick = (...idx) => idx.map((i) => HTTP_HEADERS[i]);
const ALL = [...HTTP_HEADERS];

// name, input query, expected data rows (without header), live
const rows = [
  ['empty query returns full table', '', ALL, true],
  ['whitespace-only three spaces returns header only (no trim)', '   ', [], true],
  ['padded cache with surrounding spaces returns header only (no trim)', '  cache  ', [], true],
  ['single space matches every row', ' ', ALL, true],
  ['cache word finds Cache-Control', 'cache', pick(3), true],
  ['uppercase CACHE normalised', 'CACHE', pick(3), true],
  ['content widens to three Content rows', 'content', pick(4, 5, 6), true],
  ['exact Content-Type finds one row', 'Content-Type', pick(6), true],
  ['accept finds Accept and Accept-Language', 'Accept', pick(0, 1), true],
  ['language finds Accept-Language and Content-Language', 'language', pick(1, 4), true],
  ['etag finds ETag and If-None-Match description', 'etag', pick(8, 11), true],
  ['Bearer description word finds Authorization', 'Bearer', pick(2), true],
  ['json finds Accept and Content-Type descriptions', 'json', pick(0, 6), true],
  ['request widens to body size, origin, referer and tracing rows', 'request', pick(5, 12, 13, 15), true],
  ['response finds Content-Language and Content-Length descriptions', 'response', pick(4, 5), true],
  ['date finds If-Modified-Since description only', 'date', pick(10), true],
  ['cross-boundary Content-Type Media matches', 'Content-Type Media', pick(6), true],
  ['cross-boundary Host Target matches', 'Host Target', pick(9), true],
  ['common but uncoded Location finds nothing', 'location', [], true],
  ['common but uncoded Set-Cookie finds nothing', 'Set-Cookie', [], true],
  ['common but uncoded WWW-Authenticate finds nothing', 'WWW-Authenticate', [], true],
  ['common but uncoded Access-Control-Allow-Origin finds nothing', 'Access-Control-Allow-Origin', [], true],
  ['common but uncoded Accept-Encoding finds nothing', 'Accept-Encoding', [], true],
  ['common but uncoded Date header finds If-Modified-Since fragment only', 'Date', pick(10), true],
  ['unknown query returns header only', 'zzzz-not-real-header', [], true],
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
// parsed catalogue in source order, and each entry's own header name
// must find its row.
let probedEntries = 0;
const emptyActual = lookup('');
if (emptyActual.rows.length - 1 === PROBED_CATALOGUE_SIZE) probedEntries = PROBED_CATALOGUE_SIZE;
for (const [n, d] of HTTP_HEADERS) {
  const hit = lookup(n);
  if (!hit.rows.some((r) => r[0] === n && r[1] === d)) {
    failures.push({ name: `entry probe ${n}`, expected: d, actual: hit });
  }
}

if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}

mkdirSync(new URL('../../tests/fixtures/examples/http-headers-reference/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../../tests/fixtures/examples/http-headers-reference/cases.json', import.meta.url),
  `${JSON.stringify({ cases }, null, 2)}\n`,
);
console.log(`Catalogue parsed from dev-extras.ts HTTP_HEADERS literal: ${PROBED_CATALOGUE_SIZE} entries`);
for (const [i, [n, d]] of HTTP_HEADERS.entries()) console.log(`  ${i}: ${n} — ${d}`);
console.log(`OK ${cases.length} cases; ${probedEntries} coded entries probed`);
for (const c of cases) console.log(`${c.name} :: query=${JSON.stringify(c.input.query)} :: ${c.expected.meta} :: rows=${c.expected.rows.length - 1}`);
