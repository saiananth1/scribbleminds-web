import nodeProcess from 'node:process';
// Verbatim replication of src/tools/suite/data-extras.ts:
// detectDelimiter (lines 3-15), parseCsv (17-37), toCsv (39-46),
// the rows.length refusal (293-299), headers line (300),
// and the csv-sort-filter branch (394-408).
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

function process(input, values) {
  const rows = parseCsv(input);
  if (!rows.length) {
    throw new Error('Enter CSV text (or import a .csv file) first.');
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);

  const sortName = String(values.sortColumn || headers[0]);
  const ci = Math.max(0, headers.indexOf(sortName));
  const dir = String(values.direction || 'asc') === 'desc' ? -1 : 1;
  const filterText = String(values.filterText || '').toLowerCase();
  const numeric = dataRows.every((r) => !String(r[ci] ?? '').trim() || Number.isFinite(Number(r[ci])));
  let out = [...dataRows].sort((a, b) => {
    const av = String(a[ci] ?? '');
    const bv = String(b[ci] ?? '');
    return dir * (numeric ? Number(av) - Number(bv) : av.localeCompare(bv));
  });
  if (filterText) out = out.filter((r) => r.join(' ').toLowerCase().includes(filterText));
  const text = toCsv([headers, ...out]);
  return {
    numeric,
    ci,
    sortName,
    dir,
    filterTextStored: filterText,
    meta: `Sorted by “${headers[ci]}” (${dir === 1 ? 'ascending' : 'descending'}), ${out.length} row(s)${filterText ? ` matching “${filterText}”` : ''}.`,
    text,
    rows: [headers, ...out].slice(0, 50),
    fullRowsCount: [headers, ...out].length,
  };
}

const WORKED_INPUT = [
  'name,city,score',
  'Maya Chen,Berlin,72',
  'Marcus Wright,London,91',
  'Priya Nair,Tokyo,88',
  'Elena Rossi,Berlin,95',
  'Noor Haddad,Berlin,58',
].join('\n');

