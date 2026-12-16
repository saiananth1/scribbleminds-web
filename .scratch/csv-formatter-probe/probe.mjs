// Probe for csv-formatter: replicates src/tools/suite/data-extras.ts
// detectDelimiter (lines 3-15), parseCsv (17-37), toCsv (39-46) and the
// csv-formatter branch (303-307) VERBATIM (only types dropped).
// data-suite.ts processDataSuite calls processDataExtras first, so this
// branch — not the data-suite csv-cleaner branch — is authoritative here.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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

function toCsv(rows, delimiter = ',') {
  return rows
    .map((row) => row.map((val) => {
      const s = String(val ?? '');
      return s.includes(delimiter) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delimiter))
    .join('\n');
}

function formatCsv(input, delimiterValue) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const delim = String(delimiterValue || ',') === '\\t' ? '\t' : String(delimiterValue || ',').slice(0, 1);
  const text = toCsv(rows.map((r) => r.map((c) => c.trim())), delim);
  return { meta: `Reformatted ${rows.length} row(s) with “${delim === '\t' ? 'TAB' : delim}” delimiter, trimmed cells, LF endings.`, text };
}

// --- Worked example (published fixtures) ---
const WORKED_INPUT = [
  ' name , city , note ',
  '  Alice   Smith , New   York , ready ',
  'Alice   Smith,New York,ready',
  '',
  ',,',
  ' "Reyes, Amelia" , Lisbon , "Said ""ready"" on Friday" ',
  'Bob,Porto',
].join('\n');

const cases = [];
function check(name, input, delimValue, expectedText, expectedMeta) {
  let got;
  try { got = formatCsv(input, delimValue); }
  catch (err) { got = { error: err.message }; }
  const okText = expectedText === undefined ? got.error === expectedMeta : got.text === expectedText;
  const okMeta = expectedText === undefined || expectedMeta === undefined || got.meta === expectedMeta;
  cases.push({ name, ok: okText && okMeta, got });
  console.log(`${okText && okMeta ? 'PASS' : 'MISMATCH'} ${name}`);
  console.log(`  in=${JSON.stringify(input)} delim=${JSON.stringify(delimValue)}`);
  console.log(`  got=${JSON.stringify(got)}`);
  if (!okText) console.log(`  expectedText=${JSON.stringify(expectedText)}`);
  if (!okMeta) console.log(`  expectedMeta=${JSON.stringify(expectedMeta)}`);
}

check('worked', WORKED_INPUT, ',',
  ['name,city,note',
   'Alice   Smith,New   York,ready',
   'Alice   Smith,New York,ready',
   '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
   'Bob,Porto'].join('\n'),
  'Reformatted 5 row(s) with “,” delimiter, trimmed cells, LF endings.');

check('semicolon input -> comma out (default)', 'name;city\nAna;Porto', ',',
  'name,city\nAna,Porto',
  'Reformatted 2 row(s) with “,” delimiter, trimmed cells, LF endings.');

check('comma input -> semicolon out, comma quotes dropped', 'name,city\n"Reyes, Amelia",Lisbon', ';',
  'name;city\nReyes, Amelia;Lisbon',
  'Reformatted 2 row(s) with “;” delimiter, trimmed cells, LF endings.');

check('comma input -> pipe out, pipe cell quoted', 'a,b\n"x|y",z', '|',
  'a|b\n"x|y"|z',
  'Reformatted 2 row(s) with “|” delimiter, trimmed cells, LF endings.');

check('comma input -> tab out', 'a,b\n"x\ty",z', '\\t',
  'a\tb\n"x\ty"\tz',
  'Reformatted 2 row(s) with “TAB” delimiter, trimmed cells, LF endings.');

check('tab input auto-detected -> comma out', 'name\tcity\nAna\tPorto', ',',
  'name,city\nAna,Porto');

check('worked -> semicolon out', WORKED_INPUT, ';',
  ['name;city;note',
   'Alice   Smith;New   York;ready',
   'Alice   Smith;New York;ready',
   'Reyes, Amelia;Lisbon;"Said ""ready"" on Friday"',
   'Bob;Porto'].join('\n'),
  'Reformatted 5 row(s) with “;” delimiter, trimmed cells, LF endings.');

check('blank first line falls back to comma', '\nname;city\nAna;Porto', ',',
  'name;city\nAna;Porto');

check('tie comma vs semicolon -> comma wins', 'a,b;c\nx,y;z', ',',
  'a,b;c\nx,y;z');

check('tie tab vs semicolon -> tab wins (earlier candidate)', 'a\tb;c\nx\ty;z', ',',
  'a,b;c\nx,y;z');

check('quoted semicolons counted raw in first line', '"a;b;c",x\n1,2', ',',
  '"a;b;c,x"\n"1,2"');

check('stray quote toggles mid-field', 'a"b,c\nd,e', ',',
  '"ab,c\nd,e"');

check('unclosed quote swallows rest', '"abc,def\nxyz,123', ',',
  '"abc,def\nxyz,123"');

check('quoted line break preserved and re-quoted', 'name,note\n"line1\nline2",z', ',',
  'name,note\n"line1\nline2",z');

check('quoted CRLF line break preserved', '"a\r\nb",z\nx,y', ',',
  '"a\r\nb",z\nx,y');

check('CR-only cell inside quotes: quoting rule checks LF only', '"a\rb",z\nx,y', ',',
  'a\rb,z\nx,y');

check('inner spaces/tabs preserved, ends trimmed', '  a \t b  ,  c  ', ',',
  'a \t b,c');

check('duplicates kept, numbers as text', '  a   b ,007,1.0\n  a   b ,007,1.0', ',',
  'a   b,007,1.0\na   b,007,1.0');

check('empty header cell stays empty', ',city\n,Porto', ',',
  ',city\n,Porto');

check('unicode passthrough + NBSP trim', 'café,東京\n Ana ,Porto', ',',
  'café,東京\nAna,Porto');

check('BOM trimmed from first cell', '﻿name,city\nAna,Porto', ',',
  'name,city\nAna,Porto');

check('CRLF and CR inputs -> LF, no trailing LF', 'a,b\r\nx,y\rz,w\n', ',',
  'a,b\nx,y\nz,w');

check('empty input refused', '', ',', undefined, 'Enter CSV text (or import a .csv file) first.');
check('whitespace-only refused', '  \n  \n', ',', undefined, 'Enter CSV text (or import a .csv file) first.');
check('commas-only refused', ',,\n,,\n', ',', undefined, 'Enter CSV text (or import a .csv file) first.');
check('spaces/commas all-empty cells refused', ' , , \n , , ', ',', undefined, 'Enter CSV text (or import a .csv file) first.');

// Published fixtures from the worked case.
const worked = formatCsv(WORKED_INPUT, ',');
const fixDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'csv-formatter');
await mkdir(fixDir, { recursive: true });
await writeFile(path.join(fixDir, 'messy.csv'), WORKED_INPUT, 'utf-8');
await writeFile(path.join(fixDir, 'formatted.csv'), worked.text, 'utf-8');
console.log(`fixtures: messy.csv=${Buffer.byteLength(WORKED_INPUT)} bytes formatted.csv=${Buffer.byteLength(worked.text)} bytes trailingLF=${worked.text.endsWith('\n')}`);
console.log(`cases=${cases.length} mismatches=${cases.filter((c) => !c.ok).length}`);
