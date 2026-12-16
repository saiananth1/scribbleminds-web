// Probe for csv-to-sql.
//
// Equivalence: detectDelimiter / parseCsv / sqlLiteral below are copied verbatim
// from src/tools/suite/data-suite.ts (lines 4-63 and 228-233), and convert()
// replicates that file's csv-to-sql branch (lines 370-394) verbatim: table
// sanitisation, `rows.length < 2` throw, header sanitisation with `col_N`
// fallback for an exactly-empty header, records built with `Object.fromEntries`
// (so a repeated sanitised header keeps the later value), one-space-joined
// INSERTs joined with '\n', the meta line and the `${table}.sql` download name.
// processDataExtras (src/tools/suite/data-extras.ts) does not handle this slug,
// so the data-suite branch is the only conversion that runs. Every expected
// string below was derived by hand from those rules first; this script throws
// if the replicated code disagrees.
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

function sqlLiteral(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function convert(input, tableNameValue) {
  const values = { tableName: tableNameValue };
  const table = String(values.tableName || 'records').replace(/[^a-zA-Z0-9_]/g, '_') || 'records';
  const detected = detectDelimiter(input, 'auto');
  const rows = parseCsv(input, detected);
  if (rows.length < 2) throw new Error('CSV must include a header row and at least one data row.');
  const headers = rows[0].map((h, i) => h.replace(/[^a-zA-Z0-9_]/g, '_') || `col_${i + 1}`);
  const records = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? null])));
  const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
  const inserts = records.map(
    (r) => `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlLiteral(r[c])).join(', ')});`,
  );
  const sql = inserts.join('\n');
  return {
    detected: detected === '\t' ? '\\t' : detected,
    table,
    headers,
    out: sql,
    meta: `Generated ${inserts.length} SQL INSERT statement(s) for "${table}".`,
    filename: `${table}.sql`,
  };
}

