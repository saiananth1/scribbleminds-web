// Probe for json-to-sql.
//
// Equivalence: sqlLiteral() below is copied verbatim from
// src/tools/suite/data-suite.ts (lines 228-233), and convert() replicates
// that file's json-to-sql branch (lines 370-394, json side) verbatim:
// table sanitisation to [A-Za-z0-9_] with 'records' fallback for a cleared
// field, JSON.parse with no try/catch, the non-empty-array throw, the union
// of Object.keys across rows in first-appearance order, one INSERT per row
// joined with '\n', and the `${table}.sql` download name.
// processDataExtras (src/tools/suite/data-extras.ts) has no json-to-sql
// branch, so the data-suite branch is the only conversion that runs.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees.
//
// Two coded behaviours this probe pins down because they differ from the
// usual JSON-to-SQL converters:
// - sqlLiteral falls through to String(v) for anything that is not null,
//   undefined, '', a finite number or a boolean. A nested object therefore
//   renders as the string '[object Object]' and a nested array as its
//   comma-joined String() form ('red,blue', '1,2,3') — never as JSON text.
// - An empty string '' is in the same NULL branch as null/undefined, so an
//   empty JSON string becomes the bare word NULL, while the string "NULL"
//   stays the quoted text 'NULL'.
//
// Invalid-input messages are the engine's JSON.parse SyntaxError messages
// (there is no try/catch and no 'Invalid JSON:' prefix in this branch,
// unlike neighbouring branches); the browser test recomputes the expected
// message in-page instead of hard-coding one engine version.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function sqlLiteral(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function convert(input, tableNameValue) {
  const values = { tableName: tableNameValue };
  const table = String(values.tableName || 'records').replace(/[^a-zA-Z0-9_]/g, '_') || 'records';
  const parsed = JSON.parse(input);
  if (!Array.isArray(parsed) || !parsed.length) throw new Error('Provide a non-empty JSON array of objects.');
  const records = parsed;
  const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
  const inserts = records.map(
    (r) => `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlLiteral(r[c])).join(', ')});`,
  );
  const sql = inserts.join('\n');
  return {
    table,
    cols,
    out: sql,
    meta: `Generated ${inserts.length} SQL INSERT statement(s) for "${table}".`,
    filename: `${table}.sql`,
  };
}

