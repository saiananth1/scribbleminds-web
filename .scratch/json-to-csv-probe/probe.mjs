// Probe for json-to-csv.
//
// Equivalence: toCsv() below is copied verbatim from
// src/tools/suite/data-suite.ts (lines 65-78), and convert() replicates that
// file's json-to-csv branch (lines 267-299) verbatim: JSON.parse with the
// `Invalid JSON: ...` wrap, the non-empty-array refusal, the array-of-arrays
// branch (String(v ?? '') per cell), the union-of-keys header in first-seen
// order, object/array cells via JSON.stringify and everything else via
// String(val ?? ''), the `Exported N CSV row(s).` meta (header row counted),
// rows.slice(0, 100) preview and the data.csv download. There is no
// papaparse in this repo (package.json has no such dependency) and
// processDataExtras does not handle this slug, so this branch is the only
// conversion that runs. Every expected string below was derived by hand
// from those rules first; this script throws if the replicated code
// disagrees. Line endings are asserted explicitly: rows are joined with a
// single '\n' (LF), never '\r\n', and there is no trailing newline.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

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
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    throw new Error(`Invalid JSON: ${err.message}`);
  }
  if (!Array.isArray(parsed) || !parsed.length) {
    throw new Error('Provide a non-empty JSON array of objects or arrays.');
  }
  let rows;
  if (Array.isArray(parsed[0])) {
    rows = parsed.map((r) => (Array.isArray(r) ? r.map((v) => String(v ?? '')) : [String(r ?? '')]));
  } else {
    const headers = [...new Set(parsed.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))];
    rows = [
      headers,
      ...parsed.map((row) =>
        headers.map((h) => {
          const val = row?.[h];
          return val && typeof val === 'object' ? JSON.stringify(val) : String(val ?? '');
        }),
      ),
    ];
  }
  const csv = toCsv(rows);
  return {
    text: csv,
    meta: `Exported ${rows.length} CSV row(s).`,
    previewRows: rows.slice(0, 100),
    filename: 'data.csv',
  };
}

const WORKED_INPUT =
  '[\n'
  + '  {"id": 1, "name": "Alice", "city": "London"},\n'
  + '  {"id": 2, "name": "Bob", "city": "Leeds", "note": "team lead"}\n'
  + ']';
const NESTED_INPUT =
  '[\n'
  + '  {"id": 1, "meta": {"by": "Ada"}, "tags": ["ops", "lead"]},\n'
  + '  {"id": 2, "meta": null, "tags": []}\n'
  + ']';

// Error expectations starting with "Invalid JSON:" are asserted on the
// prefix only in this probe's hand-derived table (the V8 wording after the
// colon is engine text); the exact Node wording is recorded in the fixture.
const CASES = [
  {
    name: 'worked example later row extra key joins the header',
    input: WORKED_INPUT,
    expected: 'id,name,city,note\n1,Alice,London,\n2,Bob,Leeds,team lead',
    meta: 'Exported 3 CSV row(s).',
  },
  {
    name: 'nested object and array cells become compact JSON text',
    input: NESTED_INPUT,
    expected: 'id,meta,tags\n1,"{""by"":""Ada""}","[""ops"",""lead""]"\n2,,[]',
    meta: 'Exported 3 CSV row(s).',
  },
  {
    name: 'uniform objects numbers booleans null zero and false',
    input: '[{"id":1,"price":9.5,"active":true},{"id":0,"price":0,"active":false},{"id":3,"price":null,"active":true}]',
    expected: 'id,price,active\n1,9.5,true\n0,0,false\n3,,true',
    meta: 'Exported 4 CSV row(s).',
  },
  {
    name: 'later row new key appended in first-seen order',
    input: '[{"a":1,"c":3},{"b":2,"a":9}]',
    expected: 'a,c,b\n1,3,\n9,,2',
    meta: 'Exported 3 CSV row(s).',
  },
  {
    name: 'commas quotes newline quoted padded spaces not quoted',
    input: '[{"id":1,"note":"said \\"ship it\\", twice"},{"id":2,"note":"line1\\nline2"},{"id":3,"note":"  padded  "}]',
    expected: 'id,note\n1,"said ""ship it"", twice"\n2,"line1\nline2"\n3,  padded  ',
    meta: 'Exported 4 CSV row(s).',
  },
  {
    name: 'leading formula characters are written without any prefix',
    input: '[{"id":1,"note":"=1+1"},{"id":2,"note":"+1+1"},{"id":3,"note":"@SUM(A1:A2)"},{"id":4,"note":"-5"}]',
    expected: 'id,note\n1,=1+1\n2,+1+1\n3,@SUM(A1:A2)\n4,-5',
    meta: 'Exported 5 CSV row(s).',
  },
  {
    name: 'negative number cell written bare',
    input: '[{"id":1,"balance":-5}]',
    expected: 'id,balance\n1,-5',
    meta: 'Exported 2 CSV row(s).',
  },
  {
    name: 'carriage return alone unquoted CRLF pair quoted',
    input: '[{"id":1,"note":"a\\rb"},{"id":2,"note":"a\\r\\nb"}]',
    expected: 'id,note\n1,a\rb\n2,"a\r\nb"',
    meta: 'Exported 3 CSV row(s).',
  },
  {
    name: 'header names quoted like cells',
    input: '[{"a,b":1,"say \\"hi\\"":2}]',
    expected: '"a,b","say ""hi"""\n1,2',
    meta: 'Exported 2 CSV row(s).',
  },
  {
    name: 'array of arrays has no header row',
    input: '[[1,2],[3,4]]',
    expected: '1,2\n3,4',
    meta: 'Exported 2 CSV row(s).',
  },
  {
    name: 'object cell inside an inner array String-coerced',
    input: '[[1,{"a":1}],[true,null]]',
    expected: '1,[object Object]\ntrue,',
    meta: 'Exported 2 CSV row(s).',
  },
  {
    name: 'array of scalars yields empty rows and LF separators only',
    input: '[1,2,3]',
    expected: '\n\n\n',
    meta: 'Exported 4 CSV row(s).',
  },
  {
    name: 'array holding one empty object yields two empty rows',
    input: '[{}]',
    expected: '\n',
    meta: 'Exported 2 CSV row(s).',
  },
  {
    name: 'scalar row among objects contributes no keys and empty cells',
    input: '[{"a":1},5,{"a":3,"b":4}]',
    expected: 'a,b\n1,\n,\n3,4',
    meta: 'Exported 4 CSV row(s).',
  },
  {
    name: 'unicode kept and empty string cell empty',
    input: '[{"id":1,"city":"Zürich"},{"id":2,"city":""}]',
    expected: 'id,city\n1,Zürich\n2,',
    meta: 'Exported 3 CSV row(s).',
  },
  {
    name: 'empty array is refused',
    input: '[]',
    error: 'Provide a non-empty JSON array of objects or arrays.',
  },
  {
    name: 'top-level object is refused',
    input: '{"a":1}',
    error: 'Provide a non-empty JSON array of objects or arrays.',
  },
  {
    name: 'top-level scalar is refused',
    input: '42',
    error: 'Provide a non-empty JSON array of objects or arrays.',
  },
  {
    name: 'empty input fails JSON parsing',
    input: '',
    errorPrefix: 'Invalid JSON:',
  },
  {
    name: 'trailing comma fails JSON parsing',
    input: '[{"id":1},]',
    errorPrefix: 'Invalid JSON:',
  },
];

