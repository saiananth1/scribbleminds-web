// Probe for the HTTP Client studio.
// The functions below replicate, in behaviour, the client code in
// src/components/interactive/HttpClientStudio.astro (lines 54-102):
//   parseHeaders: split \r?\n, first ':' with index > 0, trim name/value.
//   buildCurl: `curl -X ${method} ${JSON.stringify(url)}`, one
//     `-H ${JSON.stringify(`${k}: ${v}`)}` per parsed header, and
//     `-d ${JSON.stringify(body)}` only when the trimmed body is non-empty
//     and the method is not GET/DELETE; joined by ' \\\n  '.
//   Send: url trimmed, empty -> status 'Enter a URL first.' and return;
//     init = { method, headers } plus body only when the trimmed body is
//     non-empty and the method is not GET/DELETE; then
//     status `Sending ${method} ${url}…`, meta cleared, started =
//     performance.now(), fetch(url, init), elapsed rounded right after
//     fetch resolves (before res.text()), meta
//     `${status} ${statusText} · ${elapsed} ms · ${text.length
//       .toLocaleString()} chars`, status 'Response received.', pretty =
//     JSON.stringify(JSON.parse(text), null, 2) or raw text on failure,
//     output `${status} ${statusText}\n${headers.join('\n')}\n\n${pretty}`.
//   Catch: status 'Request blocked (usually CORS). ...' and output
//     `Fetch failed: ${err.message}\n\nThe server likely blocks ...\n\n
//      Equivalent cURL:\n${buildCurl()}`.
// Landing stage (StudioHeroShell.astro): the entry field is
// [data-entry-for="url"] labelled "Request URL"; [data-studio-launch]
// ("Open HTTP Client") copies it to the workspace [data-url] field and
// opens the studio. Workspace controls: [data-method] select GET/POST/
// PUT/PATCH/DELETE (GET first), [data-url], [data-action="send"]
// "Send Request", [data-headers] "Headers (one per line, “Name: value”)",
// [data-body] "Body (POST, PUT or PATCH)", [data-action="curl"]
// "Copy as cURL", [data-meta], [data-output] (initial text "The response
// will appear here."), [data-status].
// No network is used here: responses are fixed synthetic objects and the
// formatting functions are the replicated code above. Expected strings
// were derived by reading HttpClientStudio.astro first, then checked
// against this replication; a mismatch fails the probe.
// Cases marked live:false need a response shape the live page cannot be
// made to produce exactly (e.g. a response with no headers at all, which
// Playwright/server responses always exceed) or only exercise the
// headers/cURL builders; they are documented, not replayed verbatim.

import { mkdirSync, writeFileSync } from 'node:fs';

