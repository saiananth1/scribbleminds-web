// Probe for dice-roller: replicates the calc-suite.ts branch (lines 399-405)
//   if (slug === 'dice-roller') {
//     const count = Math.max(1, Math.min(20, Math.round(num('count', 2))));
//     const sides = Math.max(2, Math.min(100, Math.round(num('sides', 6))));
//     const rolls = Array.from({ length: count }, () => crypto.getRandomValues(new Uint32Array(1))[0] % sides + 1);
//     const sum = rolls.reduce((a, b) => a + b, 0);
//     return { meta: `Rolled ${count}d${sides} · Sum = ${sum}`, text: `Rolls: ${rolls.join(', ')}\nTotal: ${sum}` };
//   }
// where num (calc-suite.ts lines 75-78) is:
//   const num = (k, fallback = 0) => { const v = Number(values[k]); return Number.isFinite(v) ? v : fallback; };
// Registry (src/tools/suite/registry.ts lines 1327-1338):
//   count number initial 2 min 1 max 20 step 1, label 'Number of dice'
//   sides number initial 6 min 2 max 100 step 1, label 'Sides per die'
//   action 'Roll Dice', title 'Dice Roller'
// There is NO notation text field, NO modifier field, and NO keep/drop/
// exploding/reroll parsing in this branch: `2d6` in the meta line is an
// output label built from the two clamped numbers, not parsed input.
// Output is nondeterministic by design: this probe asserts structure only
// (roll count, each roll in 1..sides, total = sum, meta/text formats,
// rounding and clamping), never exact rolled values.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/tools/suite/calc-suite.ts', 'utf8');
const branchStart = src.indexOf("if (slug === 'dice-roller')");
assert.ok(branchStart >= 0, 'dice-roller branch present');
const branch = src.slice(branchStart, branchStart + 500);
assert.ok(branch.includes("Math.max(1, Math.min(20, Math.round(num('count', 2))))"), 'count clamp present');
assert.ok(branch.includes("Math.max(2, Math.min(100, Math.round(num('sides', 6))))"), 'sides clamp present');
assert.ok(branch.includes('crypto.getRandomValues(new Uint32Array(1))[0] % sides'), 'modulo mapping present');
assert.ok(branch.includes('`Rolled ${count}d${sides} · Sum = ${sum}`'), 'meta format present');
assert.ok(branch.includes("`Rolls: ${rolls.join(', ')}\\nTotal: ${sum}`"), 'text format present');
assert.ok(!branch.includes('Math.random'), 'no Math.random in branch');
assert.ok(!branch.includes('throw'), 'branch throws nothing');
assert.ok(src.includes('Number.isFinite(v) ? v : fallback'), 'num helper present');
console.log('source: branch uses crypto.getRandomValues(new Uint32Array(1))[0] % sides + 1 per die, count 1-20 / sides 2-100 clamped, no throw, no Math.random');

const registry = readFileSync('src/tools/suite/registry.ts', 'utf8');
const regStart = registry.indexOf("slug: 'dice-roller'");
const reg = registry.slice(regStart, regStart + 700);
assert.ok(reg.includes("initial: 2, min: 1, max: 20"), 'registry count field');
assert.ok(reg.includes("initial: 6, min: 2, max: 100"), 'registry sides field');
assert.ok(reg.includes("label: 'Number of dice'") && reg.includes("label: 'Sides per die'"), 'registry labels');
assert.ok(reg.includes("action: 'Roll Dice'"), 'registry action');
console.log('registry: count initial 2 (1-20), sides initial 6 (2-100), action Roll Dice');

function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}

// Verbatim replication of the branch, including the per-die fresh draw.
function roll(values) {
  const count = Math.max(1, Math.min(20, Math.round(num(values, 'count', 2))));
  const sides = Math.max(2, Math.min(100, Math.round(num(values, 'sides', 6))));
  const rolls = Array.from({ length: count }, () => (crypto.getRandomValues(new Uint32Array(1))[0] % sides) + 1);
  const sum = rolls.reduce((a, b) => a + b, 0);
  return {
    count,
    sides,
    rolls,
    sum,
    meta: `Rolled ${count}d${sides} · Sum = ${sum}`,
    text: `Rolls: ${rolls.join(', ')}\nTotal: ${sum}`,
  };
}