// Hand-derived cases. `tableName` is the Target table name field value verbatim
// ('records' is the registry initial). Error cases carry `error` instead of
// expected/meta. live:false cases are processor-only: a pasted BOM / lone CR
// cannot be relied on through a textarea (the HTML textarea value setter
// normalises CR/CRLF to LF), so they document the parser rules without a
// browser replay.
const CASES = [
  {
    name: 'worked example users apostrophe empty and leading zero',
    live: true,
    tableName: 'users',
    detected: ',',
    input: "id,name,plan,score\n1,O'Brien,pro,9.5\n2,Bob,,00123",
    expected:
      "INSERT INTO users (id, name, plan, score) VALUES ('1', 'O''Brien', 'pro', '9.5');\n"
      + "INSERT INTO users (id, name, plan, score) VALUES ('2', 'Bob', NULL, '00123');",
    meta: 'Generated 2 SQL INSERT statement(s) for "users".',
    filename: 'users.sql',
  },
  {
    name: 'numbers dates and booleans stay quoted strings',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,price,active,when\n42,3.14,true,2024-01-15\n0,0,false,00123',
    expected:
      "INSERT INTO records (id, price, active, when) VALUES ('42', '3.14', 'true', '2024-01-15');\n"
      + "INSERT INTO records (id, price, active, when) VALUES ('0', '0', 'false', '00123');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'empty missing whitespace and the word NULL',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,note,extra\n1,,x\n2\n3,   ,NULL\n4,NULL,',
    expected:
      "INSERT INTO records (id, note, extra) VALUES ('1', NULL, 'x');\n"
      + "INSERT INTO records (id, note, extra) VALUES ('2', NULL, NULL);\n"
      + "INSERT INTO records (id, note, extra) VALUES ('3', '   ', 'NULL');\n"
      + "INSERT INTO records (id, note, extra) VALUES ('4', 'NULL', NULL);",
    meta: 'Generated 4 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'single quotes doubled double quotes and backslashes untouched unicode kept',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,note,path,city\n'
      + '1,"O\'Brien said ""hi""",C:\\temp\\file,Zürich\n'
      + "2,\"line1\nline2\",',café ☃",
    expected:
      "INSERT INTO records (id, note, path, city) VALUES ('1', 'O''Brien said \"hi\"', 'C:\\temp\\file', 'Zürich');\n"
      + "INSERT INTO records (id, note, path, city) VALUES ('2', 'line1\nline2', '''', 'café ☃');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'header names sanitised empty header gets col_N spaced header keeps underscores',
    live: true,
    tableName: 'people',
    detected: ',',
    input: 'First Name,last-name,e-mail!,café,,  spaced  \nAlice,Smith,a@example,Zürich,x,y',
    expected:
      "INSERT INTO people (First_Name, last_name, e_mail_, caf_, col_5, __spaced__) VALUES ('Alice', 'Smith', 'a@example', 'Zürich', 'x', 'y');",
    meta: 'Generated 1 SQL INSERT statement(s) for "people".',
    filename: 'people.sql',
  },
  {
    name: 'duplicate sanitised headers keep the later value in one column',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'First Name,First-Name,id\nAlice,Other,1\nBob,Bee,2',
    expected:
      "INSERT INTO records (First_Name, id) VALUES ('Other', '1');\n"
      + "INSERT INTO records (First_Name, id) VALUES ('Bee', '2');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'ragged rows short pads NULL and long drops extra cells',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'a,b,c\n1,2\n3,4,5,6\n7',
    expected:
      "INSERT INTO records (a, b, c) VALUES ('1', '2', NULL);\n"
      + "INSERT INTO records (a, b, c) VALUES ('3', '4', '5');\n"
      + "INSERT INTO records (a, b, c) VALUES ('7', NULL, NULL);",
    meta: 'Generated 3 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'blank and all-empty rows are dropped before the header split',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,name\n\n1,Alice\n,,\n2,Bob\n   ',
    expected:
      "INSERT INTO records (id, name) VALUES ('1', 'Alice');\n"
      + "INSERT INTO records (id, name) VALUES ('2', 'Bob');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'semicolon source detected from the first line',
    live: true,
    tableName: 'records',
    detected: ';',
    input: 'id;name;score\n1;Alice;9\n2;Bob;10',
    expected:
      "INSERT INTO records (id, name, score) VALUES ('1', 'Alice', '9');\n"
      + "INSERT INTO records (id, name, score) VALUES ('2', 'Bob', '10');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'values are not trimmed spaces stay inside the quotes',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,name\n1,  Alice  \n2,Bob',
    expected:
      "INSERT INTO records (id, name) VALUES ('1', '  Alice  ');\n"
      + "INSERT INTO records (id, name) VALUES ('2', 'Bob');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'unterminated quote swallows the rest into one field',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'a,b\n"unclosed,cell\nnext,row',
    expected: "INSERT INTO records (a, b) VALUES ('unclosed,cell\nnext,row', NULL);",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'table name punctuation and spaces become underscores',
    live: true,
    tableName: 'my table!',
    detected: ',',
    input: 'id,name\n1,Alice',
    expected: "INSERT INTO my_table_ (id, name) VALUES ('1', 'Alice');",
    meta: 'Generated 1 SQL INSERT statement(s) for "my_table_".',
    filename: 'my_table_.sql',
  },
  {
    name: 'table name dot and unicode letter become underscores',
    live: true,
    tableName: 'café.menu',
    detected: ',',
    input: 'id,name\n1,Alice',
    expected: "INSERT INTO caf__menu (id, name) VALUES ('1', 'Alice');",
    meta: 'Generated 1 SQL INSERT statement(s) for "caf__menu".',
    filename: 'caf__menu.sql',
  },
  {
    name: 'cleared table name falls back to records',
    live: true,
    tableName: '',
    detected: ',',
    input: 'id,name\n1,Alice',
    expected: "INSERT INTO records (id, name) VALUES ('1', 'Alice');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'all-punctuation table name becomes underscores not the fallback',
    live: true,
    tableName: '###',
    detected: ',',
    input: 'id,name\n1,Alice',
    expected: "INSERT INTO ___ (id, name) VALUES ('1', 'Alice');",
    meta: 'Generated 1 SQL INSERT statement(s) for "___".',
    filename: '___.sql',
  },
  {
    name: 'CRLF input emits LF-joined inserts with no trailing newline',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,name\r\n1,Alice\r\n2,Bob\r\n',
    expected:
      "INSERT INTO records (id, name) VALUES ('1', 'Alice');\n"
      + "INSERT INTO records (id, name) VALUES ('2', 'Bob');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'empty input is refused',
    live: true,
    tableName: 'records',
    detected: ',',
    input: '',
    error: 'CSV must include a header row and at least one data row.',
  },
  {
    name: 'whitespace-only input is refused',
    live: true,
    tableName: 'records',
    detected: ',',
    input: '  \n  \n',
    error: 'CSV must include a header row and at least one data row.',
  },
  {
    name: 'header-only input is refused',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,name',
    error: 'CSV must include a header row and at least one data row.',
  },
  {
    name: 'header plus only blank rows is refused',
    live: true,
    tableName: 'records',
    detected: ',',
    input: 'id,name\n\n,,\n',
    error: 'CSV must include a header row and at least one data row.',
  },
  {
    name: 'byte-order mark becomes an underscore in the first header (processor only)',
    live: false,
    tableName: 'records',
    detected: ',',
    input: '\ufeffid,name\n1,Alice',
    expected: "INSERT INTO records (_id, name) VALUES ('1', 'Alice');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'lone carriage return inside a quoted field stays in the literal (processor only)',
    live: false,
    tableName: 'records',
    detected: ',',
    input: 'id,note\n1,"a\rb"\n2,x',
    expected:
      "INSERT INTO records (id, note) VALUES ('1', 'a\rb');\n"
      + "INSERT INTO records (id, note) VALUES ('2', 'x');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
];

let failures = 0;
for (const entry of CASES) {
  let got;
  let thrown = null;
  try {
    got = convert(entry.input, entry.tableName);
  } catch (err) {
    thrown = err.message;
  }
  const problems = [];
  if (entry.error) {
    if (thrown !== entry.error) problems.push(`error ${JSON.stringify(thrown)} !== ${JSON.stringify(entry.error)}`);
  } else {
    if (thrown) problems.push(`unexpected error ${JSON.stringify(thrown)}`);
    else {
      if (got.out !== entry.expected) problems.push(`output ${JSON.stringify(got.out)} !== expected ${JSON.stringify(entry.expected)}`);
      if (got.meta !== entry.meta) problems.push(`meta ${JSON.stringify(got.meta)} !== ${JSON.stringify(entry.meta)}`);
      if (got.filename !== entry.filename) problems.push(`filename ${JSON.stringify(got.filename)} !== ${JSON.stringify(entry.filename)}`);
      if (got.detected !== entry.detected) problems.push(`detected ${JSON.stringify(got.detected)} !== ${JSON.stringify(entry.detected)}`);
    }
  }
  if (problems.length) {
    failures += 1;
    console.error(`FAIL ${entry.name}: ${problems.join('; ')}`);
  } else {
    console.log(`ok ${entry.name} -> ${got ? JSON.stringify(got.out) : `error ${JSON.stringify(thrown)}`} [${got ? `${got.meta}; detected ${got.detected}; file ${got.filename}` : 'refused'}]`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/csv-to-sql`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts detectDelimiter/parseCsv/sqlLiteral + csv-to-sql branch, replicated in .scratch/csv-to-sql-probe/probe.mjs',
    cases: CASES,
  }, null, 2)}\n`,
  'utf8',
);
const worked = CASES[0];
await writeFile(`${fixtureDir}/users.csv`, worked.input, 'utf8');
console.log(`wrote ${fixtureDir}/cases.json and users.csv (${Buffer.byteLength(worked.input)} bytes)`);
