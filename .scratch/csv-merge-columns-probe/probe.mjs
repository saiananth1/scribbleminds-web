// Probe for csv-merge-columns: replicates VERBATIM the pipeline in
// src/tools/suite/data-extras.ts:
//   detectDelimiter (lines 3-15), parseCsv (17-37), toCsv (39-46),
//   the empty-rows refusal (293-299), headers derivation (300),
//   and the csv-merge-columns branch (379-392).
// Registry defaults (registry.ts:3911 makeJellyTool, FIELD_LABELS_JELLY :70-71):
//   input textarea; columns text initial ''; separator text initial ' ';
//   mergedName text initial 'combined'; keepOriginal checkbox initial true.
import { writeFileSync, mkdirSync } from 'node:fs';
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

// values.* as the workbench client collects them (workbench-client.ts collectValues):
// text inputs -> string value, checkbox -> boolean.
function mergeColumns(input, values) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);

  const separator = String(values.separator ?? ' ');
  const from = new Set(String(values.columns || headers.slice(0, 2).join(',')).split(',').map((s) => s.trim()).filter(Boolean));
  const keep = values.keepOriginal !== false;
  const pickedIdx = headers.map((h, i) => (from.has(h) ? i : -1)).filter((i) => i >= 0);
  const keptIdx = headers.map((h, i) => (keep || !pickedIdx.includes(i) ? i : -1)).filter((i) => i >= 0 && !pickedIdx.includes(i));
  const mergedName = String(values.mergedName || 'combined');
  const outRows = [[...keptIdx.map((i) => headers[i]), mergedName]];
  for (const r of dataRows) {
    outRows.push([...keptIdx.map((i) => r[i] ?? ''), pickedIdx.map((i) => r[i] ?? '').join(separator)]);
  }
  const text = toCsv(outRows);
  return { meta: `Merged ${pickedIdx.length} column(s) with separator “${separator}”.`, text, rows: outRows.slice(0, 50), pickedIdx, keptIdx, headers };
}

// ---- Cases -------------------------------------------------------------

const WORKED_INPUT = [
  'first,middle,last,city',
  'Ada,King,Lovelace,London',
  'Grace,,Hopper,Arlington',
  'Alan,,Turing,Bletchley',
  ',Katherine,Johnson,Hampton',
  ',,',
  '',
].join('\n');
const WORKED_VALUES = { columns: 'first,middle,last', separator: ' ', mergedName: 'full_name', keepOriginal: true };

const cases = [];
function run(name, input, values) {
  try {
    const r = mergeColumns(input, values);
    cases.push({ name, input, values, meta: r.meta, text: r.text, headers: r.headers, pickedIdx: r.pickedIdx, keptIdx: r.keptIdx });
    console.log(`\n=== ${name} ===`);
    console.log('headers:', JSON.stringify(r.headers), 'pickedIdx:', JSON.stringify(r.pickedIdx), 'keptIdx:', JSON.stringify(r.keptIdx));
    console.log('meta:', JSON.stringify(r.meta));
    console.log('text:', JSON.stringify(r.text));
  } catch (e) {
    cases.push({ name, input, values, error: e.message });
    console.log(`\n=== ${name} ===\nERROR: ${JSON.stringify(e.message)}`);
  }
  return cases[cases.length - 1];
}