function parseText(text) {
  const match = /^Rolls: (\d+(?:, \d+)*)\nTotal: (\d+)$/.exec(text);
  assert.ok(match, `text shape: ${JSON.stringify(text)}`);
  return { rolls: match[1].split(', ').map(Number), total: Number(match[2]) };
}

function checkRun(values, expectedCount, expectedSides, label) {
  const r = roll(values);
  assert.equal(r.count, expectedCount, `${label}: clamped count`);
  assert.equal(r.sides, expectedSides, `${label}: clamped sides`);
  assert.equal(r.rolls.length, expectedCount, `${label}: roll count`);
  for (const v of r.rolls) {
    assert.ok(Number.isInteger(v), `${label}: integer roll ${v}`);
    assert.ok(v >= 1 && v <= expectedSides, `${label}: roll ${v} within 1..${expectedSides}`);
  }
  assert.equal(r.sum, r.rolls.reduce((a, b) => a + b, 0), `${label}: sum`);
  assert.ok(r.sum >= expectedCount && r.sum <= expectedCount * expectedSides, `${label}: total range`);
  assert.deepEqual(parseText(r.text), { rolls: r.rolls, total: r.sum }, `${label}: text round-trip`);
  assert.equal(r.meta, `Rolled ${expectedCount}d${expectedSides} · Sum = ${r.sum}`, `${label}: meta`);
  return r;
}

// --- Rounding, clamping and fallbacks (the branch throws no errors) ---
// Empty/zero is NOT the fallback: Number('') === 0 is finite, so it rounds
// to 0 and then clamps UP to the minimum (count 1, sides 2). The 2 / 6
// fallbacks apply only when Number(...) is not finite (missing or NaN).
const clampCases = [
  [{ count: 2, sides: 6 }, 2, 6, 'registry defaults'],
  [{ count: '', sides: '' }, 1, 2, 'empty -> 0 finite -> clamped to 1d2 (not the 2d6 fallback)'],
  [{ count: 0, sides: 0 }, 1, 2, 'zero -> clamped to 1d2'],
  [{ count: 'abc', sides: 'xyz' }, 2, 6, 'non-numeric -> NaN -> fallback 2d6'],
  [{}, 2, 6, 'missing -> fallback 2d6'],
  [{ count: 1, sides: 2 }, 1, 2, 'minimums'],
  [{ count: 20, sides: 100 }, 20, 100, 'maximums'],
  [{ count: 99, sides: 999 }, 20, 100, 'above maximum clamps to 20d100'],
  [{ count: -5, sides: -9 }, 1, 2, 'negative clamps to minimums'],
  [{ count: 2.4, sides: 6.4 }, 2, 6, 'fractional rounds down'],
  [{ count: 2.5, sides: 6.5 }, 3, 7, 'fractional .5 rounds up (Math.round)'],
  [{ count: 20.6, sides: 100.6 }, 20, 100, 'fractional above max still clamps'],
];
for (const [vals, count, sides, note] of clampCases) {
  checkRun(vals, count, sides, note);
}
console.log('clamping/rounding verified:', clampCases.map((c) => c[3]).join('; '));

// --- No notation parsing: text like 2d6+3 is never read as dice notation ---
// Number('2d6+3') is NaN, so a notation-shaped string in a field value takes
// the num() fallback (2 or 6), it does not add a modifier, keep/drop dice,
// or explode. The UI offers no notation text field at all (registry above).
{
  const r = roll({ count: '2d6+3', sides: '6' });
  assert.equal(r.count, 2, 'count fallback, notation not parsed');
  assert.equal(r.sides, 6);
  const keep = roll({ count: '4d6kh3', sides: '4d6!' });
  assert.equal(keep.count, 2, 'keep/exploding text not parsed (count fallback)');
  assert.equal(keep.sides, 6, 'keep/exploding text not parsed (sides fallback)');
  console.log('notation-shaped values are not parsed: 2d6+3 / 4d6kh3 / 4d6! fall back via Number() -> 2d6, no modifier/keep/drop/exploding is produced');
}

