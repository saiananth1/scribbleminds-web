// Probe for the curl-converter tool.
// convert() copies the slug branch in src/tools/suite/dev-extras.ts
// (processDevExtras, curl-converter at lines 562-593, with
// `const input = String(values.input || '')` at line 95) verbatim:
//   const target = String(values.target || 'fetch');
//   const tokens = input.match(/"([^"]*)"|'([^']*)'|\S+/g)
//     ?.map((t) => t.replace(/^['"]|['"]$/g, '')) ?? [];
//   let url = ''; let method = 'GET'; const headers = []; let data = '';
//   -X/--request sets method (upper-cased); -H/--header splits the next
//   token at its first ':' (kept only when that colon is not at index 0);
//   -d/--data/--data-raw/--data-binary sets data and flips GET to POST;
//   any other token starting with http (or matching ^https?:// without a
//   leading '-') becomes the URL. Everything else is ignored silently.
//   fetch/axios/python/go emit their snippets; any other target falls
//   through to a normalised curl command. The branch never throws: it
//   always returns { meta, text, format: 'code' }.
// The registry entry (src/tools/suite/registry.ts line 3936) defines the
// fields this probe feeds, in order: input textarea (6 rows, label
// "Input text" from FIELD_LABELS_JELLY) and target select (label "Target",
// values fetch/axios/python/go/curl, initial fetch). The description
// mentions PHP, but there is no php branch in the code: an unknown target
// value falls through to the curl output (documented below, live:false).
// On the landing stage only the input textarea is primary
// (src/components/WorkbenchWorkflow.astro sourceFields logic: every
// textarea is a source field), so Target is secondary and hidden until
// the first "cURL Converter" click opens the workspace.
//
// Every expected string below was written by reading that branch first
// and then checked against convert(); a mismatch fails the probe. Cases
// the live controls cannot produce (an unknown target value such as
// 'php' and a missing target) are marked live:false and are NOT replayed
// in the Playwright spec; they document processor behaviour only.
//
// Equivalence: convert() is the branch copied token for token (same
// regexes, same branch order, same template literals), with only the
// surrounding processDevExtras plumbing (slug dispatch, `input` binding)
// reproduced. The probe asserts the hand-derived strings, the meta line
// for every case, that no case throws, and the structural quirks
// (axios raw data, go blank line, POST inference).

import { mkdirSync, writeFileSync } from 'node:fs';

function convert(values) {
  const input = String(values.input || '');
  const target = String(values.target || 'fetch');
  const tokens = input.match(/"([^"]*)"|'([^']*)'|\S+/g)?.map((t) => t.replace(/^['"]|['"]$/g, '')) ?? [];
  let url = '';
  let method = 'GET';
  const headers = [];
  let data = '';
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t === '-X' || t === '--request') method = (tokens[++i] ?? method).toUpperCase();
    else if (t === '-H' || t === '--header') {
      const h = tokens[++i] ?? '';
      const c = h.indexOf(':');
      if (c > 0) headers.push([h.slice(0, c).trim(), h.slice(c + 1).trim()]);
    } else if (['-d', '--data', '--data-raw', '--data-binary'].includes(t)) { data = tokens[++i] ?? ''; if (method === 'GET') method = 'POST'; }
    else if (!t.startsWith('-') && /^https?:\/\//.test(t)) url = t;
    else if (t.startsWith('http')) url = t;
  }
  const headerObj = headers.length ? `{\n${headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }` : '{}';
  let text = '';
  if (target === 'fetch') {
    text = `fetch(${JSON.stringify(url)}, {\n  method: ${JSON.stringify(method)},\n  headers: ${headerObj}${data ? `,\n  body: ${JSON.stringify(data)}` : ''}\n});`;
  } else if (target === 'axios') {
    text = `await axios({\n  url: ${JSON.stringify(url)},\n  method: ${JSON.stringify(method.toLowerCase())},\n  headers: ${headerObj}${data ? `,\n  data: ${data}` : ''}\n});`;
  } else if (target === 'python') {
    text = `import requests\n\nresp = requests.request(${JSON.stringify(method)}, ${JSON.stringify(url)}, headers={${headers.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')}${data ? `, data=${JSON.stringify(data)}` : ''}})\nprint(resp.status_code)`;
  } else if (target === 'go') {
    text = `req, _ := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, ${data ? `strings.NewReader(${JSON.stringify(data)})` : 'nil'})\n${headers.map(([k, v]) => `req.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`).join('\n')}\nresp, err := http.DefaultClient.Do(req)`;
  } else {
    text = `curl -X ${method} ${JSON.stringify(url)}${headers.map(([k, v]) => ` \\\n  -H ${JSON.stringify(`${k}: ${v}`)}`).join('')}${data ? ` \\\n  -d ${JSON.stringify(data)}` : ''}`;
  }
  return { meta: `Converted cURL to ${target} (${method} ${url || '(no URL found)'}).`, text, format: 'code' };
}

