// Probe for the curl-generator builder.
// assemble() copies the slug branch in src/tools/suite/dev-suite.ts (lines
// 629-637, curl-generator half) verbatim in behaviour:
//   const url = String(values.url || '').trim();
//   if (!url) throw new Error('Enter a URL.');
//   const method = String(values.method || 'POST').toUpperCase();
//   const body = String(values.body || '').trim();
//   if (slug === 'curl-generator') {
//     const lines = [`curl -X ${method} "${url}"`,
//       `  -H "Content-Type: application/json"`];
//     if (!['GET', 'HEAD'].includes(method) && body)
//       lines.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
//     return { text: lines.join(' \\\n'), format: 'code' };
//   }
// The registry entry (src/tools/suite/registry.ts, slug curl-generator)
// defines the fields this probe feeds, in order: url text "Endpoint URL"
// (no initial, no maxlength), method select "HTTP method" (values GET,
// POST, PUT, PATCH, DELETE; initial POST), body textarea (4 rows) "JSON
// request body (optional)" (no initial, no maxlength). There is no headers
// field, no auth field and no flags toggle in the code: the Content-Type
// header line is fixed. The primary field on the landing stage is url only
// (src/components/WorkbenchWorkflow.astro sourceFields), so method and body
// are secondary fields hidden until the first Build cURL click.
//
// Every expected string below was written by reading that branch and then
// checked against assemble(); a mismatch fails the probe. Cases the live
// controls cannot produce (missing/lowercase/untrimmed method fallbacks and
// the HEAD method, which is not in the select) are marked live:false and
// are NOT replayed in the Playwright spec; they document processor
// behaviour only.

import { mkdirSync, writeFileSync } from 'node:fs';

function assemble(values) {
  const url = String(values.url || '').trim();
  if (!url) throw new Error('Enter a URL.');
  const method = String(values.method || 'POST').toUpperCase();
  const body = String(values.body || '').trim();
  const lines = [`curl -X ${method} "${url}"`, `  -H "Content-Type: application/json"`];
  if (!['GET', 'HEAD'].includes(method) && body) lines.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
  return { text: lines.join(' \\\n'), format: 'code' };
}

const ERROR = 'Enter a URL.';

