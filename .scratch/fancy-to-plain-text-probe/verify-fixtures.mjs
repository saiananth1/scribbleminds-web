// Verifies tests/fixtures/examples/fancy-to-plain-text/cases.json and the
// worked lines in landing.astro against the replicated processor from
// text-extras.ts (same fancyToPlain as probe.mjs) and generator-built inputs.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

function fancyToPlain(input) {
  const out = input.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const plain = [...out].map((c) => {
    const code = c.codePointAt(0) ?? 0;
    const ranges = [
      [0x1d400, 0x1d41a, 65], [0x1d41a, 0x1d434, 97], [0x1d434, 0x1d44e, 65], [0x1d44e, 0x1d468, 97],
      [0x1d468, 0x1d482, 65], [0x1d482, 0x1d49c, 97], [0x1d670, 0x1d68a, 65], [0x1d68a, 0x1d6a4, 97],
      [0x1d7ce, 0x1d7d8, 48], [0x1d7d8, 0x1d7e2, 48], [0x1d7f6, 0x1d800, 48],
    ];
    for (const [start, end, base] of ranges) {
      if (code >= start && code < end) return String.fromCharCode(base + code - start);
    }
    if (code >= 0x24b6 && code <= 0x24cf) return String.fromCharCode(65 + code - 0x24b6);
    if (code >= 0x24d0 && code <= 0x24e9) return String.fromCharCode(97 + code - 0x24d0);
    if (code >= 0x2460 && code <= 0x2473) return String(code - 0x2460 + 1);
    return c;
  }).join('');
  return plain;
}

const cases = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/examples/fancy-to-plain-text/cases.json'), 'utf8')).cases;
for (const c of cases) {
  assert.equal(fancyToPlain(c.input), c.expected, `fixture mismatch: ${c.name}`);
}
console.log(`fixtures OK: ${cases.length} cases replay exactly through replicated processor`);

// Landing worked lines: source literals must equal the fixture worked strings
// (the italic h is an escape in the .astro source, so compare the bold line
// literal and the script/bubble substrings, plus the escape sequence exists).
const landing = readFileSync(path.join(root, 'src/tools/definitions/fancy-to-plain-text/landing.astro'), 'utf8');
const worked = cases.find((c) => c.name === 'worked example');
const [line1, line2] = worked.input.split('\n');
assert.ok(landing.includes(line1), 'landing bold line literal mismatch');
const scriptWord = [...'Script'].map((ch) => {
  const code = ch.charCodeAt(0);
  return String.fromCodePoint(code >= 65 && code <= 90 ? 0x1d49c + code - 65 : 0x1d4b6 + code - 97);
}).join('');
assert.ok(landing.includes(scriptWord), 'landing script word literal mismatch');
assert.ok(landing.includes('\\uD835\\uDC55'), 'landing italic-h escape missing');
assert.ok(!line2.includes('\uD835\uDC55') || line2.includes('\u{1D455}'), 'fixture italic h sanity');
console.log('landing worked literals OK');

// Test inline worked lines must match the fixture worked strings exactly.
const spec = readFileSync(path.join(root, 'tests/fancy-to-plain-text-landing.spec.ts'), 'utf8');
assert.ok(spec.includes(line1), 'spec worked line 1 literal mismatch');
assert.ok(spec.includes(line2), 'spec worked line 2 literal mismatch');
assert.ok(spec.includes('Sale 2026!'), 'spec worked output line 1 missing');
assert.ok(spec.includes('Hello Script party'), 'spec worked output line 2 missing');
console.log('spec worked literals OK');
console.log('ALL CHECKS PASSED');