function parseHeaders(headersText) {
  const headers = {};
  for (const line of (headersText || '').split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return headers;
}

function buildCurl({ method, url, headersText, body }) {
  const m = method || 'GET';
  const u = (url || '').trim();
  const parts = [`curl -X ${m} ${JSON.stringify(u)}`];
  for (const [k, v] of Object.entries(parseHeaders(headersText))) parts.push(`-H ${JSON.stringify(`${k}: ${v}`)}`);
  const b = (body || '').trim();
  if (b && !['GET', 'DELETE'].includes(m)) parts.push(`-d ${JSON.stringify(b)}`);
  return parts.join(' \\\n  ');
}

function buildInit({ method, headersText, body }) {
  const m = method || 'GET';
  const headers = parseHeaders(headersText);
  const bodyText = (body || '').trim();
  const init = { method: m, headers };
  if (bodyText && !['GET', 'DELETE'].includes(m)) init.body = bodyText;
  return init;
}

function formatResponse({ status, statusText, headers, text, elapsedMs }) {
  const headerLines = [];
  for (const [k, v] of headers) headerLines.push(`${k}: ${v}`);
  const meta = `${status} ${statusText} · ${elapsedMs} ms · ${text.length.toLocaleString()} chars`;
  let pretty = text;
  try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch { /* keep raw */ }
  const output = `${status} ${statusText}\n${headerLines.join('\n')}\n\n${pretty}`;
  return { output, meta, pretty, headerLines };
}

function formatError(errMessage, input) {
  const status = 'Request blocked (usually CORS). The equivalent cURL command is shown below — run it in a terminal instead.';
  const output = `Fetch failed: ${errMessage}\n\nThe server likely blocks cross-origin browser requests (CORS) or requires authentication.\n\nEquivalent cURL:\n${buildCurl(input)}`;
  return { status, output };
}

function sendGuard(url) {
  if (!(url || '').trim()) return 'Enter a URL first.';
  return null;
}

// Each row: name, kind, live, input, response (or errorMessage), elapsedMs.
// expected* strings are hand-derived from the code above.
const rows = [
  {
    name: 'GET same-origin JSON response',
    kind: 'response', live: true,
    input: { method: 'GET', url: '/http-client-probe/probe.json', headersText: '', body: '' },
    response: { status: 200, statusText: 'OK', headers: [['content-type', 'application/json'], ['x-probe-id', 'http-client-1']], text: '{"ok":true,"count":2}' },
    elapsedMs: 42,
    expectedOutput: '200 OK\ncontent-type: application/json\nx-probe-id: http-client-1\n\n{\n  "ok": true,\n  "count": 2\n}',
    expectedMeta: '200 OK · 42 ms · 21 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: 'POST with JSON headers and body',
    kind: 'response', live: true,
    input: { method: 'POST', url: '/http-client-probe/items', headersText: 'Content-Type: application/json\nAccept: application/json', body: '{"name":"Ada"}' },
    response: { status: 201, statusText: 'Created', headers: [['content-type', 'application/json'], ['location', '/http-client-probe/items/7']], text: '{"id":7,"name":"Ada"}' },
    elapsedMs: 37,
    expectedOutput: '201 Created\ncontent-type: application/json\nlocation: /http-client-probe/items/7\n\n{\n  "id": 7,\n  "name": "Ada"\n}',
    expectedMeta: '201 Created · 37 ms · 21 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: 'GET with body typed but omitted, plain text kept raw',
    kind: 'response', live: true,
    input: { method: 'GET', url: '/http-client-probe/plain', headersText: '', body: '{"ignored":true}' },
    response: { status: 200, statusText: 'OK', headers: [['content-type', 'text/plain; charset=utf-8']], text: 'probe text' },
    elapsedMs: 11,
    expectedOutput: '200 OK\ncontent-type: text/plain; charset=utf-8\n\nprobe text',
    expectedMeta: '200 OK · 11 ms · 10 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: 'DELETE with body typed but omitted, empty body',
    kind: 'response', live: true,
    input: { method: 'DELETE', url: '/http-client-probe/items/42', headersText: '', body: '{"reason":"gone"}' },
    response: { status: 204, statusText: 'No Content', headers: [['x-probe-id', 'http-client-4']], text: '' },
    elapsedMs: 7,
    expectedOutput: '204 No Content\nx-probe-id: http-client-4\n\n',
    expectedMeta: '204 No Content · 7 ms · 0 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: '404 response shown the same way',
    kind: 'response', live: true,
    input: { method: 'GET', url: '/http-client-probe/missing', headersText: '', body: '' },
    response: { status: 404, statusText: 'Not Found', headers: [['content-type', 'text/html; charset=utf-8']], text: 'Not found: /http-client-probe/missing' },
    elapsedMs: 19,
    expectedOutput: '404 Not Found\ncontent-type: text/html; charset=utf-8\n\nNot found: /http-client-probe/missing',
    expectedMeta: '404 Not Found · 19 ms · 37 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: 'fetch rejection shows Fetch failed and equivalent cURL',
    kind: 'error', live: true,
    input: { method: 'GET', url: 'http://127.0.0.1/http-client-probe/blocked', headersText: 'Accept: application/json', body: '' },
    errorMessage: 'Failed to fetch',
    expectedOutput: 'Fetch failed: Failed to fetch\n\nThe server likely blocks cross-origin browser requests (CORS) or requires authentication.\n\nEquivalent cURL:\ncurl -X GET "http://127.0.0.1/http-client-probe/blocked" \\\n  -H "Accept: application/json"',
    expectedStatus: 'Request blocked (usually CORS). The equivalent cURL command is shown below — run it in a terminal instead.',
  },
  {
    name: 'empty URL refused',
    kind: 'refusal', live: true,
    input: { method: 'POST', url: '', headersText: 'Content-Type: application/json', body: '{"a":1}' },
    expectedStatus: 'Enter a URL first.',
  },
  {
    name: 'whitespace-only URL refused',
    kind: 'refusal', live: true,
    input: { method: 'GET', url: '   ', headersText: '', body: '' },
    expectedStatus: 'Enter a URL first.',
  },
  {
    name: 'headers parsing edges and cURL quoting',
    kind: 'parse', live: false,
    input: {
      method: 'POST', url: '/http-client-probe/items',
      headersText: 'Content-Type: application/json\nX-Time: 10:30:00\nno colon line\n: missing name\n X-Probe :  spaced  \nX-Duplicate: first\nX-Duplicate: second',
      body: ' {"a":1} ',
    },
    expectedParsedHeaders: { 'Content-Type': 'application/json', 'X-Time': '10:30:00', 'X-Probe': 'spaced', 'X-Duplicate': 'second' },
    expectedCurl: 'curl -X POST "/http-client-probe/items" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Time: 10:30:00" \\\n  -H "X-Probe: spaced" \\\n  -H "X-Duplicate: second" \\\n  -d "{\\"a\\":1}"',
  },
  {
    name: 'response with no headers',
    kind: 'response', live: false,
    input: { method: 'GET', url: '/http-client-probe/plain', headersText: '', body: '' },
    response: { status: 200, statusText: 'OK', headers: [], text: 'plain' },
    elapsedMs: 3,
    expectedOutput: '200 OK\n\n\nplain',
    expectedMeta: '200 OK · 3 ms · 5 chars',
    expectedStatus: 'Response received.',
  },
  {
    name: 'PUT with whitespace-only body sends no body',
    kind: 'parse', live: false,
    input: { method: 'PUT', url: '/http-client-probe/items/7', headersText: '', body: '   ' },
    expectedParsedHeaders: {},
    expectedCurl: 'curl -X PUT "/http-client-probe/items/7"',
  },
];

const failures = [];
const cases = [];

for (const row of rows) {
  const input = row.input;
  const guard = sendGuard(input.url);
  const init = guard ? null : buildInit(input);
  const curl = buildCurl(input);
  let expectedOutput = row.expectedOutput ?? null;
  let expectedMeta = row.expectedMeta ?? null;
  let expectedStatus = row.expectedStatus ?? null;

  if (row.kind === 'response') {
    const formatted = formatResponse({ ...row.response, elapsedMs: row.elapsedMs });
    if (formatted.output !== row.expectedOutput) failures.push(`${row.name}: output expected ${JSON.stringify(row.expectedOutput)}, got ${JSON.stringify(formatted.output)}`);
    if (formatted.meta !== row.expectedMeta) failures.push(`${row.name}: meta expected ${JSON.stringify(row.expectedMeta)}, got ${JSON.stringify(formatted.meta)}`);
    expectedOutput = formatted.output;
    expectedMeta = formatted.meta;
    expectedStatus = 'Response received.';
  } else if (row.kind === 'error') {
    const formatted = formatError(row.errorMessage, input);
    if (formatted.output !== row.expectedOutput) failures.push(`${row.name}: output expected ${JSON.stringify(row.expectedOutput)}, got ${JSON.stringify(formatted.output)}`);
    if (formatted.status !== row.expectedStatus) failures.push(`${row.name}: status expected ${JSON.stringify(row.expectedStatus)}, got ${JSON.stringify(formatted.status)}`);
    expectedOutput = formatted.output;
    expectedStatus = formatted.status;
  } else if (row.kind === 'refusal') {
    if (guard !== row.expectedStatus) failures.push(`${row.name}: guard expected ${JSON.stringify(row.expectedStatus)}, got ${JSON.stringify(guard)}`);
  } else if (row.kind === 'parse') {
    const parsed = parseHeaders(input.headersText);
    if (JSON.stringify(parsed) !== JSON.stringify(row.expectedParsedHeaders)) failures.push(`${row.name}: headers expected ${JSON.stringify(row.expectedParsedHeaders)}, got ${JSON.stringify(parsed)}`);
    if (curl !== row.expectedCurl) failures.push(`${row.name}: curl expected ${JSON.stringify(row.expectedCurl)}, got ${JSON.stringify(curl)}`);
  }

  cases.push({
    name: row.name,
    kind: row.kind,
    live: row.live,
    input,
    request: init ? {
      method: init.method,
      headers: init.headers,
      body: 'body' in init ? init.body : null,
      hasBody: 'body' in init,
      curl,
    } : null,
    response: row.response ?? null,
    errorMessage: row.errorMessage ?? null,
    expectedOutput,
    expectedMeta,
    expectedStatus,
    ...(row.kind === 'parse' ? { expectedParsedHeaders: row.expectedParsedHeaders, expectedCurl: row.expectedCurl } : {}),
  });
  console.log(`${row.name}\n  input:  ${JSON.stringify(input)}\n  init:   ${JSON.stringify(init)}\n  curl:   ${JSON.stringify(curl)}\n  output: ${JSON.stringify(expectedOutput)}`);
}

// Structural invariants from the code: GET/DELETE never carry a body in
// init or in the cURL -d line; POST/PUT/PATCH do when trimmed non-empty;
// a JSON body is reprinted with two-space indent, non-JSON stays raw.
const getInit = buildInit({ method: 'GET', headersText: '', body: '{"ignored":true}' });
if ('body' in getInit) failures.push('GET init must have no body property');
const delInit = buildInit({ method: 'DELETE', headersText: '', body: '{"reason":"gone"}' });
if ('body' in delInit) failures.push('DELETE init must have no body property');
const postInit = buildInit({ method: 'POST', headersText: '', body: '  {"a":1}  ' });
if (postInit.body !== '{"a":1}') failures.push(`POST body must be trimmed, got ${JSON.stringify(postInit.body)}`);
const jsonPretty = formatResponse({ status: 200, statusText: 'OK', headers: [], text: '{"b":[1,2]}', elapsedMs: 1 });
if (!jsonPretty.pretty.includes('\n  "b": [\n    1,')) failures.push(`JSON pretty must use two-space indent, got ${JSON.stringify(jsonPretty.pretty)}`);
const rawKept = formatResponse({ status: 200, statusText: 'OK', headers: [], text: 'plain {not json}', elapsedMs: 1 });
if (rawKept.pretty !== 'plain {not json}') failures.push('non-JSON body must be kept raw');
// The client sets no timeout/abort and no redirect/mode/credentials/cache
// options: init only ever carries method, headers and optionally body.
for (const key of Object.keys(postInit)) {
  if (!['method', 'headers', 'body'].includes(key)) failures.push(`unexpected fetch option ${key}`);
}

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${rows.length} cases match expectations derived from HttpClientStudio.astro.`);

const fixturePath = new URL('../../tests/fixtures/examples/http-client/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/http-client/', import.meta.url), { recursive: true });
writeFileSync(fixturePath, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`Wrote ${fixturePath.pathname}`);
