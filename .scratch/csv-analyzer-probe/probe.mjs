// Probe for csv-analyzer: replicates verbatim (logic copied) from
// src/tools/suite/data-extras.ts:
//   detectDelimiter (lines 3-15), parseCsv (lines 17-37),
//   percentile (lines 52-58), and the csv-analyzer branch (lines 293-362,
//   incl. headers derivation at line 300 and empty-rows error at 295-296).
// package.json has no tsx, so the TS processor cannot be imported directly;
// this port keeps the same JS semantics (Number, String, indexOf, trim).
import { readFileSync, writeFileSync } from 'node:fs';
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

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function analyze(input) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);
  const summaries = headers.map((h, ci) => {
    const values = dataRows.map((r) => String(r[ci] ?? '').trim());
    const nums = values.map(Number).filter((n) => Number.isFinite(n) && String(values[values.indexOf(String(n))] ?? '') !== '');
    const numeric = values.filter((v) => v !== '' && Number.isFinite(Number(v))).length;
    const isNum = numeric > values.filter(Boolean).length * 0.8 && numeric > 0;
    const sortedNums = [...nums].sort((a, b) => a - b);
    const mean = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    const distinct = new Set(values).size;
    return {
      h,
      type: isNum ? 'number' : 'text',
      count: values.filter(Boolean).length,
      missing: values.filter((v) => !v).length,
      distinct,
      min: isNum ? String(Math.min(...nums)) : '—',
      max: isNum ? String(Math.max(...nums)) : '—',
      mean: isNum ? mean.toFixed(2) : '—',
      median: isNum ? percentile(sortedNums, 50).toFixed(2) : '—',
    };
  });
  return {
    meta: `${headers.length} column(s) · ${dataRows.length} data row(s).`,
    rows: [['Column', 'Type', 'Filled', 'Missing', 'Distinct', 'Min', 'Max', 'Mean', 'Median'], ...summaries.map((s) => [s.h, s.type, String(s.count), String(s.missing), String(s.distinct), s.min, s.max, s.mean, s.median])],
  };
}

const workedInput = readFileSync(fileURLToPath(new URL('../../tests/fixtures/examples/csv-analyzer/scores.csv', import.meta.url)), 'utf8');

const inputs = [
  ['worked example scores.csv', workedInput],
  ['typed name/city/score', 'name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90'],
  ['mixed 4 of 5 numeric (80% boundary)', 'id,score\na,10\nb,20\nc,30\nd,40\ne,oops'],
  ['mixed 5 of 6 numeric (above 80%)', 'id,score\na,10\nb,20\nc,30\nd,40\ne,50\nf,oops'],
  ['missing cells and whitespace cell', 'name,score\nAna,10\nBob,\nCid,  \nDee,30'],
  ['quoted commas and doubled quotes', 'name,note\n"Reyes, Amelia","Said ""ready"""\nJonas,plain'],
  ['single data row', 'name,score\nAna,42'],
  ['header only', 'name,score'],
  ['empty input', ''],
  ['whitespace only', '  \n  \n'],
  ['only blank and comma-only rows', '\n,,\n\n'],
  ['leading blank lines dropped', '\n\nname,score\nAna,10\nBob,20'],
  ['ragged short and long rows', 'a,b,c\nx,y\np,q,r,s,t'],
  ['semicolon first line', 'name;city;score\nAna;Porto;10\nBob;Oslo;20'],
  ['tab first line', 'name\tcity\tscore\nAna\tPorto\t10\nBob\tOslo\t20'],
  ['pipe first line', 'name|city|score\nAna|Porto|10\nBob|Oslo|20'],
  ['tie comma vs semicolon first line', 'a,b;c\n1,2;3'],
  ['first line comma, later lines semicolons', 'name,city\nAna;Porto\nBob;Oslo'],
  ['quoted comma in first line counted', '"a,b";c\n"x,y";3'],
  ['CRLF line endings', 'name,score\r\nAna,10\r\nBob,20\r\n'],
  ['CR only line endings', 'name,score\rAna,10\rBob,20'],
  ['quoted line break', 'name,note\nAna,"line1\nline2"\nBob,ok'],
  ['stray quote mid-field toggles quotes', 'name,note\nAna,say "hi, there\nBob,ok'],
  ['unclosed quote runs to end', 'name,note\nAna,"never closed, still here\nBob,ok'],
  ['BOM pasted at start', '﻿name,score\nAna,10\nBob,20'],
  ['empty headers duplicated', ',score,\nAna,10,x\nBob,20,y'],
  ['blank-space header name', ' ,score\nAna,10\nBob,20'],
  ['duplicate headers kept separate', 'name,name,score\nAna,Anon,10\nBob,Bob,20'],
  ['header trimmed, values trimmed', ' name , score \n Ana , 10 \nBob,20'],
  ['dates and booleans are text', 'joined,active\n2024-01-15,true\n2024-02-20,false'],
  ['sentinels N/A null dash are filled', 'name,score\nAna,N/A\nBob,null\nCid,-\nDee,40'],
  ['1e3 only numeric column', 'id,amount\na,1e3\nb,2e3'],
  ['dot-five with 1', 'id,amount\na,.5\nb,1\nc,2'],
  ['leading zero 010 column', 'id,code\na,010\nb,020'],
  ['plain 10 and 010 mixed', 'id,code\na,10\nb,010\nc,30'],
  ['zero plus empty double-count check', 'id,score\na,0\nb,\nc,10'],
  ['empty column all missing', 'id,score,note\na,10,\nb,20,'],
  ['even count median interpolation', 'id,amount\na,10\nb,20\nc,30\nd,100'],
  ['negative and decimal numbers', 'id,amount\na,-2.5\nb,7.25\nc,0'],
  ['hex-looking value', 'id,amount\na,0x10\nb,20'],
  ['single column file', 'score\n10\n20\n30'],
  ['no delimiter in first line', 'word\napple\nbanana'],
  ['space-separated stays one column', 'name city score\nAna Porto 10'],
];

const cases = inputs.map(([name, input]) => {
  try {
    const { meta, rows } = analyze(input);
    return { name, input, meta, rows };
  } catch (err) {
    return { name, input, error: err instanceof Error ? err.message : String(err) };
  }
});

const outPath = fileURLToPath(new URL('./cases.json', import.meta.url));
writeFileSync(outPath, JSON.stringify({ cases }, null, 2) + '\n');
for (const c of cases) {
  console.log(`\n== ${c.name} ==`);
  console.log(`input: ${JSON.stringify(c.input)}`);
  console.log(`delimiter: ${JSON.stringify(detectDelimiter(c.input))}  parsedRows: ${JSON.stringify(parseCsv(c.input))}`);
  if (c.error) console.log(`error: ${c.error}`);
  else { console.log(`meta: ${c.meta}`); for (const r of c.rows) console.log(r.join(' | ')); }
}
console.log(`\nwrote ${outPath}`);
