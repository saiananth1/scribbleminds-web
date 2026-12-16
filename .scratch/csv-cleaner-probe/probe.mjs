// Probe for csv-cleaner landing guide.
// detectDelimiter / parseCsv / toCsv and the csv-cleaner branch below are
// replicated verbatim (logic, regexes, messages) from
// src/tools/suite/data-suite.ts (lines 4-78 helpers, 313-333 branch).
// Only differences: no Blob (filename noted), and processDataExtras is
// skipped because it returns null for slug 'csv-cleaner' in every path
// (no csv-cleaner branch in data-extras.ts; non-empty rows fall through).
// Run: node .scratch/csv-cleaner-probe/probe.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

function detectDelimiter(text, preferred) {
  if (preferred && preferred !== 'auto') return preferred === '\\t' ? '\t' : preferred;
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = 0;
  for (const delim of candidates) {
    const count = firstLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsv(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function toCsv(rows, delimiter = ',') {
  return rows
    .map((row) =>
      row
        .map((val) => {
          const s = String(val ?? '');
          return s.includes(delimiter) || s.includes('"') || s.includes('\n')
            ? `"${s.replace(/"/g, '""')}"`
            : s;
        })
        .join(delimiter),
    )
    .join('\n');
}

// Verbatim csv-cleaner branch (data-suite.ts:313-333), Blob -> filename stub.
function cleanCsv(input, dedupeValue) {
  const values = { dedupe: dedupeValue };
  if (!input.trim()) throw new Error('Paste CSV/TSV data to clean.');
  const delim = detectDelimiter(input, 'auto');
  const rows = parseCsv(input, delim).map((r) => r.map((c) => c.trim().replace(/\s+/g, ' ')));
  const dedupe = values.dedupe !== false;
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const key = JSON.stringify(r);
    if (dedupe && seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  const csv = toCsv(out, ',');
  return {
    // extra diagnostics for the probe only (not part of processor output)
    _delim: delim === '\t' ? '\\t' : delim,
    _parsedRows: rows.length,
    meta: `Kept ${out.length} clean row(s) (removed ${rows.length - out.length} duplicate(s)).`,
    text: csv,
    rowsPreviewCount: out.slice(0, 100).length,
    filename: 'cleaned.csv',
  };
}

const WORKED_INPUT = [
  ' name , city , note ',
  ' Alice   Smith , New   York , ',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '',
  ',,',
  '"Reyes, Amelia" , Lisbon , "Said ""ready"" on Friday"',
].join('\n');

const WORKED_OUTPUT = [
  'name,city,note',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
].join('\n');

const cases = [
  { id: 'worked-dedupe-on', input: WORKED_INPUT, dedupe: true },
  { id: 'worked-dedupe-off', input: WORKED_INPUT, dedupe: false },
  { id: 'case-variants-kept', input: 'Alice,Paris\nalice,Paris\nALICE,Paris', dedupe: true },
  { id: 'whitespace-variants-deduped', input: 'Alice  Smith ,Paris\nAlice Smith,Paris\n  Alice Smith,Paris  ', dedupe: true },
  { id: 'header-duplicate-dedupe-on', input: 'name,city\nname,city\nAna,Porto\nname,city', dedupe: true },
  { id: 'header-duplicate-dedupe-off', input: 'name,city\nname,city\nAna,Porto\nname,city', dedupe: false },
  { id: 'blank-rows-not-counted', input: '\n a,b \n\n,,\n , \nc,d\n', dedupe: true },
  { id: 'quoted-comma-escapes-newline', input: '"a,b","x""y"\n"line1\nline2",z', dedupe: true },
  { id: 'semicolon-first-line', input: 'name;city\nAna;Porto\nAna;Porto', dedupe: true },
  { id: 'tab-first-line', input: 'name\tcity\nAna\tPorto', dedupe: true },
  { id: 'blank-first-line-comma-fallback', input: '\nname;city\nAna;Porto', dedupe: true },
  { id: 'ragged-rows', input: 'a,b,c\nx,y\nx,y,z,w\nx,y', dedupe: true },
  { id: 'crlf-input', input: 'a,b\r\nc,d\r\n', dedupe: true },
  { id: 'cr-only-input', input: 'a,b\rc,d\r', dedupe: true },
  { id: 'numbers-and-dates-as-text', input: '007,1.0,03/04/2024\n 007 , 1.0 , 03/04/2024 ', dedupe: true },
  { id: 'internal-tab-collapse', input: 'h1,h2\n"x\t\ty",  c   d ', dedupe: true },
  { id: 'commas-only-no-error', input: ',,\n,,\n', dedupe: true },
  { id: 'empty-error', input: '', dedupe: true },
  { id: 'whitespace-only-error', input: '  \n  \n', dedupe: true },
  { id: 'unclosed-quote', input: '"abc,def\nxyz,123', dedupe: true },
  { id: 'stray-midfield-quote', input: 'a"b,c\nd,e', dedupe: true },
  { id: 'single-column', input: 'solo\nsolo\nother', dedupe: true },
  { id: 'quoted-empty-cells-row', input: '"",""\n"x",""\n"x",', dedupe: true },
  { id: 'dedupe-off-meta-wording', input: 'a,b\na,b', dedupe: false },
  { id: 'delimiter-tie-comma-first', input: 'a;b,c\nx;y,z', dedupe: true },
  { id: 'pipe-first-line', input: 'a|b\nc|d', dedupe: true },
  { id: 'quoted-seps-in-first-line-counted', input: '"a;b;c",x\n1,2', dedupe: true },
  { id: 'json-key-comma-cell-vs-two-cells', input: '"a,b"\na,b', dedupe: true },
  { id: 'row-length-matters', input: 'a,b\na,b,', dedupe: true },
];

const results = cases.map((c) => {
  try {
    const r = cleanCsv(c.input, c.dedupe);
    return { id: c.id, input: c.input, dedupe: c.dedupe, ...r, textBytes: Buffer.byteLength(r.text, 'utf8'), endsWithNewline: r.text.endsWith('\n'), hasCR: r.text.includes('\r') };
  } catch (err) {
    return { id: c.id, input: c.input, dedupe: c.dedupe, error: err.message };
  }
});

console.log(JSON.stringify(results, null, 2));

// Assertions for the load-bearing worked example and quirks.
const byId = Object.fromEntries(results.map((r) => [r.id, r]));
const assertEq = (label, actual, expected) => {
  if (actual !== expected) {
    console.error(`ASSERT FAIL ${label}\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
    process.exitCode = 1;
  } else {
    console.log(`ASSERT OK ${label}: ${JSON.stringify(actual)}`);
  }
};
assertEq('worked text', byId['worked-dedupe-on'].text, WORKED_OUTPUT);
assertEq('worked meta', byId['worked-dedupe-on'].meta, 'Kept 4 clean row(s) (removed 1 duplicate(s)).');
assertEq('worked parsedRows (blank + ,, dropped, not counted)', byId['worked-dedupe-on']._parsedRows, 5);
assertEq('worked dedupe-off text', byId['worked-dedupe-off'].text, [
  'name,city,note',
  'Alice Smith,New York,',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
].join('\n'));
assertEq('worked dedupe-off meta', byId['worked-dedupe-off'].meta, 'Kept 5 clean row(s) (removed 0 duplicate(s)).');
assertEq('case variants meta', byId['case-variants-kept'].meta, 'Kept 3 clean row(s) (removed 0 duplicate(s)).');
assertEq('whitespace variants text', byId['whitespace-variants-deduped'].text, 'Alice Smith,Paris');
assertEq('header duplicate on meta', byId['header-duplicate-dedupe-on'].meta, 'Kept 2 clean row(s) (removed 2 duplicate(s)).');
assertEq('header duplicate off meta', byId['header-duplicate-dedupe-off'].meta, 'Kept 4 clean row(s) (removed 0 duplicate(s)).');
assertEq('blank rows text', byId['blank-rows-not-counted'].text, 'a,b\nc,d');
assertEq('blank rows meta (removed counts duplicates only)', byId['blank-rows-not-counted'].meta, 'Kept 2 clean row(s) (removed 0 duplicate(s)).');
assertEq('quoted newline collapsed', byId['quoted-comma-escapes-newline'].text, '"a,b","x""y"\nline1 line2,z');
assertEq('semicolon input -> comma output', byId['semicolon-first-line'].text, 'name,city\nAna,Porto');
assertEq('tab input -> comma output', byId['tab-first-line'].text, 'name,city\nAna,Porto');
assertEq('blank first line -> comma fallback', byId['blank-first-line-comma-fallback'].text, 'name;city\nAna;Porto');
assertEq('ragged preserved', byId['ragged-rows'].text, 'a,b,c\nx,y\nx,y,z,w');
assertEq('crlf -> lf no trailing', byId['crlf-input'].text, 'a,b\nc,d');
assertEq('commas-only is empty output, no error', byId['commas-only-no-error'].text, '');
assertEq('commas-only meta', byId['commas-only-no-error'].meta, 'Kept 0 clean row(s) (removed 0 duplicate(s)).');
assertEq('empty error verbatim', byId['empty-error'].error, 'Paste CSV/TSV data to clean.');
assertEq('whitespace-only error verbatim', byId['whitespace-only-error'].error, 'Paste CSV/TSV data to clean.');
assertEq('unclosed quote single cell', byId['unclosed-quote'].text, '"abc,def xyz,123"');
assertEq('stray quote swallows rest', byId['stray-midfield-quote'].text, '"ab,c d,e"');
assertEq('tie keeps comma (strict >)', byId['delimiter-tie-comma-first']._delim, ',');
assertEq('tie text', byId['delimiter-tie-comma-first'].text, 'a;b,c\nx;y,z');
assertEq('pipe input -> comma output', byId['pipe-first-line'].text, 'a,b\nc,d');
assertEq('json key distinguishes comma cell', byId['json-key-comma-cell-vs-two-cells'].text, '"a,b"\na,b');
assertEq('row length matters meta', byId['row-length-matters'].meta, 'Kept 2 clean row(s) (removed 0 duplicate(s)).');
assertEq('no trailing newline (worked)', byId['worked-dedupe-on'].endsWithNewline, false);
assertEq('no CR in output (worked)', byId['worked-dedupe-on'].hasCR, false);

// Write the published fixtures exactly as probed (allowed paths only).
const fixtureDir = new URL('../../tests/fixtures/examples/csv-cleaner/', import.meta.url);
mkdirSync(fixtureDir, { recursive: true });
writeFileSync(new URL('messy.csv', fixtureDir), WORKED_INPUT, 'utf8');
writeFileSync(new URL('cleaned.csv', fixtureDir), WORKED_OUTPUT, 'utf8');
console.log(`fixtures: messy.csv ${Buffer.byteLength(WORKED_INPUT, 'utf8')} bytes, cleaned.csv ${Buffer.byteLength(WORKED_OUTPUT, 'utf8')} bytes`);