function fail(message) {
  throw new Error(message);
}

const fixtureCases = [];
for (const entry of CASES) {
  const record = { name: entry.name, live: true, input: entry.input };
  if (entry.error) {
    let caught;
    try {
      convert(entry.input);
    } catch (err) {
      caught = err;
    }
    if (!caught) fail(`${entry.name}: expected refusal, got success`);
    if (caught.message !== entry.error) {
      fail(`${entry.name}: error mismatch\n  expected ${JSON.stringify(entry.error)}\n  actual   ${JSON.stringify(caught.message)}`);
    }
    record.error = caught.message;
  } else if (entry.errorPrefix) {
    let caught;
    try {
      convert(entry.input);
    } catch (err) {
      caught = err;
    }
    if (!caught) fail(`${entry.name}: expected refusal, got success`);
    if (!caught.message.startsWith(entry.errorPrefix)) {
      fail(`${entry.name}: error prefix mismatch\n  expected prefix ${JSON.stringify(entry.errorPrefix)}\n  actual          ${JSON.stringify(caught.message)}`);
    }
    record.error = caught.message;
  } else {
    const out = convert(entry.input);
    if (out.text !== entry.expected) {
      fail(`${entry.name}: CSV mismatch\n  expected ${JSON.stringify(entry.expected)}\n  actual   ${JSON.stringify(out.text)}`);
    }
    if (out.meta !== entry.meta) {
      fail(`${entry.name}: meta mismatch\n  expected ${JSON.stringify(entry.meta)}\n  actual   ${JSON.stringify(out.meta)}`);
    }
    if (out.filename !== 'data.csv') fail(`${entry.name}: filename mismatch ${out.filename}`);
    if (out.text.includes('\r\n') && !entry.name.includes('CRLF pair')) {
      fail(`${entry.name}: unexpected CRLF in output ${JSON.stringify(out.text)}`);
    }
    record.expected = out.text;
    record.meta = out.meta;
    record.filename = out.filename;
    record.previewRows = out.previewRows;
  }
  fixtureCases.push(record);
  console.log(`ok ${entry.name}`);
}

const fixture = {
  source:
    'src/tools/suite/data-suite.ts toCsv (lines 65-78) + json-to-csv branch (lines 267-299), '
    + 'replicated verbatim in .scratch/json-to-csv-probe/probe.mjs. Rows are joined with LF only '
    + "(no '\\r\\n', no trailing newline); no formula-prefix neutralisation exists in the code.",
  cases: fixtureCases,
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/json-to-csv/cases.json', import.meta.url));
await mkdir(new URL('../../tests/fixtures/examples/json-to-csv/', import.meta.url), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`wrote ${fixtureCases.length} cases to ${outPath}`);
