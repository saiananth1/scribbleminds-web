// Probe for csv-studio: replicates verbatim from
// src/tools/suite/data-extras.ts:
//   detectDelimiter (lines 3-15), parseCsv (lines 17-37),
//   toCsv (lines 39-46), empty-rows error (lines 293-297, slug list),
//   headers/dataRows derivation (lines 300-301, for meta counting),
//   csv-studio branch (lines 462-472: trim each cell, dedupe whole
//   trimmed rows by join('\u0001') keeping first, toCsv comma,
//   meta `Studio clean: X -> Y data row(s)...` with actual arrow char,
//   rows slice(0,50), download cleaned.csv).
// package.json has no tsx, so TS cannot be imported directly; this port
// keeps identical JS semantics (String trim, join, includes).
// Workbench preview limits (600 lines / 120,000 chars text preview,
// Copy output full text, table from returned rows) live in
// src/tools/workbench-client.ts renderOutput and are spec-asserted
// structurally, not here.
import { writeFileSync } from 'node:fs';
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

function toCsv(rows, delimiter = ',') {
  return rows
    .map((row) => row.map((val) => {
      const s = String(val ?? '');
      return s.includes(delimiter) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delimiter))
    .join('\n');
}

function studio(input) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);
  // csv-studio branch verbatim (headers unused beyond dataRows count):
  const cleaned = rows.map((r) => r.map((c) => c.trim()));
  const deduped = cleaned.filter((r, i, arr) => i === 0 || arr.findIndex((x) => x.join('\u0001') === r.join('\u0001')) === i);
  const text = toCsv(deduped);
  return {
    meta: `Studio clean: ${dataRows.length} → ${Math.max(0, deduped.length - 1)} data row(s), trimmed + de-duplicated.`,
    text,
    rows: deduped.slice(0, 50),
    filename: 'cleaned.csv',
    headersUnused: headers,
  };
}

const WORKED_INPUT = [
  ' name , city , score ',
  '  Ana   Ruiz ,  Lisbon ,  88  ',
  'Ana   Ruiz,Lisbon,88',
  'ana   Ruiz,Lisbon,88',
  '',
  ',,',
  '"Ruiz, Ana",Porto,91',
].join('\n');

const inputs = [
  ['worked example', WORKED_INPUT],
  ['inner spaces preserved, spacing-only variant not duplicate', 'name,city\nAna   Ruiz,Lisbon\nAna Ruiz,Lisbon\nAna  Ruiz ,Lisbon'],
  ['surrounding-only duplicate removed', 'name,city\n  Ana , Lisbon \nAna,Lisbon\nAna ,Lisbon'],
  ['case variants kept', 'name,city\nAna,Lisbon\nana,Lisbon\nANA,Lisbon'],
  ['semicolon first line to comma output', 'name;city;score\nAna;Porto;10\n Ana ; Porto ; 10 '],
  ['tab first line', 'name\tcity\nAna\tPorto\nAna\tPorto'],
  ['pipe first line', 'name|city\nAna|Porto'],
  ['tie comma vs semicolon first line', 'a,b;c\n1,2;3'],
  ['blank first line falls back comma', '\nname;city\nAna;Porto'],
  ['quoted comma and doubled quotes', 'name,note\n"Reyes, Amelia","Said ""ready"" on Friday"'],
  ['quoted line break preserved inside quoted cell', 'name,note\nAna,"line1\nline2"\nBob,ok'],
  ['ragged rows and trailing empty distinction', 'a,b,c\nx,y\nx,y,\nx,y,z,w\nx,y'],
  ['duplicate header line later removed', 'name,city\nAna,Porto\nname,city\nBob,Oslo'],
  ['data row equal to header removed', 'name,city\nname,city\nAna,Porto'],
  ['empty header cell stays empty', ',city\nAna,Porto'],
  ['two empty header cells stay empty', ',score,\nAna,10,x'],
  ['header only', 'name,score'],
  ['header only with spaces trimmed', ' name , score '],
  ['single column', 'score\n 10 \n10\n20'],
  ['no delimiter first line single column', 'word\napple\napple\nbanana'],
  ['order unchanged no sort', 'name,score\nZoe,9\nAna,100\nBob,20'],
  ['values stay text 007 and 1.0', 'code,amount\n007,1.0\n 007 , 1.0 '],
  ['CRLF input LF output', 'name,score\r\nAna,10\r\nAna,10\r\n'],
  ['CR only endings', 'name,score\rAna,10\rBob,20'],
  ['BOM at start trimmed from first cell', '\uFEFFname,score\nAna,10'],
  ['quoted comma in first line counted for delimiter', '"a,b";c\n"x,y";3'],
  ['delimiter counting raw first line semicolons in quotes', '"a;b;c",x\n1,2'],
  ['stray quote mid-field', 'a"b,c\nd,e'],
  ['unclosed quote to end', '"abc,def\nxyz,123'],
  ['u0001 join-key collision', 'h1,h2\na\u0001b,c\na,b\u0001c'],
  ['empty input', ''],
  ['whitespace only', '  \n  \n'],
  ['only blank and comma-only rows', '\n,,\n,,\n'],
  ['leading blank lines dropped before first row', '\n\nname,score\nAna,10\nAna,10'],
  ['first line comma later semicolons stay text', 'name,city\nAna;Porto\nBob;Oslo'],
];

const cases = inputs.map(([name, input]) => {
  try {
    const out = studio(input);
    return { name, input, meta: out.meta, text: out.text, rows: out.rows, filename: out.filename, bytes: Buffer.byteLength(out.text, 'utf8'), inputBytes: Buffer.byteLength(input, 'utf8') };
  } catch (err) {
    return { name, input, error: err instanceof Error ? err.message : String(err), inputBytes: Buffer.byteLength(input, 'utf8') };
  }
});

const outPath = fileURLToPath(new URL('./cases.json', import.meta.url));
writeFileSync(outPath, JSON.stringify({ cases }, null, 2) + '\n');
for (const c of cases) {
  console.log(`\n== ${c.name} ==`);
  console.log(`inputBytes=${c.inputBytes} input=${JSON.stringify(c.input)}`);
  console.log(`delimiter=${JSON.stringify(detectDelimiter(c.input))} parsed=${JSON.stringify(parseCsv(c.input))}`);
  if (c.error) console.log(`error: ${c.error}`);
  else {
    console.log(`meta: ${c.meta}`);
    console.log(`textBytes=${c.bytes} filename=${c.filename} text=${JSON.stringify(c.text)}`);
    console.log(`rowsPreview=${JSON.stringify(c.rows)}`);
  }
}
console.log(`\nwrote ${outPath}`);
console.log(`worked input bytes ${Buffer.byteLength(WORKED_INPUT, 'utf8')} worked output bytes ${Buffer.byteLength(studio(WORKED_INPUT).text, 'utf8')}`);
