import { readFileSync } from 'node:fs';

const cases = JSON.parse(readFileSync(new URL('../../tests/fixtures/examples/find-replace/cases.json', import.meta.url), 'utf8'));

function findReplace(input, find, replace, regex, ignoreCase) {
  if (!find) return input;
  if (regex) {
    return input.replace(new RegExp(find, ignoreCase ? 'gi' : 'g'), replace);
  }
  if (ignoreCase) {
    const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return input.replace(new RegExp(escaped, 'gi'), replace);
  }
  return input.split(find).join(replace);
}

let bad = 0;
for (const c of cases) {
  const got = findReplace(c.input, c.find, c.replace, c.regex, c.ignoreCase);
  if (got !== c.text) {
    bad += 1;
    console.log('MISMATCH', c.name, JSON.stringify(got), 'expected', JSON.stringify(c.text));
  }
}
console.log(`${cases.length} cases, ${bad} mismatches`);
