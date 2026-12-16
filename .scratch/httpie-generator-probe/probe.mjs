// Probe replicating the httpie-generator branch in
// src/tools/suite/dev-extras.ts (lines 596-605) verbatim, with
// hand-derived expected outputs asserted against it.
// input = String(values.input || '') is always '' for this slug (no
// 'input' field in registry), so url is just the trimmed URL field.
// Method is upper-cased; headers are split on \n, trimmed, blank lines
// dropped, each line kept verbatim except the name before the first ':'
// is trimmed and the rest after that first colon is rejoined with ':'
// (spaces after the colon are preserved, no colon line kept as-is, no
// quoting/escaping); body is trimmed and, if non-empty, appended for
// EVERY method as ` <<< ${JSON.stringify(body.trim())}`. URL is always
// JSON.stringify'd (double-quoted). No flags are ever emitted. Meta is
// always 'HTTPie command generated.'; there is no throw in the branch.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

function generateHttpie(values) {
  const input = String(values.input || '');
  const url = String(values.url || input).trim();
  const method = String(values.method || 'GET').toUpperCase();
  const body = String(values.body || '');
  const headersRaw = String(values.headers || '');
  const headerArgs = headersRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((h) => ` ${h.includes(':') ? h.split(':')[0].trim() + ':' + h.split(':').slice(1).join(':') : h}`).join('');
  const bodyArg = body.trim() ? ` <<< ${JSON.stringify(body.trim())}` : '';
  return { meta: 'HTTPie command generated.', text: `http ${method} ${JSON.stringify(url)}${headerArgs ? ` ${headerArgs}` : ''}${bodyArg}`, format: 'code' };
}