const worked = run('worked (first,middle,last, sep space, full_name, keep=true)', WORKED_INPUT, WORKED_VALUES);
run('worked keepOriginal=false', WORKED_INPUT, { ...WORKED_VALUES, keepOriginal: false });
run('default columns blank -> first two headers', 'name,city,score\nAlice,New York,98\nBob,Tokyo,85', { columns: '', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('selection order ignored (last,first)', 'first,city,last\nAda,London,Lovelace', { columns: 'last,first', separator: '-', mergedName: 'x', keepOriginal: true });
run('three cols, quote-comma field, sep " | "', 'id,street,city,zip\n1,"57 Maiden Lane, Apt 4",New York,10001\n2,,Austin,73301', { columns: 'street,city,zip', separator: ' | ', mergedName: 'address', keepOriginal: true });
run('empty separator', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: '', mergedName: 'combined', keepOriginal: true });
run('comma separator triggers quoting', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: ',', mergedName: 'combined', keepOriginal: true });
run('unknown + case mismatch (First,missing,first)', 'first,city\nAda,London', { columns: 'First,missing,first', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('no match at all (nope)', 'first,city\nAda,London', { columns: 'nope', separator: '-', mergedName: 'combined', keepOriginal: true });
run('whitespace-only columns field', 'first,city,score\nAda,London,98', { columns: '   ', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('trailing empty picked cell', 'first,last,city\nAlan,,Paris', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('all picked cells empty, row kept by city', 'first,last,city\n,,Paris', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('mergedName empty -> combined', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: ' ', mergedName: '', keepOriginal: true });
run('mergedName with comma', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: ' ', mergedName: 'full,name', keepOriginal: true });
run('mergedName with surrounding spaces', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: ' ', mergedName: ' full ', keepOriginal: true });
run('header-only input', 'first,last\n', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('empty input', '', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('whitespace-only input', '  \n  \n', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('commas-only input', ',,\n,,\n', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('semicolon input', 'first;last;city\nAda;Lovelace;London', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('ragged rows (short missing, long extras dropped)', 'a,b,c\nx,y\np,q,r,EXTRA,more', { columns: 'b,c', separator: '-', mergedName: 'combined', keepOriginal: true });
run('header spaces trimmed, data spaces NOT trimmed', ' first , last , city \n Ada , Lovelace ,London', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('quoted newline inside picked cell', 'a,note,city\n1,"line1\nline2",Paris', { columns: 'a,note', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('two empty headers both become column1', ',,city\nx,y,Paris', { columns: 'column1', separator: '-', mergedName: 'combined', keepOriginal: true });
run('duplicate header names both picked', 'a,a,b\nx,y,z', { columns: 'a', separator: '-', mergedName: 'combined', keepOriginal: true });
run('duplicate name typed twice in columns', 'first,last,city\nAda,Lovelace,Paris', { columns: 'first,first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('single column picked (no separator inserted)', 'first,last,city\nAda,Lovelace,Paris', { columns: 'last', separator: '-', mergedName: 'combined', keepOriginal: true });
run('blank first line -> comma fallback', '\nfirst;last\nAda;Lovelace', { columns: 'first;last', separator: ' ', mergedName: 'combined', keepOriginal: true });
run('separator undefined (?? space)', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: undefined, mergedName: 'combined', keepOriginal: true });
run('separator multi-char not trimmed', 'first,last\nAda,Lovelace', { columns: 'first,last', separator: ' -- ', mergedName: 'combined', keepOriginal: true });
run('whitespace-only picked cell joins verbatim', 'first,last,city\n ,Lovelace,Paris', { columns: 'first,last', separator: '-', mergedName: 'combined', keepOriginal: true });
run('zero text cell joins as content', 'code,sub\n0,x', { columns: 'code,sub', separator: '-', mergedName: 'combined', keepOriginal: true });
run('trailing empty + all-empty picked in one paste', 'first,last,city\nAlan,,Paris\n,,London', { columns: 'first,last', separator: ' ', mergedName: 'combined', keepOriginal: true });

// ---- Fixtures + equivalence assertions ---------------------------------

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const fxDir = path.join(repo, 'tests', 'fixtures', 'examples', 'csv-merge-columns');
mkdirSync(fxDir, { recursive: true });
writeFileSync(path.join(fxDir, 'input.csv'), WORKED_INPUT);
writeFileSync(path.join(fxDir, 'merged.csv'), worked.text);
writeFileSync(path.join(here, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');

const byName = Object.fromEntries(cases.map((c) => [c.name, c]));
const assert = (cond, msg) => { if (!cond) { console.error('ASSERT FAILED:', msg); process.exitCode = 1; } else console.log('ok -', msg); };

assert(byName['worked (first,middle,last, sep space, full_name, keep=true)'].text === byName['worked keepOriginal=false'].text
  && byName['worked (first,middle,last, sep space, full_name, keep=true)'].meta === byName['worked keepOriginal=false'].meta,
  'keepOriginal true/false produce identical text+meta');
assert(worked.text === 'city,full_name\nLondon,Ada King Lovelace\nArlington,Grace  Hopper\nBletchley,Alan  Turing\nHampton, Katherine Johnson',
  'worked output exact (double space for empty middle, leading space for empty first)');
assert(!worked.text.endsWith('\n'), 'no trailing LF');
console.log('input bytes:', Buffer.byteLength(WORKED_INPUT), 'output bytes:', Buffer.byteLength(worked.text));
console.log('fixtures written to', fxDir);