const cases = [
  { name: 'worked example', input: WORKED_INPUT, values: { sortColumn: 'score', direction: 'desc', filterText: 'Berlin' } },
  { name: 'worked example no filter', input: WORKED_INPUT, values: { sortColumn: 'score', direction: 'desc', filterText: '' } },
  { name: 'numeric ascending 9 10 100 2 negative decimal blank', input: 'item,score\nten,10\nnine,9\nhundred,100\ntwo,2\nneg,-5\nfrac,2.5\nblank,\nspaces, \nzero,0', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'numeric descending same', input: 'item,score\nten,10\nnine,9\nhundred,100\ntwo,2\nneg,-5\nfrac,2.5\nblank,\nspaces, \nzero,0', values: { sortColumn: 'score', direction: 'desc', filterText: '' } },
  { name: 'text ascending names', input: 'name,score\nbanana,10\nApple,2\ncherry,100\nZed,7', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'text descending names', input: 'name,score\nbanana,10\nApple,2\ncherry,100\nZed,7', values: { sortColumn: 'name', direction: 'desc', filterText: '' } },
  { name: 'mixed numeric and text column falls back to text', input: 'item,code\nten,10\ntwo,2\nword,x\nnine,9', values: { sortColumn: 'code', direction: 'asc', filterText: '' } },
  { name: 'mixed column descending', input: 'item,code\nten,10\ntwo,2\nword,x\nnine,9', values: { sortColumn: 'code', direction: 'desc', filterText: '' } },
  { name: 'one Infinity cell flips column to text', input: 'item,score\nbig,Infinity\nten,10\ntwo,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'scientific and hex-looking cells are Number-finite', input: 'item,score\nkilo,1e3\nhex,0x10\nten,10\ntwo,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'dates are text mode', input: 'item,day\nlater,2024-03-05\nearly,2023-12-31\nmid,2024-01-15', values: { sortColumn: 'day', direction: 'asc', filterText: '' } },
  { name: 'ties ascending keep input order', input: 'name,team,score\nAna,Red,50\nBo,Blue,50\nCy,Red,50\nDi,Blue,10', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'ties descending keep input order', input: 'name,team,score\nAna,Red,50\nBo,Blue,50\nCy,Red,50\nDi,Blue,10', values: { sortColumn: 'score', direction: 'desc', filterText: '' } },
  { name: 'text ties with case variants ascending', input: 'name,v\napple,1\nApple,2\nAPPLE,3\nbanana,4', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'empty sort column defaults to first column', input: 'score,name\n10,Zed\n2,Ana\n100,Bo', values: { sortColumn: '', direction: 'asc', filterText: '' } },
  { name: 'unknown sort column falls back to first column', input: 'name,score\nZed,10\nAna,2\nBo,100', values: { sortColumn: 'nope', direction: 'asc', filterText: '' } },
  { name: 'case-mismatched sort column falls back to first column', input: 'name,score\nZed,10\nAna,2\nBo,100', values: { sortColumn: 'Score', direction: 'asc', filterText: '' } },
  { name: 'space-padded sort column falls back to first column', input: 'name,score\nZed,10\nAna,2\nBo,100', values: { sortColumn: ' score', direction: 'asc', filterText: '' } },
  { name: 'first row is always header excluded from sort and filter', input: '9,10\n100,2\n3,4', values: { sortColumn: '', direction: 'asc', filterText: '9' } },
  { name: 'filter matches only header text gives zero data rows', input: 'name,city\nAna,Porto\nBo,Lima', values: { sortColumn: 'name', direction: 'asc', filterText: 'city' } },
  { name: 'filter case-insensitive substring any column', input: 'name,city,note\nAna,Porto,Ready\nBo,Lima,pending\nCy,Porto,READy-now', values: { sortColumn: 'name', direction: 'asc', filterText: 'READY' } },
  { name: 'filter crosses cell boundary via single-space join', input: 'first,last\nNew,York\nNewark,Yorktown\nOld,Town', values: { sortColumn: 'first', direction: 'asc', filterText: 'w Yo' } },
  { name: 'filter with leading space is not trimmed', input: 'name,city\nAna,Berlin\nBerlin,OnlyFirst\nBo,Paris', values: { sortColumn: 'name', direction: 'asc', filterText: ' Berlin' } },
  { name: 'filter spaces only', input: 'name,city\nAna,Berlin\nSingle\nBo,Paris', values: { sortColumn: 'name', direction: 'asc', filterText: ' ' } },
  { name: 'filter no match still outputs header', input: 'name,city\nAna,Porto\nBo,Lima', values: { sortColumn: 'name', direction: 'asc', filterText: 'zzz' } },
  { name: 'ragged short and long rows numeric sort', input: 'name,score,extra\nZed,10\nAna\nBo,2,x,y\nCy,5', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'ragged short rows text sort', input: 'name,city\nZed\nAna,Porto\nBo,Lima,extra', values: { sortColumn: 'city', direction: 'asc', filterText: '' } },
  { name: 'header trimming and empty header fallback single', input: ' name ,,score \nAna,x,10\nBo,y,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'two empty headers fallback naming', input: ',,score\nAna,x,10\nBo,y,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'duplicate header names indexOf picks first match', input: 'name,name\nZed,10\nAna,2', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'semicolon first line comma output', input: 'name;score\nZed;10\nAna;2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'tab first line comma output', input: 'name\tscore\nZed\t10\nAna\t2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'blank first line falls back to comma', input: '\nname;score\nZed;10\nAna;2', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'header only', input: 'name,score', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'header only with filter', input: 'name,score', values: { sortColumn: 'score', direction: 'asc', filterText: 'ana' } },
  { name: 'quoted comma and doubled quote survive sort', input: 'name,note\n"Reyes, Amelia","Said ""ready"""\nAna,plain', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'data cell spaces preserved and numeric Number handles spaces', input: 'name,score\n Ana , 10 \nBo,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'CRLF input LF output', input: 'name,score\r\nZed,10\r\nAna,2\r\n', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'leading-zero and decimal text preserved numeric order', input: 'item,code\nb,010\na,007\nc,1.0\nd,03', values: { sortColumn: 'code', direction: 'asc', filterText: '' } },
  { name: 'empty input', input: '', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'whitespace only', input: '  \n  \n', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'commas only', input: ',,\n,,\n', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'stray quote swallows following delimiter', input: 'a"b,c\nd,e', values: { sortColumn: '', direction: 'asc', filterText: '' } },
  { name: 'unclosed quote swallows rest', input: 'name,score\n"abc,10\nxyz,2', values: { sortColumn: 'name', direction: 'asc', filterText: '' } },
  { name: 'invalid direction value treated ascending in processor', input: 'name,score\nZed,10\nAna,2', values: { sortColumn: 'score', direction: 'sideways', filterText: '' } },
  { name: 'BOM at start header trim check', input: '\uFEFFname,score\nZed,10\nAna,2', values: { sortColumn: 'score', direction: 'asc', filterText: '' } },
  { name: 'accessor text Item 2 vs Item 10 localeCompare no numeric option', input: 'item,v\nItem 10,1\nItem 2,2\nItem 1,3', values: { sortColumn: 'item', direction: 'asc', filterText: '' } },
];

const results = cases.map((c) => {
  try {
    const r = process(c.input, c.values);
    return { name: c.name, input: c.input, values: c.values, numeric: r.numeric, ci: r.ci, meta: r.meta, text: r.text, rows: r.rows, fullRowsCount: r.fullRowsCount };
  } catch (e) {
    return { name: c.name, input: c.input, values: c.values, error: e.message };
  }
});

// 60-row cap probe
const manyInput = ['name,score', ...Array.from({ length: 60 }, (_, i) => `row${String(60 - i).padStart(2, '0')},${60 - i}`)].join('\n');
const many = process(manyInput, { sortColumn: 'score', direction: 'asc', filterText: '' });
console.log('many60 numeric=', many.numeric, 'meta=', many.meta, 'rowsLen=', many.rows.length, 'fullRows=', many.fullRowsCount, 'textLines=', many.text.split('\n').length, 'first=', many.rows[1], 'lastPreview=', many.rows[49]);

console.log('localeCompare checks:');
for (const [a,b] of [['apple','Apple'],['Apple','banana'],['banana','Zed'],['10','2'],['','a'],['Item 2','Item 10'],['Élan','Zed'],['a','B']]) {
  console.log(JSON.stringify(a), 'vs', JSON.stringify(b), '=', a.localeCompare(b));
}
console.log('Number checks:', ['',' ','0x10','1e3','Infinity','-Infinity','NaN','12a','$5','2024-01-05',' 42 ','007','010','.5','5.','+3','1_000'].map(s=>[s, Number(s), Number.isFinite(Number(s))]));
console.log('BOM trim:', JSON.stringify('\uFEFFname'.trim()), JSON.stringify('﻿name'.trim()));

for (const r of results) {
  console.log('\n=== ' + r.name + ' ===');
  console.log('values=', JSON.stringify(r.values));
  if (r.error) console.log('ERROR:', r.error);
  else {
    console.log('numeric=', r.numeric, 'ci=', r.ci);
    console.log('meta=', r.meta);
    console.log('text=' + JSON.stringify(r.text));
    console.log('rowsLen=', r.rows.length);
  }
}

// Write cases.json fixture (probe-generated) if requested via env
if (nodeProcess.env.WRITE_FIXTURES) {
  const fs = await import('node:fs');
  const worked = results[0];
  fs.writeFileSync(new URL('../../tests/fixtures/examples/csv-sort-filter/unsorted.csv', import.meta.url), WORKED_INPUT);
  fs.writeFileSync(new URL('../../tests/fixtures/examples/csv-sort-filter/sorted.csv', import.meta.url), worked.text);
  fs.writeFileSync(new URL('../../tests/fixtures/examples/csv-sort-filter/cases.json', import.meta.url), JSON.stringify({ cases: results, many60: { meta: many.meta, rowsLen: many.rows.length, fullRowsCount: many.fullRowsCount, textLines: many.text.split('\n').length } }, null, 2) + '\n');
  console.log('\nWROTE FIXTURES worked bytes in=', WORKED_INPUT.length, 'out=', worked.text.length);
}