// --- Structural invariants over many samples (never exact values) ---
for (let i = 0; i < 200; i++) {
  checkRun({ count: 2, sides: 6 }, 2, 6, 'default 2d6');
  checkRun({ count: 1, sides: 20 }, 1, 20, 'single d20');
  checkRun({ count: 3, sides: 6 }, 3, 6, '3d6');
  checkRun({ count: 4, sides: 10 }, 4, 10, '4d10');
  checkRun({ count: 1, sides: 2 }, 1, 2, 'min 1d2');
  checkRun({ count: 20, sides: 100 }, 20, 100, 'max 20d100');
  checkRun({ count: '', sides: '' }, 1, 2, 'empty 1d2');
}
console.log('many-sample invariants passed: 1400 runs across settings, count/range/total/meta/text all hold');

// Every face is reachable in principle (coverage smoke check, not uniformity):
for (const sides of [2, 6, 20, 100]) {
  const seen = new Set();
  for (let i = 0; i < 50 && seen.size < sides; i++) {
    for (const v of roll({ count: 20, sides }).rolls) seen.add(v);
  }
  assert.equal(seen.size, sides, `d${sides}: all faces seen in sampling`);
  console.log(`coverage d${sides}: saw all ${sides} faces`);
}

// --- Modulo arithmetic (2^32 raw values, NO rejection in code) ---
const RANGE = 2 ** 32;
for (const sides of [2, 4, 6, 8, 10, 16, 20, 32, 64, 100]) {
  const rem = RANGE % sides;
  const per = Math.floor(RANGE / sides);
  console.log(`bias d${sides}: 2^32 % ${sides} = ${rem}; faces 1..${rem} get ${rem ? per + 1 : per} raw values, the rest ${per}`);
}
assert.equal(RANGE % 6, 4, 'd6: faces 1-4 get one extra raw value');
assert.equal(RANGE % 20, 16, 'd20: faces 1-16 get one extra raw value');
assert.equal(RANGE % 100, 96, 'd100: faces 1-96 get one extra raw value');
assert.equal(RANGE % 2, 0);
assert.equal(RANGE % 4, 0);
console.log('CRITICAL: code has NO rejection sampling. Sides that are powers of two divide 2^32 exactly; other sides (6, 20, 100...) give the lowest faces one extra raw value in 2^32 (~1 in 43-72 million relative). Do not claim exact uniformity/fairness beyond the crypto draw.');

// --- Landing example-format blocks (invented, MUST be labelled format ---
// examples, not claimed outputs). Each is checked for shape only: roll
// count, each value in 1..sides, total = sum, meta/text formats verbatim.
const EXAMPLES = [
  { label: '2d6', rolls: [4, 2] },
  { label: '1d20', rolls: [17] },
  { label: '3d6', rolls: [5, 3, 6] },
];
for (const ex of EXAMPLES) {
  const [count, sides] = ex.label.split('d').map(Number);
  const sum = ex.rolls.reduce((a, b) => a + b, 0);
  const text = `Rolls: ${ex.rolls.join(', ')}\nTotal: ${sum}`;
  const meta = `Rolled ${count}d${sides} · Sum = ${sum}`;
  assert.equal(ex.rolls.length, count, `${ex.label} roll count`);
  for (const v of ex.rolls) assert.ok(v >= 1 && v <= sides, `${ex.label} value ${v} in range`);
  assert.deepEqual(parseText(text), { rolls: ex.rolls, total: sum }, `${ex.label} text`);
  console.log(`EXAMPLE ${ex.label}: meta=${JSON.stringify(meta)} text=${JSON.stringify(text)}`);
}
console.log('EXAMPLES_JSON=' + JSON.stringify(EXAMPLES.map((ex) => {
  const [count, sides] = ex.label.split('d').map(Number);
  const sum = ex.rolls.reduce((a, b) => a + b, 0);
  return { settings: ex.label, meta: `Rolled ${count}d${sides} · Sum = ${sum}`, text: `Rolls: ${ex.rolls.join(', ')}\nTotal: ${sum}` };
})));
console.log('ALL PROBE CHECKS PASSED');
