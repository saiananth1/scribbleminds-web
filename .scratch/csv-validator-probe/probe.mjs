// Probe for csv-validator: replicates src/tools/suite/data-extras.ts verbatim.
// detectDelimiter lines 3-15, parseCsv lines 17-37, shared preamble lines
// 293-301 (rows.length refusal, header fallback, dataRows), csv-validator
// branch lines 309-326. Only TS types are stripped; JS semantics (trim,
// toLowerCase, indexOf, filter) are identical. Writes
// tests/fixtures/examples/csv-validator/cases.json and orders.csv, then
// prints every case's meta/rows/error for the landing copy and spec.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  let best = ',';
  let bestCount = 0;
  for (const delim of [',', '\t', ';', '|']) {
    const count = firstLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsv(text, delimiter = detectDelimiter(text)) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\r' && next === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; }
    else if (ch === '\n' || ch === '\r') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function validate(input) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);
  const problems = [];
  const seen = new Set();
  for (const h of headers) {
    if (!h.trim()) problems.push('A header cell is empty.');
    const key = h.toLowerCase();
    if (seen.has(key)) problems.push(`Duplicate header: “${h}”.`);
    seen.add(key);
  }
  dataRows.forEach((r, i) => {
    if (r.length !== headers.length) problems.push(`Row ${i + 2} has ${r.length} cell(s), expected ${headers.length}.`);
  });
  const emptyCells = dataRows.reduce((s, r) => s + r.filter((c) => !c.trim()).length, 0);
  return {
    meta: problems.length ? `${problems.length} problem(s) found.` : 'CSV looks valid: headers unique, all rows rectangular.',
    rows: [['Check', 'Result'], ['Columns', String(headers.length)], ['Data rows', String(dataRows.length)], ['Empty cells', String(emptyCells)], ['Problems', problems.length ? problems.join(' ') : 'None']],
  };
}

const CASES = [
  { name: 'worked example orders.csv', input: 'name,team,score\n"Reyes, Amelia",Lisbon,98\nJonas,Oslo,\nPriya,Porto,90' },
  { name: 'worked failure example', input: 'Name,name,score,city,note\nAna,Ana,10,Porto\nBob,Bob,20,Oslo,extra,more' },
  { name: 'plain valid rows', input: 'name,city,score\nAna,Porto,10\nBob,Oslo,20\nCid,Lyon,30' },
  { name: 'duplicate header exact', input: 'name,name,score\nAna,x,10\nBob,y,20' },
  { name: 'duplicate header case-insensitive', input: 'Name,NAME,score\nAna,x,10' },
  { name: 'duplicate header three times', input: 'a,A,A\n1,2,3' },
  { name: 'duplicate header after trimming', input: ' name ,name,score\nAna,x,10' },
  { name: 'ragged short row', input: 'a,b,c\nx,y\np,q,r' },
  { name: 'ragged long row', input: 'a,b\nx,y,z\np,q' },
  { name: 'ragged short and long together', input: 'a,b,c\nx,y\np,q,r,s' },
  { name: 'header only', input: 'name,score' },
  { name: 'single column valid', input: 'score\n10\n20\n30' },
  { name: 'single column ragged long', input: 'word\napple,banana' },
  { name: 'blank header renamed valid', input: ',score\nAna,10\nBob,20' },
  { name: 'blank headers duplicated column1', input: ',score,\nAna,10,x\nBob,20,y' },
  { name: 'whitespace headers distinct fallbacks', input: ' ,score,  \nAna,10,x' },
  { name: 'fallback name collision column2', input: 'column2,,x\n1,2,3' },
  { name: 'empty cells counted not problems', input: 'a,b,c\n1,,3\n, ,6\n7,8,' },
  { name: 'empty cells in ragged rows', input: 'a,b,c\nx,y\np,q,r,' },
  { name: 'quoted comma keeps width', input: 'name,note\n"a,b",ok\nc,plain' },
  { name: 'quoted line break single row', input: 'a,b\n"x\ny",2' },
  { name: 'unclosed quote merges rows', input: 'a,b\n"x,2\n3,4' },
  { name: 'stray quote toggles reading', input: 'a,b\nx,say "hi, there\np,q' },
  { name: 'blank line dropped shifts row numbers', input: 'a,b,c\n\nx,y\np,q,r' },
  { name: 'leading blank lines dropped', input: '\n\na,b\n1,2' },
  { name: 'all-empty data row dropped', input: 'a,b\n,\n1,2' },
  { name: 'whitespace-only data row dropped', input: 'a,b\n , \n1,2' },
  { name: 'semicolon consistent valid', input: 'name;city;score\nAna;Porto;10\nBob;Oslo;20' },
  { name: 'tab consistent valid', input: 'name\tcity\tscore\nAna\tPorto\t10\nBob\tOslo\t20' },
  { name: 'pipe consistent valid', input: 'name|city|score\nAna|Porto|10\nBob|Oslo|20' },
  { name: 'delimiter mismatch later lines', input: 'a,b\n1;2\n3;4' },
  { name: 'tie comma vs semicolon first line', input: 'a,b;c\n1,2' },
  { name: 'quoted comma in first line counted', input: '"a,b";c\n"x,y";3' },
  { name: 'leading blank before semicolon header', input: '\nname;score\nAna;10' },
  { name: 'CRLF line endings', input: 'a,b\r\n1,2\r\n3,4\r\n' },
  { name: 'CR only line endings', input: 'a,b\r1,2\r3,4' },
  { name: 'trailing comma row', input: 'a,b\n1,2,\n3,4' },
  { name: 'BOM pasted at start duplicate', input: '\uFEFFName,name\n1,2' },
  { name: 'space-separated stays one column', input: 'name city score\nAna Porto 10' },
  { name: 'duplicate data rows not checked', input: 'a,b\n1,2\n1,2' },
  { name: 'types and values not checked', input: 'id,score,when\nx,oops,whenever\ny,10,2024-01-01' },
  { name: 'ragged after quoted line break', input: 'a,b\n"x\ny",2\np' },
  { name: 'empty input', input: '' },
  { name: 'whitespace only', input: '  \n  \n' },
  { name: 'only blank and comma-only rows', input: '\n,,\n\n' },
];

const out = CASES.map((c) => {
  try {
    const r = validate(c.input);
    return { name: c.name, input: c.input, meta: r.meta, rows: r.rows };
  } catch (err) {
    return { name: c.name, input: c.input, error: err instanceof Error ? err.message : String(err) };
  }
});

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fxDir = join(root, 'tests', 'fixtures', 'examples', 'csv-validator');
mkdirSync(fxDir, { recursive: true });
writeFileSync(join(fxDir, 'cases.json'), JSON.stringify({ cases: out }, null, 2) + '\n', 'utf8');
const worked = CASES.find((c) => c.name === 'worked example orders.csv');
writeFileSync(join(fxDir, 'orders.csv'), worked.input, 'utf8');

let emptyHeaderFired = 0;
for (const c of out) {
  if (c.error) {
    console.log(`${c.name} :: ERROR ${JSON.stringify(c.error)}`);
  } else {
    console.log(`${c.name} :: META ${JSON.stringify(c.meta)} :: ROWS ${JSON.stringify(c.rows)}`);
    if (c.rows[4][1].includes('A header cell is empty.')) emptyHeaderFired += 1;
  }
}
console.log(`worked bytes: ${Buffer.byteLength(worked.input, 'utf8')}`);
console.log(`empty-header message fired in ${emptyHeaderFired} case(s)`);
console.log(`total cases: ${out.length}`);