// Hand-derived cases. `tableName` is the Target table name field value
// verbatim ('records' is the registry initial). Error cases carry `error`
// (exact tool message) or `errorKind: 'json-parse'` (engine SyntaxError,
// captured as nodeError for the record) instead of expected/meta/filename.
const CASES = [
  {
    name: 'worked example users apostrophe booleans float and null',
    live: true,
    tableName: 'users',
    input:
      '[\n'
      + '  {"id": 1, "name": "O\'Brien", "active": true, "score": 9.5, "note": null},\n'
      + '  {"id": 2, "name": "Bob", "active": false, "score": 7, "note": "new"}\n'
      + ']',
    expected:
      "INSERT INTO users (id, name, active, score, note) VALUES (1, 'O''Brien', TRUE, 9.5, NULL);\n"
      + "INSERT INTO users (id, name, active, score, note) VALUES (2, 'Bob', FALSE, 7, 'new');",
    meta: 'Generated 2 SQL INSERT statement(s) for "users".',
    filename: 'users.sql',
  },
  {
    name: 'single quote doubled other characters untouched unicode kept',
    live: true,
    tableName: 'records',
    // The input text is JSON source: \" \\ and \n are JSON escapes, so the
    // parsed values hold a double quote, one backslash and a real line feed.
    input: '[{"id":1,"note":"O\'Brien said \\"hi\\" \\\\ path","multi":"line1\\nline2","city":"Zürich"}]',
    expected:
      "INSERT INTO records (id, note, multi, city) VALUES (1, 'O''Brien said \"hi\" \\ path', 'line1\nline2', 'Zürich');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'single row produces one insert',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"name":"Ada"}]',
    expected: "INSERT INTO records (id, name) VALUES (1, 'Ada');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'numbers are bare and re-rendered after parsing',
    live: true,
    tableName: 'records',
    input: '[{"id":42,"price":3.14,"qty":-7,"total":1e3,"ratio":9.50,"zero":0}]',
    expected: "INSERT INTO records (id, price, qty, total, ratio, zero) VALUES (42, 3.14, -7, 1000, 9.5, 0);",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'booleans null empty string word NULL and date-like string',
    live: true,
    tableName: 'records',
    input:
      '[{"id":1,"active":true,"note":null,"empty":"","word":"NULL","created":"2024-01-15"},'
      + '{"id":2,"active":false,"note":"x","empty":"y","word":"null","created":"2024-01-16"}]',
    expected:
      "INSERT INTO records (id, active, note, empty, word, created) VALUES (1, TRUE, NULL, NULL, 'NULL', '2024-01-15');\n"
      + "INSERT INTO records (id, active, note, empty, word, created) VALUES (2, FALSE, 'x', 'y', 'null', '2024-01-16');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'unicode strings kept inside the quotes',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"city":"Zürich","team":"café ☃","mark":"🚀"}]',
    expected: "INSERT INTO records (id, city, team, mark) VALUES (1, 'Zürich', 'café ☃', '🚀');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'missing key in row 2 becomes NULL in the union column list',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"name":"Ada","plan":"pro"},{"id":2,"name":"Bob"}]',
    expected:
      "INSERT INTO records (id, name, plan) VALUES (1, 'Ada', 'pro');\n"
      + "INSERT INTO records (id, name, plan) VALUES (2, 'Bob', NULL);",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'extra key in row 2 joins the column list for every row',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"name":"Ada"},{"id":2,"name":"Bob","plan":"pro"}]',
    expected:
      "INSERT INTO records (id, name, plan) VALUES (1, 'Ada', NULL);\n"
      + "INSERT INTO records (id, name, plan) VALUES (2, 'Bob', 'pro');",
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'nested object cell becomes the string [object Object] not JSON',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"address":{"city":"Paris","zip":"75001"}}]',
    expected: "INSERT INTO records (id, address) VALUES (1, '[object Object]');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'nested array cells become comma-joined strings not JSON',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"tags":["red","blue"],"scores":[1,2,3]}]',
    expected: "INSERT INTO records (id, tags, scores) VALUES (1, 'red,blue', '1,2,3');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'column names are written bare and unsanitised',
    live: true,
    tableName: 'records',
    input: '[{"id":1,"first name":"Ada","last-name":"Smith","class":"x"}]',
    expected: "INSERT INTO records (id, first name, last-name, class) VALUES (1, 'Ada', 'Smith', 'x');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'array of numbers yields an empty column list',
    live: true,
    tableName: 'records',
    input: '[1,2]',
    expected: 'INSERT INTO records () VALUES ();\nINSERT INTO records () VALUES ();',
    meta: 'Generated 2 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'custom table name with spaces and punctuation becomes underscores',
    live: true,
    tableName: 'my table!',
    input: '[{"id":1,"name":"Ada"}]',
    expected: "INSERT INTO my_table_ (id, name) VALUES (1, 'Ada');",
    meta: 'Generated 1 SQL INSERT statement(s) for "my_table_".',
    filename: 'my_table_.sql',
  },
  {
    name: 'custom table name with dot and unicode letter becomes underscores',
    live: true,
    tableName: 'café.menu',
    input: '[{"id":1,"name":"Ada"}]',
    expected: "INSERT INTO caf__menu (id, name) VALUES (1, 'Ada');",
    meta: 'Generated 1 SQL INSERT statement(s) for "caf__menu".',
    filename: 'caf__menu.sql',
  },
  {
    name: 'schema-qualified table name loses its dot to sanitisation',
    live: true,
    tableName: 'dbo.people',
    input: '[{"id":1}]',
    expected: 'INSERT INTO dbo_people (id) VALUES (1);',
    meta: 'Generated 1 SQL INSERT statement(s) for "dbo_people".',
    filename: 'dbo_people.sql',
  },
  {
    name: 'cleared table name falls back to records',
    live: true,
    tableName: '',
    input: '[{"id":1,"name":"Ada"}]',
    expected: "INSERT INTO records (id, name) VALUES (1, 'Ada');",
    meta: 'Generated 1 SQL INSERT statement(s) for "records".',
    filename: 'records.sql',
  },
  {
    name: 'all-punctuation table name becomes underscores not the fallback',
    live: true,
    tableName: '###',
    input: '[{"id":1}]',
    expected: 'INSERT INTO ___ (id) VALUES (1);',
    meta: 'Generated 1 SQL INSERT statement(s) for "___".',
    filename: '___.sql',
  },
  {
    name: 'empty array is refused',
    live: true,
    tableName: 'records',
    input: '[]',
    error: 'Provide a non-empty JSON array of objects.',
  },
  {
    name: 'single object top level is refused',
    live: true,
    tableName: 'records',
    input: '{"id":1,"name":"Ada"}',
    error: 'Provide a non-empty JSON array of objects.',
  },
  {
    name: 'number top level is refused',
    live: true,
    tableName: 'records',
    input: '42',
    error: 'Provide a non-empty JSON array of objects.',
  },
  {
    name: 'invalid JSON surfaces the raw parser message with no prefix',
    live: true,
    tableName: 'records',
    input: '[{"id":1},]',
    errorKind: 'json-parse',
  },
  {
    name: 'empty input surfaces the raw parser message with no prefix',
    live: true,
    tableName: 'records',
    input: '',
    errorKind: 'json-parse',
  },
];

