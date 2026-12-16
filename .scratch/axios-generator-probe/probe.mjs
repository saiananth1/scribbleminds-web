// Probe replicating the axios-generator branch in
// src/tools/suite/dev-extras.ts (processDevExtras, slug === 'axios-generator')
// verbatim for the template, header parsing and body handling.
// The branch uses `const url = String(values.url || input).trim()` where
// input = String(values.input || '') is always '' for this slug (the tool
// has no 'input' field in src/tools/suite/registry.ts), so url is simply
// the trimmed URL field. It never throws: no URL validation, invalid JSON
// bodies fall back to the raw trimmed text, and header lines without a
// ':' after at least one character are silently dropped.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function generateAxios(values) {
  const input = String(values.input || '');
  const url = String(values.url || input).trim();
  const method = String(values.method || 'GET').toUpperCase();
  const body = String(values.body || '');
  const headersRaw = String(values.headers || '');
  const headerPairs = headersRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const c = line.indexOf(':');
    return c > 0 ? `${JSON.stringify(line.slice(0, c).trim())}: ${JSON.stringify(line.slice(c + 1).trim())}` : null;
  }).filter(Boolean).join(',\n    ');
  let parsedBody = body.trim();
  try { parsedBody = JSON.stringify(JSON.parse(parsedBody), null, 2); } catch { /* keep raw */ }
  return {
    meta: 'Axios snippet generated.',
    text: `import axios from 'axios';\n\nconst response = await axios({\n  url: ${JSON.stringify(url)},\n  method: ${JSON.stringify(method.toLowerCase())}${headerPairs ? `,\n  headers: {\n    ${headerPairs}\n  }` : ''}${body.trim() ? `,\n  data: ${parsedBody.startsWith('{') || parsedBody.startsWith('[') ? parsedBody : JSON.stringify(parsedBody)}` : ''}\n});\nconsole.log(response.data);`,
    format: 'code',
  };
}

const cases = [
  {
    name: 'GET simple, no headers, no body',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: '', body: '' },
  },
  {
    name: 'POST JSON body with two headers',
    input: {
      url: 'https://example.test/api/users',
      method: 'POST',
      headers: 'Content-Type: application/json\nAccept: application/json',
      body: '{"name":"Sam","role":"admin"}',
    },
  },
  {
    name: 'GET with query string in URL and one header',
    input: {
      url: 'https://example.test/api/search?q=axios&page=2',
      method: 'GET',
      headers: 'Accept: application/json',
      body: '',
    },
  },
  {
    name: 'PUT array body, no headers',
    input: { url: 'https://example.test/api/tags', method: 'PUT', headers: '', body: '["alpha","beta"]' },
  },
  {
    name: 'POST raw non-JSON body not starting with brace',
    input: { url: 'https://example.test/api/form', method: 'POST', headers: '', body: 'name=Sam&role=admin' },
  },
  {
    name: 'POST quoted text body with double quotes inside',
    input: { url: 'https://example.test/api/notes', method: 'POST', headers: '', body: 'say "hello" now' },
  },
  {
    name: 'POST JSON scalar number body',
    input: { url: 'https://example.test/api/count', method: 'POST', headers: '', body: '123' },
  },
  {
    name: 'PATCH invalid JSON starting with brace kept verbatim',
    input: { url: 'https://example.test/api/users/1', method: 'PATCH', headers: '', body: "{name: 'Sam'}" },
  },
  {
    name: 'DELETE with header whose value contains a colon and quotes',
    input: {
      url: 'https://example.test/api/users/1',
      method: 'DELETE',
      headers: 'X-Stamp: 2026-01-01T10:30:00Z\nX-Note: say "hi"',
      body: '',
    },
  },
  {
    name: 'headers: blank, colonless and leading-colon lines dropped, empty value kept',
    input: {
      url: 'https://example.test/api/users',
      method: 'GET',
      headers: '\nAccept: application/json\nNoColonLine\n: orphan\nX-Empty:\n',
      body: '',
    },
  },
  {
    name: 'headers: padded name and value trimmed, duplicate names kept in order',
    input: {
      url: 'https://example.test/api/users',
      method: 'GET',
      headers: '  X-Tag :  one  \nX-Tag: two',
      body: '',
    },
  },
  {
    name: 'empty URL still generates, no refusal',
    input: { url: '', method: 'GET', headers: '', body: '' },
  },
  {
    name: 'padded URL trimmed, relative URL kept verbatim',
    input: { url: '  /api/users  ', method: 'GET', headers: '', body: '' },
  },
  {
    name: 'URL with double quotes JSON-escaped',
    input: { url: 'https://example.test/search?q="x"', method: 'GET', headers: '', body: '' },
  },
  {
    name: 'whitespace-only body and headers omitted',
    input: { url: 'https://example.test/api/users', method: 'GET', headers: '   \n  ', body: '   ' },
  },
  {
    name: 'lowercase method input uppercased then lowercased in output',
    input: { url: 'https://example.test/api/users', method: 'post', headers: '', body: '' },
  },
  {
    name: 'POST JSON string body becomes escaped string data',
    input: { url: 'https://example.test/api/notes', method: 'POST', headers: '', body: '"hi"' },
  },
  {
    name: 'POST invalid body starting with bracket kept verbatim',
    input: { url: 'https://example.test/api/tags', method: 'POST', headers: '', body: '[alpha, beta' },
  },
];

const out = cases.map((c) => {
  const r = generateAxios(c.input);
  return { name: c.name, input: c.input, expected: r.text, meta: r.meta, format: r.format };
});

for (const c of out) {
  console.log(`=== ${c.name} ===`);
  console.log(JSON.stringify(c.input));
  console.log(c.expected);
  console.log('');
}

const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/axios-generator/cases.json', import.meta.url));
mkdirSync(dirname(fixturePath), { recursive: true });
writeFileSync(fixturePath, JSON.stringify({ cases: out }, null, 2) + '\n');
console.log(`wrote ${out.length} cases to ${fixturePath}`);
