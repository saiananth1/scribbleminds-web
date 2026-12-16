// Probe for csv-delimiter-converter.
//
// Equivalence: detectDelimiter / parseCsv / toCsv below are copied verbatim from
// src/tools/suite/data-suite.ts (lines 4-78), and convert() replicates that
// file's csv-delimiter-converter branch (lines 498-504) verbatim, including
// the '\\t' select-value to real-tab mapping and the `Converted N row(s).`
// meta line. processDataExtras (src/tools/suite/data-extras.ts) returns null
// for this slug (not handled there; the empty-rows throw list does not include
// it), so the data-suite branch is the only conversion that runs. The duplicate
// parse/serialise helpers in data-extras.ts have identical semantics.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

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

function convert(input, toDelimiterValue) {
  const inDelim = detectDelimiter(input, 'auto');
  const outDelim = String(toDelimiterValue || ';') === '\\t' ? '\t' : String(toDelimiterValue || ';');
  const rows = parseCsv(input, inDelim);
  const out = toCsv(rows, outDelim);
  return {
    detected: inDelim === '\t' ? '\\t' : inDelim,
    rows,
    out,
    meta: `Converted ${rows.length} row(s).`,
  };
}

// Hand-derived cases. `toDelimiter` is the <select> value verbatim from the
// registry (';', '|', ',', '\\t'); `detected` is the auto-detected source
// delimiter ('\\t' shown escaped). live:false cases are processor-only:
// a pasted BOM / lone CR cannot be relied on through a textarea (the HTML
// textarea value setter normalises CR/CRLF to LF), so they document the
// parser/serialiser rules without a browser replay.
const CASES = [
  {
    name: 'comma to semicolon with quoted commas',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input:
      'name,city,note\n'
      + '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"\n'
      + 'Jonas,Oslo,plain\n',
    expected:
      'name;city;note\n'
      + 'Reyes, Amelia;Lisbon;"Said ""ready"" on Friday"\n'
      + 'Jonas;Oslo;plain',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'comma to tab quotes only the tab-bearing field',
    live: true,
    toDelimiter: '\\t',
    detected: ',',
    input: 'name,note\nAna,"has\ttab"\nBob,"has,comma"',
    expected: 'name\tnote\nAna\t"has\ttab"\nBob\thas,comma',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'semicolon to comma',
    live: true,
    toDelimiter: ',',
    detected: ';',
    input: 'name;city;note\n"Ana; Maria";Porto;"paid, in full"\nBob;Oslo;plain',
    expected: 'name,city,note\nAna; Maria,Porto,"paid, in full"\nBob,Oslo,plain',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'tab to pipe quotes the pipe-bearing field',
    live: true,
    toDelimiter: '|',
    detected: '\\t',
    input: 'name\tcity\tnote\nAna\tPorto\t"a|b"\nBob\tOslo\tplain',
    expected: 'name|city|note\nAna|Porto|"a|b"\nBob|Oslo|plain',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'pipe to semicolon keeps leading zeros as text',
    live: true,
    toDelimiter: ';',
    detected: '|',
    input: 'code|city|note\n00123|Porto|"Ana|Maria"',
    expected: 'code;city;note\n00123;Porto;Ana|Maria',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'embedded quotes and newline in fields',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: 'id,note\n1,"line1\nline2"\n2,"say ""hi"""\n3,plain',
    expected: 'id;note\n1;"line1\nline2"\n2;"say ""hi"""\n3;plain',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'ragged rows, blank and all-empty rows dropped, spaces kept',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: 'a,b,c\nx,y\n\n1,2,3,4\n,,\n  spaced  ,ok',
    expected: 'a;b;c\nx;y\n1;2;3;4\n  spaced  ;ok',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'CRLF input becomes LF output with no trailing newline',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: 'name,city\r\nAna,Porto\r\nBob,Oslo\r\n',
    expected: 'name;city\nAna;Porto\nBob;Oslo',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'first-line tie keeps comma even inside quotes',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: '"a,b";name\n"x,y";Bob',
    expected: '"a,b;name"\n"x,y;Bob"',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'blank first line defaults detection to comma',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: '\nname;city\nAna;Porto',
    expected: '"name;city"\n"Ana;Porto"',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'comma to comma requotes minimally',
    live: true,
    toDelimiter: ',',
    detected: ',',
    input: 'name,note\n"Ana, A",plain\nBob,"has;semicolon"',
    expected: 'name,note\n"Ana, A",plain\nBob,has;semicolon',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'unterminated quote runs to end of input',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: 'a,b\n"unclosed,cell\nnext,row',
    expected: 'a;b\n"unclosed,cell\nnext,row"',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'single column with no delimiter anywhere',
    live: true,
    toDelimiter: '|',
    detected: ',',
    input: 'name\nAna\nBob',
    expected: 'name\nAna\nBob',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'empty input converts to empty text',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: '',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'whitespace-only input converts to empty text',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: '  \n  \n',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'all-empty delimiter rows convert to empty text',
    live: true,
    toDelimiter: ';',
    detected: ',',
    input: ',,\n,,',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'byte-order mark stays attached to first cell (processor only)',
    live: false,
    toDelimiter: ';',
    detected: ',',
    input: '\ufeffa,b\n1,2',
    expected: '\ufeffa;b\n1;2',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'lone carriage return in a field is not quoted (processor only)',
    live: false,
    toDelimiter: ',',
    detected: ',',
    input: 'id,note\n1,"a\rb"\n2,x',
    expected: 'id,note\n1,a\rb\n2,x',
    meta: 'Converted 3 row(s).',
  },
];

let failures = 0;
for (const entry of CASES) {
  const got = convert(entry.input, entry.toDelimiter);
  const problems = [];
  if (got.out !== entry.expected) problems.push(`output ${JSON.stringify(got.out)} !== expected ${JSON.stringify(entry.expected)}`);
  if (got.meta !== entry.meta) problems.push(`meta ${JSON.stringify(got.meta)} !== ${JSON.stringify(entry.meta)}`);
  if (got.detected !== entry.detected) problems.push(`detected ${JSON.stringify(got.detected)} !== ${JSON.stringify(entry.detected)}`);
  if (problems.length) {
    failures += 1;
    console.error(`FAIL ${entry.name}: ${problems.join('; ')}`);
  } else {
    console.log(`ok ${entry.name} -> ${JSON.stringify(got.out)} [${got.meta}; detected ${got.detected}]`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/csv-delimiter-converter`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts detectDelimiter/parseCsv/toCsv + csv-delimiter-converter branch, replicated in .scratch/csv-delimiter-converter-probe/probe.mjs',
    cases: CASES,
  }, null, 2)}\n`,
  'utf8',
);
const team = CASES[0];
await writeFile(`${fixtureDir}/team.csv`, team.input, 'utf8');
console.log(`wrote ${fixtureDir}/cases.json and team.csv (${Buffer.byteLength(team.input)} bytes)`);