let failures = 0;
for (const entry of CASES) {
  let got;
  let thrown = null;
  try {
    got = convert(entry.input, entry.tableName);
  } catch (err) {
    thrown = err;
  }
  const problems = [];
  if (entry.error) {
    if (!thrown || thrown.message !== entry.error) {
      problems.push(`error ${JSON.stringify(thrown?.message)} !== ${JSON.stringify(entry.error)}`);
    }
  } else if (entry.errorKind === 'json-parse') {
    if (!thrown || !(thrown instanceof SyntaxError)) {
      problems.push(`expected SyntaxError, got ${JSON.stringify(thrown?.message)}`);
    } else {
      entry.nodeError = thrown.message;
      if (thrown.message.startsWith('Invalid JSON:')) problems.push('parser message unexpectedly carried a tool prefix');
    }
  } else if (thrown) {
    problems.push(`unexpected error ${JSON.stringify(thrown.message)}`);
  } else {
    if (got.out !== entry.expected) problems.push(`output ${JSON.stringify(got.out)} !== expected ${JSON.stringify(entry.expected)}`);
    if (got.meta !== entry.meta) problems.push(`meta ${JSON.stringify(got.meta)} !== ${JSON.stringify(entry.meta)}`);
    if (got.filename !== entry.filename) problems.push(`filename ${JSON.stringify(got.filename)} !== ${JSON.stringify(entry.filename)}`);
  }
  if (problems.length) {
    failures += 1;
    console.error(`FAIL ${entry.name}: ${problems.join('; ')}`);
  } else {
    console.log(`ok ${entry.name} -> ${got ? JSON.stringify(got.out) : `error ${JSON.stringify(thrown.message)}`} [${got ? `${got.meta}; file ${got.filename}` : 'refused'}]`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-to-sql`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts sqlLiteral (lines 228-233) + json-to-sql branch (lines 370-394), replicated in .scratch/json-to-sql-probe/probe.mjs',
    cases: CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
