// Probe replicating src/tools/suite/data-extras.ts verbatim:
// detectDelimiter/parseCsv/toCsv (lines 3-46), the shared rows/headers
// setup (lines 293-301, csv-split-column error branch lines 294-296), and
// the csv-split-column branch (lines 364-376). Only differences: TypeScript
// types stripped; Blob/download absent in the branch anyway.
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

function splitColumn(input, values) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);

  // csv-split-column branch verbatim
  const colName = String(values.column || headers[0]);
  const ci = Math.max(0, headers.indexOf(colName) >= 0 ? headers.indexOf(colName) : Number(values.columnIndex) || 0);
  const parts = Math.max(2, Math.min(6, Math.round(Number(values.parts) || 2)));
  const outRows = [headers.flatMap((h, i) => (i === ci ? Array.from({ length: parts }, (_, p) => `${h}_${p + 1}`) : [h]))];
  for (const r of dataRows) {
    const cell = String(r[ci] ?? '');
    const chunks = cell.match(new RegExp(`[^\\s]{1,${Math.max(1, Math.ceil(cell.length / parts))}}`, 'g')) ?? [cell];
    const pieces = Array.from({ length: parts }, (_, p) => chunks[p] ?? '');
    outRows.push(r.flatMap((c, i) => (i === ci ? pieces : [c])));
  }
  const text = toCsv(outRows);
  return { meta: `Split “${headers[ci]}” into ${parts} column(s).`, text, rows: outRows.slice(0, 50), colName, ci, headers, parts };
}

const cases = [
  { name: 'worked example', input: 'full_name,city,score\nAlice Smith,New York,98\nBob Jones,Tokyo,85', values: { column: 'full_name', parts: 2 } },
  { name: 'default empty column splits first column', input: 'name,city\nAlice Smith,Paris', values: { column: '', parts: 2 } },
  { name: 'unknown column falls back to first', input: 'name,city\nAlice Smith,Paris', values: { column: 'missing', parts: 2 } },
  { name: 'case mismatch falls back to first', input: 'name,city\nAlice Smith,Paris', values: { column: 'Name', parts: 2 } },
  { name: 'untrimmed column name falls back to first', input: 'name,city\nAlice Smith,Paris', values: { column: 'city ', parts: 2 } },
  { name: 'three words into 2 drops third chunk', input: 'place,score\nNew York City,9', values: { column: 'place', parts: 2 } },
  { name: 'single word chopped by chunk size', input: 'name,score\nMadonna,9\nABCDEFGHIJ,8', values: { column: 'name', parts: 2 } },
  { name: 'single token parts 3', input: 'code,x\nABCDEFGHIJ,1', values: { column: 'code', parts: 3 } },
  { name: 'fewer chunks than parts padded empty', input: 'name,city\nAl Bo,Paris', values: { column: 'name', parts: 3 } },
  { name: 'empty split cell padded empty', input: 'name,city,score\n,Paris,9\nAlice Smith,Paris,8', values: { column: 'name', parts: 2 } },
  { name: 'whitespace-only split cell kept in first piece', input: 'name,city\n ,Paris', values: { column: 'name', parts: 2 } },
  { name: 'pipe is not a separator', input: 'tags,score\nred|blue|green,9', values: { column: 'tags', parts: 2 } },
  { name: 'hyphen and slash are not separators', input: 'ref,score\njean-luc-01,9\na/b/c,8', values: { column: 'ref', parts: 2 } },
  { name: 'quoted comma in source cell', input: 'note,city\n"Reyes, Amelia",Lisbon', values: { column: 'note', parts: 2 } },
  { name: 'quoted delimiter pipe cell unchanged as non-split column', input: 'note,tags\nhello,red|blue', values: { column: 'note', parts: 2 } },
  { name: 'parts clamped low 1 to 2', input: 'name,city\nAlice Smith,Paris', values: { column: 'name', parts: 1 } },
  { name: 'parts clamped high 9 to 6', input: 'name,city\nA1 B2 C3 D4 E5 F6 G7,Paris', values: { column: 'name', parts: 9 } },
  { name: 'parts 0 falls back to 2', input: 'name,city\nAlice Smith,Paris', values: { column: 'name', parts: 0 } },
  { name: 'parts empty null falls back to 2', input: 'name,city\nAlice Smith,Paris', values: { column: 'name', parts: null } },
  { name: 'parts fractional 2.6 rounds to 3', input: 'name,city\nAlice Mary Smith,Paris', values: { column: 'name', parts: 2.6 } },
  { name: 'header only no data rows', input: 'name,city\n', values: { column: 'name', parts: 2 } },
  { name: 'semicolon source detected on first line', input: 'name;city\nAlice Smith;Paris', values: { column: 'name', parts: 2 } },
  { name: 'other cells keep surrounding spaces', input: 'name,city\nAlice Smith,  Paris  ', values: { column: 'name', parts: 2 } },
  { name: 'split cell spaces dropped as separators', input: 'name,city\n  Alice   Smith  ,Paris', values: { column: 'name', parts: 2 } },
  { name: 'ragged short row missing split cell stays short', input: 'a,b,full_name\nx,y\np,q,Alice Smith', values: { column: 'full_name', parts: 2 } },
  { name: 'ragged long row extra cells kept', input: 'name,city\nAlice Smith,Paris,extra', values: { column: 'name', parts: 2 } },
  { name: 'duplicate headers first occurrence chosen', input: 'name,name,city\nAlice Smith,Bob Jones,Paris', values: { column: 'name', parts: 2 } },
  { name: 'empty first header fallback name', input: ',city\nAlice Smith,Paris', values: { column: '', parts: 2 } },
  { name: 'two empty headers fallback naming', input: ',,city\nAlice Smith,Bob Jones,Paris', values: { column: '', parts: 2 } },
  { name: 'tab inside cell is whitespace separator', input: 'name,city\n"Alice\tSmith",Paris', values: { column: 'name', parts: 2 } },
  { name: 'empty input error', input: '', values: { column: 'name', parts: 2 } },
  { name: 'whitespace-only input error', input: '  \n  \n', values: { column: 'name', parts: 2 } },
  { name: 'commas-only input error', input: ',,\n,,\n', values: { column: 'name', parts: 2 } },
  { name: 'blank rows dropped by parser', input: 'name,city\n\nAlice Smith,Paris\n,,\nBob Jones,Oslo', values: { column: 'name', parts: 2 } },
];

const results = cases.map((c) => {
  try {
    const out = splitColumn(c.input, c.values);
    return { name: c.name, input: c.input, values: c.values, meta: out.meta, text: out.text, ci: out.ci, headers: out.headers, parts: out.parts, error: null };
  } catch (e) {
    return { name: c.name, input: c.input, values: c.values, meta: null, text: null, ci: null, headers: null, parts: null, error: e.message };
  }
});

console.log(JSON.stringify(results, null, 2));
