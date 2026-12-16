// Probe for csv-to-tsv.
//
// Equivalence: detectDelimiter / parseCsv / toCsv below are copied verbatim from
// src/tools/suite/data-suite.ts (lines 4-78), and convert() replicates that
// file's csv-to-tsv branch (lines 498-504) verbatim for this slug only:
//   inDelim  = detectDelimiter(input, 'auto')   (csv-to-tsv is not tsv-to-csv)
//   outDelim = '\t'                             (hardcoded; no delimiter choice)
//   meta     = `Converted ${rows.length} row(s).`
// The registry entry (src/tools/suite/registry.ts lines 3210-3221) has no
// output-delimiter field: fields are the .csv/.txt import and the CSV input
// textarea, action "Convert to TSV". processDataExtras
// (src/tools/suite/data-extras.ts) has no csv-to-tsv branch and returns null
// for this slug, so the data-suite branch is the only conversion that runs.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees.
// live:false cases are processor-only: a pasted BOM / lone CR cannot be
// relied on through a textarea (the HTML textarea value setter normalises
// CR/CRLF to LF), so they document the parser/serializer rules without a
// browser replay.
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

function convert(input) {
  const inDelim = detectDelimiter(input, 'auto');
  const outDelim = '\t';
  const rows = parseCsv(input, inDelim);
  const out = toCsv(rows, outDelim);
  return {
    detected: inDelim === '\t' ? '\\t' : inDelim,
    rows,
    out,
    meta: `Converted ${rows.length} row(s).`,
  };
}

const CASES = [
  {
    name: 'comma to tab drops quotes around comma-bearing fields',
    live: true,
    detected: ',',
    input:
      'customer,city,note\n'
      + '"Lopez, Marta",Porto,"Said ""ready"" on Monday"\n'
      + 'Kenji,Kyoto,plain\n',
    expected:
      'customer\tcity\tnote\n'
      + 'Lopez, Marta\tPorto\t"Said ""ready"" on Monday"\n'
      + 'Kenji\tKyoto\tplain',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'semicolon source is detected and written as tab',
    live: true,
    detected: ';',
    input: 'name;city;note\n"Ana; Maria";Porto;"paid, in full"\nBob;Oslo;plain',
    expected: 'name\tcity\tnote\nAna; Maria\tPorto\tpaid, in full\nBob\tOslo\tplain',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'tab and newline inside fields stay quoted, comma field goes bare',
    live: true,
    detected: ',',
    input: 'name,note\nMara,"has\ttab"\nOtto,"has,comma"\nCid,"line1\nline2"',
    expected: 'name\tnote\nMara\t"has\ttab"\nOtto\thas,comma\nCid\t"line1\nline2"',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'pipe source is detected and leading zeros stay text',
    live: true,
    detected: '|',
    input: 'code|city|note\n00123|Porto|"Ana|Maria"',
    expected: 'code\tcity\tnote\n00123\tPorto\tAna|Maria',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'already tab-separated source requotes for tab only',
    live: true,
    detected: '\\t',
    input: 'name\tnote\nAna\tplain\nBob\t"has\ttab"\nCyd\t"has,comma"',
    expected: 'name\tnote\nAna\tplain\nBob\t"has\ttab"\nCyd\thas,comma',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'embedded newline and doubled quotes in fields',
    live: true,
    detected: ',',
    input: 'id,note\n1,"line1\nline2"\n2,"say ""hi"""\n3,plain',
    expected: 'id\tnote\n1\t"line1\nline2"\n2\t"say ""hi"""\n3\tplain',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'ragged rows kept, blank and all-empty rows dropped, spaces kept',
    live: true,
    detected: ',',
    input: 'a,b,c\nx,y\n\n1,2,3,4\n,,\n  spaced  ,00123',
    expected: 'a\tb\tc\nx\ty\n1\t2\t3\t4\n  spaced  \t00123',
    meta: 'Converted 4 row(s).',
  },
  {
    name: 'CRLF input becomes LF output with no trailing newline',
    live: true,
    detected: ',',
    input: 'name,city\r\nAna,Porto\r\nBob,Oslo\r\n',
    expected: 'name\tcity\nAna\tPorto\nBob\tOslo',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'first-line tie keeps comma and the TSV fields stay bare',
    live: true,
    detected: ',',
    input: '"a,b";name\n"x,y";Bob',
    expected: 'a,b;name\nx,y;Bob',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'blank first line defaults detection to comma',
    live: true,
    detected: ',',
    input: '\nname;city\nAna;Porto',
    expected: 'name;city\nAna;Porto',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'characters after a closing quote stay in the same field',
    live: true,
    detected: ',',
    input: 'a,b\n"abc"X,2',
    expected: 'a\tb\nabcX\t2',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'unterminated quote runs to end of input',
    live: true,
    detected: ',',
    input: 'a,b\n"unclosed,cell\nnext,row',
    expected: 'a\tb\n"unclosed,cell\nnext,row"',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'single column with no delimiter anywhere',
    live: true,
    detected: ',',
    input: 'name\nAna\nBob',
    expected: 'name\nAna\nBob',
    meta: 'Converted 3 row(s).',
  },
  {
    name: 'empty input converts to empty text',
    live: true,
    detected: ',',
    input: '',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'whitespace-only input converts to empty text',
    live: true,
    detected: ',',
    input: '  \n  \n',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'all-empty delimiter rows convert to empty text',
    live: true,
    detected: ',',
    input: ',,\n,,',
    expected: '',
    meta: 'Converted 0 row(s).',
  },
  {
    name: 'byte-order mark stays attached to first cell (processor only)',
    live: false,
    detected: ',',
    input: '\ufeffname,city\nAna,Porto',
    expected: '\ufeffname\tcity\nAna\tPorto',
    meta: 'Converted 2 row(s).',
  },
  {
    name: 'lone carriage return in a field is not quoted (processor only)',
    live: false,
    detected: ',',
    input: 'id,note\n1,"a\rb"\n2,x',
    expected: 'id\tnote\n1\ta\rb\n2\tx',
    meta: 'Converted 3 row(s).',
  },
];

let failures = 0;
for (const entry of CASES) {
  const got = convert(entry.input);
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
const fixtureDir = `${root}tests/fixtures/examples/csv-to-tsv`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts detectDelimiter/parseCsv/toCsv + csv-to-tsv branch (fixed tab output), replicated in .scratch/csv-to-tsv-probe/probe.mjs',
    cases: CASES,
  }, null, 2)}\n`,
  'utf8',
);
const team = CASES[0];
await writeFile(`${fixtureDir}/team.csv`, team.input, 'utf8');
console.log(`wrote ${fixtureDir}/cases.json and team.csv (${Buffer.byteLength(team.input)} bytes)`);
