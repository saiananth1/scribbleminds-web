import { readFile } from 'node:fs/promises';

// Verbatim replication of the hashtag-organizer branch in
// src/tools/suite/social-suite.ts lines 53-69.
function organize(input) {
  const raw = input.match(/#?[\p{L}\p{N}_]+/gu) ?? [];
  const seen = new Set();
  const tags = [];
  for (const token of raw) {
    const clean = `#${token.replace(/^#+/, '')}`;
    const key = clean.toLowerCase();
    if (!seen.has(key) && clean.length > 1) {
      seen.add(key);
      tags.push(clean);
    }
  }
  return { meta: `${tags.length} unique hashtag(s)`, text: tags.join(' ') };
}

const cases = JSON.parse(
  await readFile('tests/fixtures/examples/hashtag-organizer/cases.json', 'utf8'),
);
let ok = 0;
for (const c of cases) {
  const got = organize(c.input);
  const pass = got.meta === c.meta && got.text === c.text;
  console.log(`${pass ? 'OK' : 'FAIL'} ${c.name}: meta=${JSON.stringify(got.meta)} text=${JSON.stringify(got.text)}`);
  if (!pass) {
    console.log(`  expected meta=${JSON.stringify(c.meta)} text=${JSON.stringify(c.text)}`);
    process.exitCode = 1;
  } else {
    ok += 1;
  }
}
console.log(`${ok}/${cases.length} cases OK`);