const POST_CMD = 'curl -X POST https://api.example.com/v1/items -H "Content-Type: application/json" -d \'{"name":"sample"}\'';
const POST_FETCH = 'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json"\n  },\n  body: "{\\"name\\":\\"sample\\"}"\n});';
const POST_CURL = 'curl -X POST "https://api.example.com/v1/items" \\\n  -H "Content-Type: application/json" \\\n  -d "{\\"name\\":\\"sample\\"}"';

// name, values (field values in registry order), expected text, expected meta, live
const rows = [
  // The five targets on the plain shapes.
  ['GET simple to fetch', { input: 'curl https://api.example.com/v1/documents', target: 'fetch' },
    'fetch("https://api.example.com/v1/documents", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/documents).', true],
  ['POST with header and JSON body to fetch', { input: POST_CMD, target: 'fetch' },
    POST_FETCH,
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  ['POST with header and JSON body to axios', { input: POST_CMD, target: 'axios' },
    'await axios({\n  url: "https://api.example.com/v1/items",\n  method: "post",\n  headers: {\n    "Content-Type": "application/json"\n  },\n  data: {"name":"sample"}\n});',
    'Converted cURL to axios (POST https://api.example.com/v1/items).', true],
  ['POST with header and JSON body to python', { input: POST_CMD, target: 'python' },
    'import requests\n\nresp = requests.request("POST", "https://api.example.com/v1/items", headers={"Content-Type": "application/json", data="{\\"name\\":\\"sample\\"}"})\nprint(resp.status_code)',
    'Converted cURL to python (POST https://api.example.com/v1/items).', true],
  ['POST with header and JSON body to go', { input: POST_CMD, target: 'go' },
    'req, _ := http.NewRequest("POST", "https://api.example.com/v1/items", strings.NewReader("{\\"name\\":\\"sample\\"}"))\nreq.Header.Set("Content-Type", "application/json")\nresp, err := http.DefaultClient.Do(req)',
    'Converted cURL to go (POST https://api.example.com/v1/items).', true],
  ['POST with header and JSON body to curl', { input: POST_CMD, target: 'curl' },
    POST_CURL,
    'Converted cURL to curl (POST https://api.example.com/v1/items).', true],
  ['GET simple to go leaves a blank header line', { input: 'curl https://api.example.com/v1/documents', target: 'go' },
    'req, _ := http.NewRequest("GET", "https://api.example.com/v1/documents", nil)\n\nresp, err := http.DefaultClient.Do(req)',
    'Converted cURL to go (GET https://api.example.com/v1/documents).', true],
  // Tokenizer: backslash line continuations become stray "\" tokens that
  // the loop ignores, so a continued command parses like its one-line form.
  ['line continuations with backslash joins', { input: 'curl -X POST https://api.example.com/v1/items \\\n  -H "Content-Type: application/json" \\\n  -d \'{"name":"sample"}\'', target: 'fetch' },
    POST_FETCH,
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  // Method rules: GET is the default; a data flag flips GET to POST at the
  // moment it is seen, so an earlier -X GET with a later -d stays POST...
  ['method inferred from -d without -X', { input: "curl https://api.example.com/v1/items -d 'name=sample'", target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {},\n  body: "name=sample"\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  // ...while a -d seen before "-X GET" flips to POST and then back to GET.
  ['data before -X GET flips back to GET', { input: 'curl -d \'{"a":1}\' -X GET https://api.example.com/v1/items', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "GET",\n  headers: {},\n  body: "{\\"a\\":1}"\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/items).', true],
  ['lowercase method uppercased', { input: 'curl -X post https://api.example.com/v1/items', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {}\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  // Long forms of the three recognised flags.
  ['long forms --request --header --data', { input: 'curl --request PUT https://api.example.com/v1/items/42 --header "Authorization: Bearer TOKEN" --data \'{"name":"Ada"}\'', target: 'fetch' },
    'fetch("https://api.example.com/v1/items/42", {\n  method: "PUT",\n  headers: {\n    "Authorization": "Bearer TOKEN"\n  },\n  body: "{\\"name\\":\\"Ada\\"}"\n});',
    'Converted cURL to fetch (PUT https://api.example.com/v1/items/42).', true],
  ['--data-raw recognised and infers POST', { input: 'curl --data-raw \'{"a":1}\' https://api.example.com/v1/items', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {},\n  body: "{\\"a\\":1}"\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  // Quoting: a double-quoted value keeps its inner space as one token.
  ['double-quoted body with a space', { input: 'curl -X POST https://api.example.com/v1/notes -d "name=Ada Lovelace"', target: 'fetch' },
    'fetch("https://api.example.com/v1/notes", {\n  method: "POST",\n  headers: {},\n  body: "name=Ada Lovelace"\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/notes).', true],
  // Headers: repeatable, kept in order; python inlines them on one line.
  ['two headers to python', { input: 'curl -X POST https://api.example.com/v1/items -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" -d \'{"name":"sample"}\'', target: 'python' },
    'import requests\n\nresp = requests.request("POST", "https://api.example.com/v1/items", headers={"Content-Type": "application/json", "Authorization": "Bearer TOKEN", data="{\\"name\\":\\"sample\\"}"})\nprint(resp.status_code)',
    'Converted cURL to python (POST https://api.example.com/v1/items).', true],
  ['header without a colon dropped', { input: 'curl https://api.example.com/v1/items -H "X-Broken"', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/items).', true],
  // Data: the last -d wins; an empty -d value adds no body line.
  ['repeated -d last one wins', { input: 'curl -X POST https://api.example.com/v1/items -d \'{"a":1}\' -d \'{"b":2}\'', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {},\n  body: "{\\"b\\":2}"\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  ['empty -d value adds no body', { input: "curl -X POST https://api.example.com/v1/items -d ''", target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {}\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', true],
  // Axios inserts the data raw, with no quoting of its own.
  ['axios plain-text body inserted raw', { input: "curl -X POST https://api.example.com/v1/notes -d 'hello world'", target: 'axios' },
    'await axios({\n  url: "https://api.example.com/v1/notes",\n  method: "post",\n  headers: {},\n  data: hello world\n});',
    'Converted cURL to axios (POST https://api.example.com/v1/notes).', true],
  // Unrecognised flags and their values are dropped silently.
  ['boolean and auth flags dropped silently', { input: 'curl -sSL -k -u user:pass https://api.example.com/v1/me', target: 'fetch' },
    'fetch("https://api.example.com/v1/me", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/me).', true],
  ['form flag and its value dropped', { input: 'curl -X POST https://api.example.com/v1/upload -F "title=Vacation photo"', target: 'fetch' },
    'fetch("https://api.example.com/v1/upload", {\n  method: "POST",\n  headers: {}\n});',
    'Converted cURL to fetch (POST https://api.example.com/v1/upload).', true],
  // Shell forms real curl accepts but this tokenizer does not: a glued
  // value (-dname=sample) and an equals form (--request=POST) are single
  // tokens that match no recognised flag exactly.
  ['glued -d value not recognised', { input: 'curl https://api.example.com/v1/items -dname=sample', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/items).', true],
  ['equals form --request=POST not recognised', { input: 'curl --request=POST https://api.example.com/v1/items', target: 'fetch' },
    'fetch("https://api.example.com/v1/items", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://api.example.com/v1/items).', true],
  // URL rules: the last http token wins; a scheme is required.
  ['last URL token wins', { input: 'curl https://first.example.com/a https://second.example.com/b', target: 'fetch' },
    'fetch("https://second.example.com/b", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET https://second.example.com/b).', true],
  // No refusal anywhere: empty, URL-less and scheme-less commands still
  // emit code with an empty URL and "(no URL found)" in the meta line.
  ['empty input still emits fetch', { input: '', target: 'fetch' },
    'fetch("", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET (no URL found)).', true],
  ['command without a URL still emits', { input: 'curl -X GET', target: 'fetch' },
    'fetch("", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET (no URL found)).', true],
  ['URL without a scheme is not found', { input: 'curl example.com/v1/items', target: 'fetch' },
    'fetch("", {\n  method: "GET",\n  headers: {}\n});',
    'Converted cURL to fetch (GET (no URL found)).', true],
  // Processor-only cases the controls cannot produce.
  ['unknown target falls through to curl', { input: POST_CMD, target: 'php' },
    POST_CURL,
    'Converted cURL to php (POST https://api.example.com/v1/items).', false],
  ['missing target falls back to fetch', { input: POST_CMD, target: '' },
    POST_FETCH,
    'Converted cURL to fetch (POST https://api.example.com/v1/items).', false],
];

const failures = [];
const cases = [];

for (const [name, values, expectedText, expectedMeta, live] of rows) {
  let actual = null;
  let error = null;
  try {
    actual = convert(values);
  } catch (err) {
    error = err.message;
  }
  if (error !== null) failures.push(`${name}: branch threw ${JSON.stringify(error)} (it never throws)`);
  else if (actual.text !== expectedText) failures.push(`${name}: expected text ${JSON.stringify(expectedText)}, got ${JSON.stringify(actual.text)}`);
  else if (actual.meta !== expectedMeta) failures.push(`${name}: expected meta ${JSON.stringify(expectedMeta)}, got ${JSON.stringify(actual.meta)}`);
  else if (actual.format !== 'code') failures.push(`${name}: expected format code, got ${JSON.stringify(actual.format)}`);
  cases.push({ name, input: values, expected: expectedText, meta: expectedMeta, error: null, format: 'code', live });
  console.log(`${name}\n  input:  ${JSON.stringify(values)}\n  output: ${JSON.stringify(actual?.text ?? `ERROR: ${error}`)}\n  meta:   ${JSON.stringify(actual?.meta ?? '')}`);
}

// Structural invariants read from the branch.
const sample = convert({ input: POST_CMD, target: 'axios' });
if (!sample.text.includes('data: {"name":"sample"}')) failures.push('axios must insert the data raw, unquoted');
const goSample = convert({ input: 'curl https://api.example.com/v1/documents', target: 'go' });
if (!goSample.text.includes('nil)\n\nresp')) failures.push('go with no headers must keep the blank line between NewRequest and Do');
const pythonSample = convert({ input: POST_CMD, target: 'python' });
if (!pythonSample.text.includes('headers={"Content-Type": "application/json", data=')) failures.push('python data= must sit inside the headers braces, as the template emits it');
const inferred = convert({ input: "curl https://api.example.com/v1/items -d 'name=sample'", target: 'fetch' });
if (!inferred.text.includes('method: "POST"')) failures.push('-d with no -X must infer POST');
const empty = convert({ input: '', target: 'fetch' });
if (!empty.meta.endsWith('(no URL found)).')) failures.push('empty input meta must end with (no URL found)).');

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match the expectations derived from dev-extras.ts lines 562-593.`);

// Emit the fixture book the Playwright spec replays live cases from.
const fixturePath = new URL('../../tests/fixtures/examples/curl-converter/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/curl-converter/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