const cases = [
  {
    name: 'GET bare URL, no headers, no body',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: '', body: '' },
    expected: 'http GET "https://example.test/api/users"',
    live: true,
  },
  {
    name: 'POST with JSON body and two headers',
    input: {
      url: 'https://example.test/api/users',
      method: 'POST',
      headers: 'Content-Type: application/json\nAccept: application/json',
      body: '{"name":"Sam","role":"admin"}',
    },
    // Two spaces before the first header: headerArgs already starts with
    // a space and the template adds another one before it.
    expected: 'http POST "https://example.test/api/users"  Content-Type: application/json Accept: application/json <<< "{\\"name\\":\\"Sam\\",\\"role\\":\\"admin\\"}"',
    live: true,
  },
  {
    name: 'GET with query string in URL and one header',
    input: { url: 'https://example.test/api/search?q=httpie&page=2', method: 'GET', headers: 'Accept: application/json', body: '' },
    expected: 'http GET "https://example.test/api/search?q=httpie&page=2"  Accept: application/json',
    live: true,
  },
  {
    name: 'headers with colons inside values kept whole',
    input: {
      url: 'https://example.test/api/users',
      method: 'GET',
      headers: 'Referer: https://example.test/a:b\nX-Stamp: 2026-01-01T10:30:00Z',
      body: '',
    },
    expected: 'http GET "https://example.test/api/users"  Referer: https://example.test/a:b X-Stamp: 2026-01-01T10:30:00Z',
    live: true,
  },
  {
    name: 'header lines without colon kept verbatim, blank dropped, leading-colon and empty-value lines kept',
    input: {
      url: 'https://example.test/api/users',
      method: 'GET',
      headers: '\nAccept: application/json\nNoColonLine\n: orphan\nX-Empty:\n',
      body: '',
    },
    expected: 'http GET "https://example.test/api/users"  Accept: application/json NoColonLine : orphan X-Empty:',
    live: true,
  },
  {
    name: 'duplicate header names kept in order, padded name trimmed, spaces after colon preserved',
    input: {
      url: 'https://example.test/api/users',
      method: 'GET',
      headers: '  X-Tag :  one  \nX-Tag: two',
      body: '',
    },
    // Line 2 of input trims to "X-Tag: two"; line 1 becomes "X-Tag:  one"
    // (name trimmed, the two spaces after the colon are untouched).
    expected: 'http GET "https://example.test/api/users"  X-Tag:  one X-Tag: two',
    live: true,
  },
  {
    name: 'empty URL still generates, no refusal',
    input: { url: '', method: 'GET', headers: '', body: '' },
    expected: 'http GET ""',
    live: true,
  },
  {
    name: 'whitespace-only URL trimmed to empty',
    input: { url: '   ', method: 'GET', headers: '', body: '' },
    expected: 'http GET ""',
    live: true,
  },
  {
    name: 'padded URL trimmed, relative URL kept verbatim with no scheme added',
    input: { url: '  /api/users  ', method: 'GET', headers: '', body: '' },
    expected: 'http GET "/api/users"',
    live: true,
  },
  {
    name: 'lowercase method input uppercased (probe-only, select values are uppercase)',
    input: { url: 'https://example.test/api/users', method: 'post', headers: '', body: '' },
    expected: 'http POST "https://example.test/api/users"',
    live: false,
  },
  {
    name: 'body on GET is not dropped',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: '', body: '{"q":"x"}' },
    expected: 'http GET "https://example.test/api/users" <<< "{\\"q\\":\\"x\\"}"',
    live: true,
  },
  {
    name: 'body on DELETE is not dropped',
    input: { url: 'https://example.test/api/users/1', method: 'DELETE', headers: '', body: 'reason=cleanup' },
    expected: 'http DELETE "https://example.test/api/users/1" <<< "reason=cleanup"',
    live: true,
  },
  {
    name: 'non-JSON body quoted as one JSON string after <<<',
    input: { url: 'https://example.test/api/form', method: 'POST', headers: '', body: 'name=Sam&role=admin' },
    expected: 'http POST "https://example.test/api/form" <<< "name=Sam&role=admin"',
    live: true,
  },
  {
    name: 'PUT array body, no headers',
    input: { url: 'https://example.test/api/tags', method: 'PUT', headers: '', body: '["alpha","beta"]' },
    expected: 'http PUT "https://example.test/api/tags" <<< "[\\"alpha\\",\\"beta\\"]"',
    live: true,
  },
  {
    name: 'URL with double quotes JSON-escaped',
    input: { url: 'https://example.test/search?q="x"', method: 'GET', headers: '', body: '' },
    expected: 'http GET "https://example.test/search?q=\\"x\\""',
    live: true,
  },
  {
    name: 'body with quotes and shell metacharacters JSON-escaped, backticks untouched',
    input: { url: 'https://example.test/api/notes', method: 'POST', headers: '', body: 'say "hello" now; $(whoami) `id`' },
    expected: 'http POST "https://example.test/api/notes" <<< "say \\"hello\\" now; $(whoami) `id`"',
    live: true,
  },
  {
    name: 'header with quotes and shell metacharacters kept verbatim, unquoted and unescaped',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: 'X-Note: say "hi" $(whoami)', body: '' },
    expected: 'http GET "https://example.test/api/users"  X-Note: say "hi" $(whoami)',
    live: true,
  },
  {
    name: 'whitespace-only body and headers omitted',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: '   \n  ', body: '   ' },
    expected: 'http GET "https://example.test/api/users"',
    live: true,
  },
  {
    name: 'PATCH multiline body trimmed at ends, inner newline JSON-escaped',
    input: { url: 'https://example.test/api/users/1', method: 'PATCH', headers: '', body: '  {"name":"Sam",\n"role":"admin"}  ' },
    expected: 'http PATCH "https://example.test/api/users/1" <<< "{\\"name\\":\\"Sam\\",\\n\\"role\\":\\"admin\\"}"',
    live: true,
  },
];

const out = cases.map((c) => {
  const r = generateHttpie(c.input);
  assert.equal(r.text, c.expected, `mismatch in ${c.name}:\n got: ${JSON.stringify(r.text)}\n exp: ${JSON.stringify(c.expected)}`);
  assert.equal(r.meta, 'HTTPie command generated.');
  assert.equal(r.format, 'code');
  return { name: c.name, input: c.input, expected: r.text, meta: r.meta, format: r.format, live: c.live };
});

for (const c of out) {
  console.log(`=== ${c.name} ===`);
  console.log(JSON.stringify(c.input));
  console.log(c.expected);
  console.log('');
}

const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/httpie-generator/cases.json', import.meta.url));
mkdirSync(dirname(fixturePath), { recursive: true });
writeFileSync(fixturePath, JSON.stringify({ cases: out }, null, 2) + '\n');
console.log(`wrote ${out.length} cases (${out.filter((c) => c.live).length} live) to ${fixturePath}`);
console.log('all hand-derived expectations passed');
