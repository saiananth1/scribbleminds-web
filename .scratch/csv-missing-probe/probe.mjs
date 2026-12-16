// Replicates src/tools/suite/data-extras.ts verbatim for csv-missing:
// detectDelimiter lines 3-15, parseCsv lines 17-37, shared header/error
// lines 293-301, csv-missing branch lines 328-335.
// Plain Node port: identical JS semantics (trim, toFixed, indexOf, String).
import { writeFileSync, mkdirSync } from 'node:fs';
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

function processCsvMissing(input) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);
  const counts = headers.map((h, ci) => dataRows.filter((r) => !String(r[ci] ?? '').trim()).length);
  const totalMissing = counts.reduce((a, b) => a + b, 0);
  return {
    meta: `${totalMissing} empty cell(s) across ${dataRows.length} row(s).`,
    rows: [['Column', 'Empty', 'Filled', 'Missing %'], ...headers.map((h, i) => [h, String(counts[i]), String(dataRows.length - counts[i]), dataRows.length ? `${((counts[i] / dataRows.length) * 100).toFixed(1)}%` : '—'])],
  };
}

const worked = [
  'name,email,phone,note',
  '"Ana Lima",ana@example.com,555-0101,ok',
  'Wei Chen,,N/A,  ',
  'Pat Lee,pat@example.com,,ok',
  'Sam Roy,sam@example.com,617-555-0144,',
].join('\n');

const casesInput = [
  { name: 'worked example gaps.csv', input: worked },
  { name: 'empty cells only', input: 'name,city,score\nAna,Porto,10\nBob,,20\nCid,Oslo,' },
  { name: 'whitespace-only cells count empty', input: 'name,score\nAna,10\nBob,  \nCid,\t\nDee,40' },
  { name: 'sentinels N/A null dash NA NaN are filled', input: 'id,value\na,N/A\nb,null\nc,-\nd,NA\ne,NaN\nf,0\ng,false' },
  { name: 'quoted empty cell', input: 'name,note\nAna,""\nBob,hi' },
  { name: 'ragged short and long rows', input: 'a,b,c\nx,y\np,q,r,s,t' },
  { name: 'all-empty row dropped by parser', input: 'name,score\nAna,10\n,\nBob,20' },
  { name: 'blank line between data rows dropped', input: 'name,score\nAna,10\n\nBob,20' },
  { name: 'all-empty column', input: 'id,score,note\na,10,\nb,20,' },
  { name: 'header only', input: 'name,score' },
  { name: 'single data row with a gap', input: 'name,score\nAna,' },
  { name: 'percentage thirds rounding', input: 'a,b,c\n1,,x\n,2,\n3,4,5' },
  { name: 'percentage sixths rounding', input: 'a,b\n1,\n2,2\n3,3\n4,4\n5,5\n6,6' },
  { name: 'complete rows no gaps', input: 'name,city\nAna,Porto\nBob,Oslo' },
  { name: 'single column file', input: 'score\n10\n\n30' },
  { name: 'semicolon first line', input: 'name;city;score\nAna;Porto;10\nBob;;20' },
  { name: 'tab first line', input: 'name\tcity\nAna\tPorto\nBob\t' },
  { name: 'tie comma vs semicolon first line', input: 'a,b;c\n1,2;3' },
  { name: 'first line comma later lines semicolons', input: 'name,city\nAna;Porto\nBob;Oslo' },
  { name: 'quoted comma in first line counted', input: '"a,b";c\n"x,y";3' },
  { name: 'quoted commas and doubled quotes', input: 'name,note\n"Reyes, Amelia","Said ""ready"""\nJonas,' },
  { name: 'leading blank lines dropped', input: '\n\nname,score\nAna,\nBob,20' },
  { name: 'empty headers duplicated', input: ',score,\nAna,10,x\nBob,,y' },
  { name: 'duplicate headers kept separate', input: 'name,name,score\nAna,Anon,10\n,Anon,' },
  { name: 'header trimmed', input: ' name , score \nAna,10\nBob,' },
  { name: 'CRLF line endings', input: 'name,score\r\nAna,\r\nBob,20\r\n' },
  { name: 'CR only line endings', input: 'name,score\rAna,\rBob,20' },
  { name: 'BOM pasted at start', input: '\uFEFFname,score\nAna,\nBob,20' },
  { name: 'no delimiter in first line', input: 'word\napple\n\nbanana' },
  { name: 'empty input', input: '' },
  { name: 'whitespace only', input: '  \n  \n' },
  { name: 'only blank and comma-only rows', input: '\n,,\n\n' },
  // Probe-only cases (not replayed live): quoted break, stray/unclosed quotes, trailing spaces cell in worked already.
  { name: 'quoted line break inside cell', input: 'name,note\nAna,"line1\nline2"\nBob,' },
  { name: 'stray quote mid-field toggles quotes', input: 'name,note\nAna,say "hi, there\nBob,ok' },
  { name: 'unclosed quote runs to end', input: 'name,note\nAna,"never closed, still here\nBob,ok' },
];

const cases = casesInput.map((c) => {
  try {
    const out = processCsvMissing(c.input);
    return { name: c.name, input: c.input, meta: out.meta, rows: out.rows };
  } catch (e) {
    return { name: c.name, input: c.input, error: e.message };
  }
});

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'csv-missing', 'cases.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ cases }, null, 2) + '\n');
// Also write worked example file (no trailing newline) beside cases.json
writeFileSync(join(dirname(outPath), 'gaps.csv'), worked);

for (const c of cases) {
  console.log(`--- ${c.name}`);
  if (c.error) console.log('error:', c.error);
  else { console.log('meta:', c.meta); console.log(JSON.stringify(c.rows)); }
}
console.log('worked bytes:', Buffer.byteLength(worked, 'utf8'));
console.log('wrote', outPath);
