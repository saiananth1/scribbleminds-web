// Probe for the fetch-generator builder.
// generateFetch() copies the slug branch in src/tools/suite/dev-suite.ts
// (lines 629-641, fetch-generator half) verbatim in behaviour:
//   const url = String(values.url || '').trim();
//   if (!url) throw new Error('Enter a URL.');
//   const method = String(values.method || 'POST').toUpperCase();
//   const body = String(values.body || '').trim();
//   const opts = [`  method: ${JSON.stringify(method)}`,
//     `  headers: { "Content-Type": "application/json" }`];
//   if (!['GET', 'HEAD'].includes(method) && body)
//     opts.push(`  body: JSON.stringify(${body})`);
//   return { text: `const response = await fetch(${JSON.stringify(url)}, {\n${opts.join(',\n')}\n});\nconst data = await response.json();`,
//     format: 'code' };
// The registry entry (src/tools/suite/registry.ts:2847-2861) defines the
// fields this probe feeds, in order: url text "Endpoint URL", method select
// "HTTP method" (values GET, POST, PUT, PATCH, DELETE; initial POST), body
// textarea (4 rows) "JSON payload (optional)". There is no headers field:
// the Content-Type header line is fixed and always emitted, with no Accept
// header. The body is trimmed only and inserted verbatim inside
// JSON.stringify(...): it is never JSON.parse'd, re-stringified pretty, or
// validated, so invalid JSON is emitted raw. There is no async wrapper, no
// .then chain and no try/catch in the template, and no meta line.
// Cases the live controls cannot produce (missing/lowercase method fallbacks
// and HEAD, which is not in the select) are marked live:false and are NOT
// replayed in the Playwright spec; they document processor behaviour only.

import { mkdirSync, writeFileSync } from 'node:fs';

function generateFetch(values) {
  const url = String(values.url || '').trim();
  if (!url) throw new Error('Enter a URL.');
  const method = String(values.method || 'POST').toUpperCase();
  const body = String(values.body || '').trim();
  const opts = [`  method: ${JSON.stringify(method)}`, `  headers: { "Content-Type": "application/json" }`];
  if (!['GET', 'HEAD'].includes(method) && body) opts.push(`  body: JSON.stringify(${body})`);
  return { text: `const response = await fetch(${JSON.stringify(url)}, {\n${opts.join(',\n')}\n});\nconst data = await response.json();`, format: 'code' };
}

const ERROR = 'Enter a URL.';

