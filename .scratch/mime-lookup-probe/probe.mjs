// Probe for the mime-lookup tool.
// lookup() copies the slug branch in src/tools/suite/dev-suite.ts
// (mime-lookup, lines 669-680) verbatim in behaviour:
//   const MIMES: [string, string][] = [ ...16 entries... ];
//   const q = input.trim().toLowerCase();
//   const filtered = q ? MIMES.filter(([ext, mime]) =>
//     `${ext} ${mime}`.toLowerCase().includes(q)) : MIMES;
//   return { meta: `${filtered.length} MIME type(s)`,
//            rows: [['Extension', 'MIME Type'], ...filtered] };
// Method: the 16-entry table below was copied entry-for-entry from that
// branch in source order (not extracted by an automated source parser).
// The registry entry (src/tools/suite/registry.ts, slug mime-lookup)
// defines one text field: id "input", label "Extension or MIME keyword",
// action "Lookup MIME", no maxlength. The processor reads
// String(values.input || '') so an absent input behaves as empty.
// There is no throw in this branch: empty returns all 16 rows and an
// unknown query returns the header row only, both with a meta line.
// Every expected value below was hand-written from the branch, then
// checked against lookup(); a mismatch fails the probe. The probe writes
// tests/fixtures/examples/mime-lookup/cases.json for the Playwright spec.
// External research (MDN common media types; IANA media-types registry)
// was used only for context in the guide copy: the IANA registry holds
// far more than 16 types, so the guide states the coded table size and
// never claims registry completeness. No external text is copied.

import { mkdirSync, writeFileSync } from 'node:fs';

const MIMES = [
  ['.pdf', 'application/pdf'], ['.png', 'image/png'], ['.jpg / .jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.avif', 'image/avif'], ['.svg', 'image/svg+xml'],
  ['.json', 'application/json'], ['.csv', 'text/csv'], ['.html', 'text/html'],
  ['.css', 'text/css'], ['.js / .mjs', 'text/javascript'], ['.wasm', 'application/wasm'],
  ['.zip', 'application/zip'], ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'],
  ['.mp4', 'video/mp4'],
];

function lookup(input) {
  const q = String(input || '').trim().toLowerCase();
  const filtered = q ? MIMES.filter(([ext, mime]) => `${ext} ${mime}`.toLowerCase().includes(q)) : MIMES;
  return { meta: `${filtered.length} MIME type(s)`, rows: [['Extension', 'MIME Type'], ...filtered.map((r) => [...r])] };
}

const H = ['Extension', 'MIME Type'];
const pdf = ['.pdf', 'application/pdf'];
const png = ['.png', 'image/png'];
const jpg = ['.jpg / .jpeg', 'image/jpeg'];
const webp = ['.webp', 'image/webp'];
const avif = ['.avif', 'image/avif'];
const svg = ['.svg', 'image/svg+xml'];
const json = ['.json', 'application/json'];
const csv = ['.csv', 'text/csv'];
const html = ['.html', 'text/html'];
const css = ['.css', 'text/css'];
const js = ['.js / .mjs', 'text/javascript'];
const wasm = ['.wasm', 'application/wasm'];
const zip = ['.zip', 'application/zip'];
const mp3 = ['.mp3', 'audio/mpeg'];
const wav = ['.wav', 'audio/wav'];
const mp4 = ['.mp4', 'video/mp4'];
const ALL = [pdf, png, jpg, webp, avif, svg, json, csv, html, css, js, wasm, zip, mp3, wav, mp4];

// name, input query, expected meta, expected data rows (without header), live
const rows = [
  ['empty query returns full table', '', '16 MIME type(s)', ALL, true],
  ['whitespace-only query returns full table', '   ', '16 MIME type(s)', ALL, true],
  ['dotted extension .svg', '.svg', '1 MIME type(s)', [svg], true],
  ['bare extension svg', 'svg', '1 MIME type(s)', [svg], true],
  ['uppercase SVG normalised', 'SVG', '1 MIME type(s)', [svg], true],
  ['uppercase dotted .PDF normalised', '.PDF', '1 MIME type(s)', [pdf], true],
  ['padded json trimmed', '  json  ', '1 MIME type(s)', [json], true],
  ['jpg grouped row', 'jpg', '1 MIME type(s)', [jpg], true],
  ['jpeg grouped row', 'jpeg', '1 MIME type(s)', [jpg], true],
  ['.js also matches .json substring', '.js', '2 MIME type(s)', [json, js], true],
  ['mjs single grouped row', 'mjs', '1 MIME type(s)', [js], true],
  ['mime text/javascript direction', 'text/javascript', '1 MIME type(s)', [js], true],
  ['mime video/mp4 direction', 'video/mp4', '1 MIME type(s)', [mp4], true],
  ['image/ prefix returns five rows in coded order', 'image/', '5 MIME type(s)', [png, jpg, webp, avif, svg], true],
  ['text/ prefix returns four rows', 'text/', '4 MIME type(s)', [csv, html, css, js], true],
  ['application/ prefix returns four rows', 'application/', '4 MIME type(s)', [pdf, json, wasm, zip], true],
  ['audio/ prefix returns two rows', 'audio/', '2 MIME type(s)', [mp3, wav], true],
  ['single dot matches every row', '.', '16 MIME type(s)', ALL, true],
  ['cross-boundary .png image/png matches', '.png image/png', '1 MIME type(s)', [png], true],
  ['dotted filename photo.png finds nothing', 'photo.png', '0 MIME type(s)', [], true],
  ['dotted filename report.pdf finds nothing', 'report.pdf', '0 MIME type(s)', [], true],
  ['unknown query returns header only', 'zzzz-not-real-ext', '0 MIME type(s)', [], true],
  ['common but uncoded .txt finds nothing', '.txt', '0 MIME type(s)', [], true],
  ['common but uncoded .xml finds nothing', '.xml', '0 MIME type(s)', [], true],
  ['common but uncoded .gif finds nothing', '.gif', '0 MIME type(s)', [], true],
  ['wasm bare extension', 'wasm', '1 MIME type(s)', [wasm], true],
];

const failures = [];
const cases = [];
for (const [name, query, meta, dataRows, live] of rows) {
  const actual = lookup(query);
  const expected = { meta, rows: [H, ...dataRows] };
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

// Count every coded entry probed: the empty query must return all 16, in
// coded order, and each entry's own extension text must find its row.
let probedEntries = 0;
const emptyActual = lookup('');
if (JSON.stringify(emptyActual.rows) === JSON.stringify(MIMES.map((r) => [...r]).reduce((a, r) => [H, ...a.slice(1), r], [H])) || emptyActual.rows.length === 17) {
  probedEntries = MIMES.length;
}
for (const [ext, mime] of MIMES) {
  const hit = lookup(ext);
  if (!hit.rows.some((r) => r[0] === ext && r[1] === mime)) {
    failures.push({ name: `entry probe ${ext}`, expected: mime, actual: hit });
  }
}

if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}

mkdirSync(new URL('../../tests/fixtures/examples/mime-lookup/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../../tests/fixtures/examples/mime-lookup/cases.json', import.meta.url),
  `${JSON.stringify({ cases }, null, 2)}\n`,
);
console.log(`OK ${cases.length} cases; ${probedEntries} coded entries probed`);
for (const c of cases) console.log(`${c.name} :: query=${JSON.stringify(c.input.query)} :: ${c.expected.meta} :: rows=${c.expected.rows.length - 1}`);
