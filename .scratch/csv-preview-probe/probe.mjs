// Probe for csv-preview: replicates src/tools/suite/data-suite.ts verbatim
// (detectDelimiter lines 4-18, parseCsv lines 20-63, csv-preview branch
// lines 301-311) and the row model rendered by
// src/tools/workbench-client.ts lines 155-170 (row 0 -> <th>, rest -> <td>,
// el.textContent = cell). processDataExtras (data-extras.ts) returns null
// for slug csv-preview in every path, so the data-suite branch is the
// operative one; its parser is line-for-line the same algorithm.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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

function preview(input, delimiter = 'auto') {
  if (!input.trim()) throw new Error('Paste CSV/TSV data to preview.');
  const delim = detectDelimiter(input, delimiter);
  const rows = parseCsv(input, delim);
  if (!rows.length) throw new Error('No CSV rows found.');
  const maxCols = Math.max(...rows.map((r) => r.length));
  return {
    meta: `${rows.length} row(s) × ${maxCols} column(s).`,
    rows: rows.slice(0, 200),
    fullRowCount: rows.length,
  };
}

// Rendered model: returned rows slice; renderer (workbench-client 160-167)
// emits one <tr> per returned row, <th> for rowIdx 0 else <td>,
// textContent = cell verbatim (no trim, no padding to maxCols).
function renderedModel(result) {
  return result.rows.map((row, idx) => ({
    tag: idx === 0 ? 'th' : 'td',
    cells: [...row],
  }));
}

const workedInput = [
  'name,city,note',
  '"Reyes, Amelia",Lisbon,"Said ""ready"""',
  'Jonas,Oslo,<b>Oslo</b> & fjord',
  'Priya,Porto,plain',
].join('\n');

const capRows = ['id,value'];
for (let i = 1; i <= 204; i += 1) capRows.push(`${i},v${i}`);

const caseDefs = [
  { name: 'worked example preview.csv', input: workedInput },
  { name: 'typed name/city/score', input: 'name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90' },
  { name: 'header only', input: 'name,city,score' },
  { name: 'single column no delimiter', input: 'word\napple\nbanana' },
  { name: 'auto semicolon first line', input: 'name;city;score\nAna;Porto;10\nBob;Oslo;20' },
  { name: 'explicit comma overrides semicolon auto', input: 'name;city;score\nAna;Porto;10', delimiter: ',' },
  { name: 'auto tab first line', input: 'name\tcity\tscore\nAna\tPorto\t10\nBob\tOslo\t20' },
  { name: 'explicit tab on comma input', input: 'name,city\nAna,Porto', delimiter: '\\t' },
  { name: 'explicit semicolon on semicolon input', input: 'a;b\n1;2', delimiter: ';' },
  { name: 'explicit pipe on pipe input', input: 'a|b\n1|2', delimiter: '|' },
  { name: 'tie comma vs semicolon first line', input: 'a,b;c\n1,2;3' },
  { name: 'first line comma later semicolons stay in cell', input: 'name,city\nAna;Porto\nBob;Oslo' },
  { name: 'quoted commas and doubled quotes', input: 'name,note\n"Reyes, Amelia","Said ""ready"""\nJonas,plain' },
  { name: 'quoted line break inside cell', input: 'name,note\nAna,"line1\nline2"\nBob,ok' },
  { name: 'ragged short and long rows', input: 'a,b,c\nx,y\np,q,r,s,t' },
  { name: 'leading blank and comma-only rows dropped', input: '\n,,\nname,score\nAna,10\n,,\nBob,20' },
  { name: 'spaces preserved no trimming', input: ' name , score \n Ana , 10 \nBob,20' },
  { name: 'empty and duplicate headers kept verbatim', input: ',score,\nAna,10,x\nBob,20,y' },
  { name: 'html-ish cells stay literal text', input: 'name,note\nAna,<b>bold</b> & plain\nBob,<script>alert(1)</script>\nCid,&amp; entity' },
  { name: 'CRLF line endings', input: 'name,score\r\nAna,10\r\nBob,20\r\n' },
  { name: 'CR only line endings explicit comma', input: 'name,score\rAna,10\rBob,20', delimiter: ',' },
  { name: 'quoted comma in first line counted for auto', input: '"a,b";c\n"x,y";3' },
  { name: 'row cap 205 parsed rows', input: capRows.join('\n') },
  { name: 'empty input', input: '' },
  { name: 'whitespace only', input: '  \n  \n' },
  { name: 'only comma-only rows', input: ',,\n,,\n' },
  { name: 'only quoted empty cells', input: '""\n""' },
  // Probe-only (not replayed live): BOM kept in first cell (no trim step),
  { name: 'PROBE ONLY BOM pasted at start', input: '\uFEFFname,score\nAna,10', probeOnly: true },
  { name: 'PROBE ONLY stray quote toggles quoting', input: 'name,note\nAna,say "hi, there\nBob,ok', probeOnly: true },
  { name: 'PROBE ONLY unclosed quote runs to end', input: 'name,note\nAna,"never closed, still here\nBob,ok', probeOnly: true },
  { name: 'PROBE ONLY CR only auto firstLine quirk', input: 'name;city\rAna;Porto;extra;more\rBob;Oslo', probeOnly: true },
  { name: 'PROBE ONLY CR only auto counts whole text', input: 'name,city\rAna;Porto;extra\rBob;Oslo', probeOnly: true },
];

const cases = caseDefs.map((def) => {
  const base = { name: def.name, input: def.input };
  if (def.delimiter !== undefined) base.delimiter = def.delimiter;
  if (def.probeOnly) base.probeOnly = true;
  try {
    const result = preview(def.input, def.delimiter ?? 'auto');
    base.meta = result.meta;
    base.rows = result.rows;
    base.fullRowCount = result.fullRowCount;
    base.rendered = renderedModel(result);
  } catch (err) {
    base.error = err.message;
  }
  return base;
});

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'csv-preview');
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify({ cases }, null, 2)}\n`);
writeFileSync(join(fixtureDir, 'preview.csv'), workedInput);

for (const c of cases) {
  if (c.error) console.log(`${c.name} :: ERROR ${JSON.stringify(c.error)}`);
  else console.log(`${c.name} :: meta=${JSON.stringify(c.meta)} fullRows=${c.fullRowCount} renderedRows=${c.rows.length} rendered=${JSON.stringify(c.rendered?.slice(0, 3))}${c.rows.length > 3 ? ' ...' : ''} last=${JSON.stringify(c.rows[c.rows.length - 1])}`);
}
console.log(`worked bytes=${Buffer.byteLength(workedInput, 'utf8')}`);