// name, input (field values in registry order), expected snippet (or null
// when the branch throws), live (replayable through the real controls?)
const rows = [
  // Worked POST example: pretty-printed JSON input. Only the ends of the
  // body are trimmed; inner lines are inserted verbatim after
  // `JSON.stringify(` and are not re-indented to match.
  ['POST with pretty JSON body',
    { url: 'https://example.test/api/users', method: 'POST', body: '{\n  "name": "Sam",\n  "role": "admin"\n}' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({\n  "name": "Sam",\n  "role": "admin"\n})\n});\nconst data = await response.json();', true],
  // Compact JSON stays compact on the single body line.
  ['POST with compact JSON body',
    { url: 'https://example.test/api/users', method: 'POST', body: '{"name":"Sam","role":"admin"}' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"name":"Sam","role":"admin"})\n});\nconst data = await response.json();', true],
  // Invalid JSON is not refused and not repaired: the trimmed text is
  // inserted verbatim inside JSON.stringify(...), exactly as typed.
  ['POST with invalid JSON body inserted verbatim',
    { url: 'https://example.test/api/users/1', method: 'POST', body: "{name: 'Sam'}" },
    'const response = await fetch("https://example.test/api/users/1", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({name: \'Sam\'})\n});\nconst data = await response.json();', true],
  // GET always emits method + the fixed Content-Type header, and no body line.
  ['GET without a body',
    { url: 'https://example.test/api/users', method: 'GET', body: '' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "GET",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  // A body typed on GET is dropped with no warning.
  ['GET with body typed but omitted',
    { url: 'https://example.test/api/status', method: 'GET', body: '{"ignored":true}' },
    'const response = await fetch("https://example.test/api/status", {\n  method: "GET",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  // PUT / PATCH / DELETE include a non-empty body exactly like POST.
  ['PUT with JSON body',
    { url: 'https://example.test/api/users/1', method: 'PUT', body: '{"name":"Sam","role":"admin"}' },
    'const response = await fetch("https://example.test/api/users/1", {\n  method: "PUT",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"name":"Sam","role":"admin"})\n});\nconst data = await response.json();', true],
  ['PATCH with JSON body',
    { url: 'https://example.test/api/users/1', method: 'PATCH', body: '{"role":"editor"}' },
    'const response = await fetch("https://example.test/api/users/1", {\n  method: "PATCH",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"role":"editor"})\n});\nconst data = await response.json();', true],
  ['DELETE with body included',
    { url: 'https://example.test/api/users/1', method: 'DELETE', body: '{"reason":"duplicate"}' },
    'const response = await fetch("https://example.test/api/users/1", {\n  method: "DELETE",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"reason":"duplicate"})\n});\nconst data = await response.json();', true],
  ['DELETE without a body',
    { url: 'https://example.test/api/users/1', method: 'DELETE', body: '' },
    'const response = await fetch("https://example.test/api/users/1", {\n  method: "DELETE",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  // Empty and whitespace-only bodies add no body line on any method.
  ['POST with empty body',
    { url: 'https://example.test/api/users', method: 'POST', body: '' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  ['POST with whitespace-only body omitted',
    { url: 'https://example.test/api/users', method: 'POST', body: '   ' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  // Trimming: URL and body ends are trimmed, inner text is kept.
  ['padded URL and body trimmed',
    { url: '  https://example.test/api/users  ', method: 'POST', body: '  {"a":1}  ' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"a":1})\n});\nconst data = await response.json();', true],
  // URL is JSON-stringified: a query string stays as typed, double quotes
  // inside it are backslash-escaped.
  ['URL with query string kept as typed',
    { url: 'https://example.test/api/search?q=fetch&page=2', method: 'GET', body: '' },
    'const response = await fetch("https://example.test/api/search?q=fetch&page=2", {\n  method: "GET",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  ['URL with double quotes JSON-escaped',
    { url: 'https://example.test/search?q="x"', method: 'GET', body: '' },
    'const response = await fetch("https://example.test/search?q=\\"x\\"", {\n  method: "GET",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', true],
  // Refusal: an empty or whitespace-only URL, whatever the other fields hold.
  ['empty URL refused',
    { url: '', method: 'POST', body: '{"a":1}' }, null, true],
  ['whitespace-only URL refused',
    { url: '   ', method: 'GET', body: '' }, null, true],
  // Processor-only cases the controls cannot produce.
  ['missing method falls back to POST',
    { url: 'https://example.test/api/users', method: '', body: '' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', false],
  ['lowercase method uppercased in snippet',
    { url: 'https://example.test/api/users', method: 'post', body: '{"a":1}' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({"a":1})\n});\nconst data = await response.json();', false],
  ['HEAD not in select and body omitted',
    { url: 'https://example.test/api/users', method: 'HEAD', body: '{"a":1}' },
    'const response = await fetch("https://example.test/api/users", {\n  method: "HEAD",\n  headers: { "Content-Type": "application/json" }\n});\nconst data = await response.json();', false],
];

const failures = [];
const cases = [];

for (const [name, input, expected, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = generateFetch(input).text;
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

// Structural invariants read from the branch: no async wrapper, no .then
// chain, no try/catch; the fixed Content-Type header is always present and
// no Accept header is ever emitted; GET/HEAD drop the body; the snippet
// ends with the response.json() line and carries no trailing newline; no meta.
const sample = generateFetch({ url: 'https://example.test/api/users', method: 'POST', body: '{"a":1}' });
if ('meta' in sample) failures.push('branch must return no meta');
if (sample.text.endsWith('\n')) failures.push('snippet must not end with a newline');
if (!sample.text.endsWith('const data = await response.json();')) failures.push('snippet must end with the response.json() line');
if (sample.text.includes('async function') || sample.text.includes('.then(') || sample.text.includes('try')) failures.push('snippet must have no async wrapper, .then chain or try/catch');
if (sample.text.includes('Accept')) failures.push('snippet must not emit an Accept header');
if (!sample.text.includes('headers: { "Content-Type": "application/json" }')) failures.push('fixed Content-Type header must always appear');
const getWithBody = generateFetch({ url: 'https://example.test/api/status', method: 'GET', body: '{"a":1}' });
if (getWithBody.text.includes('body:')) failures.push('GET must omit the body line even when a body is typed');
const invalid = generateFetch({ url: 'https://example.test/api/users/1', method: 'POST', body: "{name: 'Sam'}" });
if (!invalid.text.includes("body: JSON.stringify({name: 'Sam'})")) failures.push('invalid JSON must be inserted verbatim, not refused or repaired');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-suite.ts lines 629-641.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/fetch-generator/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/fetch-generator/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
