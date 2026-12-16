// Extract the workedExamples block from landing.astro frontmatter, evaluate
// it as plain JS, and compare each rendered output to the probe fixture.
// This guards the hand-written literals (especially the '\'' body escape)
// without building the site.
import { readFileSync } from 'node:fs';

const landing = readFileSync(new URL('../../src/tools/definitions/curl-generator/landing.astro', import.meta.url), 'utf8');
const start = landing.indexOf('const workedExamples = [');
const end = landing.indexOf('\n];', start);
if (start < 0 || end < 0) throw new Error('workedExamples block not found');
const block = `${landing.slice(start, end + 3).replace('const workedExamples =', 'return')}`;
const workedExamples = new Function(block)();

const book = JSON.parse(readFileSync(new URL('../../tests/fixtures/examples/curl-generator/cases.json', import.meta.url), 'utf8'));
const byName = new Map(book.cases.map((c) => [c.name, c]));
const expectedByTitle = [
  ['GET without a body', 'GET without a body'],
  ['POST with a JSON body', 'POST with JSON body'],
  ['PATCH with a single quote in the body', 'PATCH with single quote in body'],
  ['GET with a body typed but omitted', 'GET with body typed but omitted'],
];

const failures = [];
if (workedExamples.length !== expectedByTitle.length) failures.push(`expected ${expectedByTitle.length} examples, got ${workedExamples.length}`);
workedExamples.forEach((example, i) => {
  const [title, caseName] = expectedByTitle[i];
  if (example.title !== title) failures.push(`example ${i}: title ${JSON.stringify(example.title)} !== ${JSON.stringify(title)}`);
  const expected = byName.get(caseName)?.expected;
  if (example.output !== expected) {
    failures.push(`${title}:\n  landing:  ${JSON.stringify(example.output)}\n  fixture:  ${JSON.stringify(expected)}`);
  } else {
    console.log(`${title} OK\n  ${JSON.stringify(example.output)}`);
  }
});

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}
console.log('\nAll landing worked-example outputs match the probe fixture exactly.');