// name, input (field values in registry order), expected command (or null
// when the branch throws), live (replayable through the real controls?)
const rows = [
  // Every select method, with and without a body.
  ['GET without a body', { url: 'https://api.example.com/v1/documents', method: 'GET', body: '' },
    "curl -X GET \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", true],
  ['POST default method without a body', { url: 'https://api.example.com/v1/documents', method: 'POST', body: '' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", true],
  ['POST with JSON body', { url: 'https://api.example.com/v1/documents', method: 'POST', body: '{"format":"pdf","local":true}' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"format\":\"pdf\",\"local\":true}'", true],
  ['PUT with JSON body', { url: 'https://api.example.com/v1/documents/42', method: 'PUT', body: '{"title":"Updated title","published":true}' },
    "curl -X PUT \"https://api.example.com/v1/documents/42\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"title\":\"Updated title\",\"published\":true}'", true],
  ['PATCH with single quote in body', { url: 'https://api.example.com/v1/people/7', method: 'PATCH', body: "{\"name\":\"St. Mary's\"}" },
    "curl -X PATCH \"https://api.example.com/v1/people/7\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"name\":\"St. Mary'\\''s\"}'", true],
  ['DELETE with body included', { url: 'https://api.example.com/v1/documents/42', method: 'DELETE', body: '{"reason":"duplicate upload"}' },
    "curl -X DELETE \"https://api.example.com/v1/documents/42\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"reason\":\"duplicate upload\"}'", true],
  ['DELETE without a body', { url: 'https://api.example.com/v1/documents/42', method: 'DELETE', body: '' },
    "curl -X DELETE \"https://api.example.com/v1/documents/42\" \\\n  -H \"Content-Type: application/json\"", true],
  // Body omission rules: GET (and processor-only HEAD) drop the body; an
  // empty or whitespace-only body adds no -d line on any method.
  ['GET with body typed but omitted', { url: 'https://api.example.com/v1/status', method: 'GET', body: '{"ignored":true}' },
    "curl -X GET \"https://api.example.com/v1/status\" \\\n  -H \"Content-Type: application/json\"", true],
  ['whitespace-only body omitted on POST', { url: 'https://api.example.com/v1/documents', method: 'POST', body: '   ' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", true],
  // Trimming: URL and body ends are trimmed, inner text is kept.
  ['padded URL and body trimmed', { url: '  https://api.example.com/v1/documents  ', method: 'POST', body: '  {"a":1}  ' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"a\":1}'", true],
  // Body quoting: single quotes become '\''; everything else is verbatim
  // inside the single quotes, including double quotes, $, backticks and \.
  ['multiple single quotes in body', { url: 'https://api.example.com/v1/notes', method: 'POST', body: "{\"a\":\"O'Brien\",\"b\":\"it's fine\"}" },
    "curl -X POST \"https://api.example.com/v1/notes\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"a\":\"O'\\''Brien\",\"b\":\"it'\\''s fine\"}'", true],
  ['dollar and backticks in body kept verbatim', { url: 'https://api.example.com/v1/eval', method: 'POST', body: '{"expr":"$HOME `date`"}' },
    "curl -X POST \"https://api.example.com/v1/eval\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"expr\":\"$HOME `date`\"}'", true],
  ['backslash in body kept verbatim', { url: 'https://api.example.com/v1/files', method: 'POST', body: '{"path":"C:\\temp"}' },
    "curl -X POST \"https://api.example.com/v1/files\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"path\":\"C:\\temp\"}'", true],
  ['body starting with @ passed through', { url: 'https://api.example.com/v1/documents', method: 'POST', body: '@payload.txt' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '@payload.txt'", true],
  ['multiline body inner newlines kept', { url: 'https://api.example.com/v1/documents', method: 'POST', body: '{\n  "format": "pdf"\n}' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\n  \"format\": \"pdf\"\n}'", true],
  // URL quoting: the trimmed URL is inserted verbatim between double
  // quotes. No escaping is added for ", $, ` or \ inside the URL, and no
  // scheme or URL validation happens.
  ['double quote and dollar in URL kept verbatim', { url: 'https://example.com/search?q="open"&tag=$HOME', method: 'GET', body: '' },
    "curl -X GET \"https://example.com/search?q=\"open\"&tag=$HOME\" \\\n  -H \"Content-Type: application/json\"", true],
  ['single quote in URL kept verbatim', { url: "https://example.com/users/O'Brien", method: 'GET', body: '' },
    "curl -X GET \"https://example.com/users/O'Brien\" \\\n  -H \"Content-Type: application/json\"", true],
  ['URL without scheme kept verbatim', { url: 'example.com/v1/items', method: 'GET', body: '' },
    "curl -X GET \"example.com/v1/items\" \\\n  -H \"Content-Type: application/json\"", true],
  // Refusal: an empty or whitespace-only URL, whatever the other fields hold.
  ['empty URL refused', { url: '', method: 'POST', body: '{"a":1}' }, null, true],
  ['whitespace-only URL refused', { url: '   ', method: 'GET', body: '' }, null, true],
  // Processor-only cases the controls cannot produce.
  ['missing method falls back to POST', { url: 'https://api.example.com/v1/documents', method: '', body: '' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", false],
  ['lowercase method uppercased', { url: 'https://api.example.com/v1/documents', method: 'post', body: '{"a":1}' },
    "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"a\":1}'", false],
  ['lowercase get uppercased and body omitted', { url: 'https://api.example.com/v1/status', method: 'get', body: '{"a":1}' },
    "curl -X GET \"https://api.example.com/v1/status\" \\\n  -H \"Content-Type: application/json\"", false],
  ['HEAD not in select and body omitted', { url: 'https://api.example.com/v1/documents', method: 'HEAD', body: '{"a":1}' },
    "curl -X HEAD \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", false],
  ['method not trimmed by processor', { url: 'https://api.example.com/v1/documents', method: ' post', body: '' },
    "curl -X  POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\"", false],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = assemble(input).text;
  } catch (err) {
    error = err.message;
  }
  if (expected === null) {
    if (error !== ERROR) failures.push(`${name}: expected error ${JSON.stringify(ERROR)}, got ${JSON.stringify(error ?? actual)}`);
  } else if (error !== null || actual !== expected) {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(error ?? actual)}`);
  }
  cases.push({
    name,
    input,
    expected,
    error: expected === null ? ERROR : null,
    format: 'code',
    live,
  });
  console.log(`${name}\n  input:    ${JSON.stringify(input)}\n  output:   ${JSON.stringify(actual ?? `ERROR: ${error}`)}`);
}

// Structural invariants read from the branch: lines joined by space,
// backslash, newline; continuation lines indented with two spaces; no
// trailing newline or trailing backslash on the last line; no meta.
const sample = assemble({ url: 'https://api.example.com/v1/documents', method: 'POST', body: '{"a":1}' });
if ('meta' in sample) failures.push('branch must return no meta');
if (sample.text.endsWith('\n') || sample.text.endsWith('\\')) failures.push('command must not end with a newline or backslash');
if (sample.text !== "curl -X POST \"https://api.example.com/v1/documents\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"a\":1}'") {
  failures.push(`unexpected sample ${JSON.stringify(sample.text)}`);
}
const getWithBody = assemble({ url: 'https://api.example.com/v1/status', method: 'GET', body: '{"a":1}' });
if (getWithBody.text.includes('-d ')) failures.push('GET must omit the -d line even when a body is typed');
if (!getWithBody.text.includes('-H "Content-Type: application/json"')) failures.push('fixed Content-Type header line must appear on GET too');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-suite.ts lines 629-637.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/curl-generator/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/curl-generator/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
