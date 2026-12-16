// Verbatim port of the markdown-link-extractor branch in
// src/tools/suite/text-suite.ts:421-428:
//   const links = [...input.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)];
//   return {
//     meta: `${links.length} Markdown link(s)`,
//     rows: [['Label', 'URL'], ...links.map((m) => [m[1], m[2]])],
//     text: links.map((m) => `${m[1]} -> ${m[2]}`).join('\n'),
//   };
// (with the suite-wide input coercion at text-suite.ts:90:
//   const input = String(values.input || '');)
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

function extractLinks(input) {
  const links = [...input.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)];
  return {
    meta: `${links.length} Markdown link(s)`,
    rows: [['Label', 'URL'], ...links.map((m) => [m[1], m[2]])],
    text: links.map((m) => `${m[1]} -> ${m[2]}`).join('\n'),
  };
}

const HEADER = [['Label', 'URL']];

const cases = [
  {
    name: 'simple-link',
    input: 'Read the [Markdown guide](https://example.com/guide) first.',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['Markdown guide', 'https://example.com/guide']],
    text: 'Markdown guide -> https://example.com/guide',
  },
  {
    name: 'multiple-links',
    input: '[One](https://one.example.com) then [Two](http://two.example.com/path?q=1) done.',
    meta: '2 Markdown link(s)',
    rows: [
      ...HEADER,
      ['One', 'https://one.example.com'],
      ['Two', 'http://two.example.com/path?q=1'],
    ],
    text: 'One -> https://one.example.com\nTwo -> http://two.example.com/path?q=1',
  },
  {
    name: 'worked-example',
    input: [
      '# Weekend reading',
      '',
      'Start with the [Trail guide](https://example.com/trails) and the',
      '[weather notes](https://example.com/weather). The same',
      '[Trail guide](https://example.com/trails) appears again below.',
      '',
      '![Trailhead photo](https://example.com/photo/trailhead.jpg)',
    ].join('\n'),
    meta: '4 Markdown link(s)',
    rows: [
      ...HEADER,
      ['Trail guide', 'https://example.com/trails'],
      ['weather notes', 'https://example.com/weather'],
      ['Trail guide', 'https://example.com/trails'],
      ['Trailhead photo', 'https://example.com/photo/trailhead.jpg'],
    ],
    text: [
      'Trail guide -> https://example.com/trails',
      'weather notes -> https://example.com/weather',
      'Trail guide -> https://example.com/trails',
      'Trailhead photo -> https://example.com/photo/trailhead.jpg',
    ].join('\n'),
  },
  {
    name: 'image-syntax',
    input: '![Logo](https://example.com/logo.png)',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['Logo', 'https://example.com/logo.png']],
    text: 'Logo -> https://example.com/logo.png',
  },
  {
    name: 'link-with-title-miss',
    input: '[Docs](https://example.com/docs "Documentation")',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'angle-bracket-url-miss',
    input: '[Files](<https://example.com/files>)',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'empty-label-miss',
    input: '[](https://example.com/empty)',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'nested-brackets-label-miss',
    input: '[a [b] c](https://example.com/nested)',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'nested-label-first-close',
    input: '[outer [inner](https://inner.example.com) text](https://outer.example.com)',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['outer [inner', 'https://inner.example.com']],
    text: 'outer [inner -> https://inner.example.com',
  },
  {
    name: 'url-with-parens-truncated',
    input: '[Wiki](https://en.wikipedia.org/wiki/Foo_(bar))',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['Wiki', 'https://en.wikipedia.org/wiki/Foo_(bar']],
    text: 'Wiki -> https://en.wikipedia.org/wiki/Foo_(bar',
  },
  {
    name: 'reference-style-miss',
    input: 'Read the [spec][gfm] first.\n\n[gfm]: https://example.com/spec',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'autolink-miss',
    input: 'See <https://example.com/auto> now.',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'bare-url-miss',
    input: 'Visit https://example.com/bare today.',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'relative-url-miss',
    input: '[Setup](./docs/setup.md) [Home](/index) [Jump](#setup)',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'code-fence-extracted',
    input: '```\n[Example](https://example.com/in-code)\n```',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['Example', 'https://example.com/in-code']],
    text: 'Example -> https://example.com/in-code',
  },
  {
    name: 'code-span-extracted',
    input: 'Use `[Example](https://example.com/in-span)` inline.',
    meta: '1 Markdown link(s)',
    rows: [...HEADER, ['Example', 'https://example.com/in-span']],
    text: 'Example -> https://example.com/in-span',
  },
  {
    name: 'duplicate-same-link',
    input: '[Docs](https://example.com/docs) [Docs](https://example.com/docs)',
    meta: '2 Markdown link(s)',
    rows: [
      ...HEADER,
      ['Docs', 'https://example.com/docs'],
      ['Docs', 'https://example.com/docs'],
    ],
    text: 'Docs -> https://example.com/docs\nDocs -> https://example.com/docs',
  },
  {
    name: 'no-links',
    input: 'Plain text with no links at all.',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
  {
    name: 'empty-input',
    input: '',
    meta: '0 Markdown link(s)',
    rows: HEADER,
    text: '',
  },
];

let failures = 0;
const fixture = [];
for (const expected of cases) {
  const actual = extractLinks(String(expected.input || ''));
  try {
    assert.deepEqual(actual, { meta: expected.meta, rows: expected.rows, text: expected.text });
    console.log(`ok ${expected.name}: meta=${JSON.stringify(actual.meta)} rows=${JSON.stringify(actual.rows)}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${expected.name}`);
    console.log(`  input:    ${JSON.stringify(expected.input)}`);
    console.log(`  expected: meta=${JSON.stringify(expected.meta)} rows=${JSON.stringify(expected.rows)} text=${JSON.stringify(expected.text)}`);
    console.log(`  actual:   meta=${JSON.stringify(actual.meta)} rows=${JSON.stringify(actual.rows)} text=${JSON.stringify(actual.text)}`);
  }
  fixture.push({ name: expected.name, input: expected.input, meta: actual.meta, text: actual.text, rows: actual.rows });
}

if (failures > 0) {
  console.error(`${failures} case(s) failed; fixture not written.`);
  process.exit(1);
}

const fixtureUrl = new URL('../../tests/fixtures/examples/markdown-link-extractor/cases.json', import.meta.url);
mkdirSync(new URL('../../tests/fixtures/examples/markdown-link-extractor/', import.meta.url), { recursive: true });
writeFileSync(fixtureUrl, `${JSON.stringify(fixture, null, 2)}\n`);
console.log(`wrote ${fixture.length} cases to tests/fixtures/examples/markdown-link-extractor/cases.json`);
