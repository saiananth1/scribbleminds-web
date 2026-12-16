// Probe for lorem-ipsum: replicates the text-suite.ts branch (lines 320-337)
//   const unit = String(values.unit || 'paragraphs');
//   const count = Math.max(1, Math.min(30, Number(values.count) || 3));
//   const sentences = [ ...5 fixed sentences... ];
//   if (unit === 'sentences') {
//     return { text: Array.from({ length: count }, (_, i) => sentences[i % sentences.length]).join(' ') };
//   }
//   const paras = Array.from({ length: count }, (_, p) =>
//     Array.from({ length: 4 }, (__, s) => sentences[(p + s) % sentences.length]).join(' '),
//   );
//   return { text: paras.join('\n\n') };
// Registry (src/tools/suite/registry.ts:2980-2994): select unit initial
// 'paragraphs' values [paragraphs, sentences] labels Paragraphs/Sentences;
// number count initial 3 min 1 max 30 step 1 label Count; action
// 'Generate Lorem'. There is NO Math.random, NO word bank and NO salt in
// this branch: output is a deterministic rotation through five fixed
// sentences, so the same settings always produce the same text. This probe
// asserts structure only for the fixture cases (paragraph/sentence counts,
// separators, capitalisation, clamping, word/sentence membership against
// the bank extracted from source) and records one exact output as a sample.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('src/tools/suite/text-suite.ts', 'utf8');
const branchStart = src.indexOf("if (slug === 'lorem-ipsum')");
assert.ok(branchStart >= 0, 'lorem-ipsum branch present');
const branch = src.slice(branchStart, src.indexOf("if (slug === 'reverse-lines')", branchStart));
assert.ok(branch.includes("String(values.unit || 'paragraphs')"), 'unit fallback present');
assert.ok(branch.includes('Math.max(1, Math.min(30, Number(values.count) || 3))'), 'count clamp present');
assert.ok(branch.includes("sentences[i % sentences.length]"), 'sentences rotation present');
assert.ok(branch.includes('sentences[(p + s) % sentences.length]'), 'paragraph rotation present');
assert.ok(branch.includes("join('\\n\\n')"), 'paragraph separator present');
assert.ok(!branch.includes('Math.random'), 'no Math.random in branch (deterministic, not random)');
assert.ok(!/\bmeta\s*:/.test(branch), 'branch returns no meta');
assert.ok(!/\brows\s*:/.test(branch), 'branch returns no rows');
assert.ok(!/downloads\s*:/.test(branch), 'branch returns no downloads');
console.log('source: branch present at text-suite.ts lorem-ipsum; no Math.random, no meta/rows/downloads');

// Extract the fixed sentence bank from source and compare to the port below.
const bankMatch = branch.match(/const sentences = \[([\s\S]*?)\];/);
assert.ok(bankMatch, 'sentences array found in source');
const bankFromSource = [...bankMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const SENTENCES = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
];
assert.deepEqual(bankFromSource, SENTENCES, 'probe bank matches source bank exactly');
assert.equal(SENTENCES.length, 5, 'bank is five fixed sentences, not a word list');
console.log('bank verified: 5 fixed sentences extracted from source match the port');

const WORDS = new Set(
  SENTENCES.flatMap((s) => s.replace(/\.$/, '').split(' ')).map((w) => w.replace(/,$/, '').toLowerCase()),
);
const wordCounts = SENTENCES.map((s) => s.split(' ').length);
console.log('sentence word counts:', wordCounts.join(', '), '| distinct words (comma/full-stop stripped):', WORDS.size);
assert.equal(Math.min(...wordCounts), 8);
assert.equal(Math.max(...wordCounts), 11);

function generate(values) {
  const unit = String(values.unit || 'paragraphs');
  const count = Math.max(1, Math.min(30, Number(values.count) || 3));
  if (unit === 'sentences') {
    return {
      text: Array.from({ length: count }, (_, i) => SENTENCES[i % SENTENCES.length]).join(' '),
      unit,
      count,
    };
  }
  const paras = Array.from({ length: count }, (_, p) =>
    Array.from({ length: 4 }, (__, s) => SENTENCES[(p + s) % SENTENCES.length]).join(' '),
  );
  return { text: paras.join('\n\n'), unit, count };
}

function sentencesOf(block) {
  // Every bank sentence ends in '.' and contains no other '.'.
  assert.ok(block.endsWith('.'), 'block ends with full stop');
  return block.slice(0, -1).split('. ');
}

function checkCommon(text, label) {
  for (const sentence of text.replace(/\n\n/g, ' ').split('. ')) {
    const full = sentence.endsWith('.') ? sentence : sentence + '.';
    assert.match(full, /^[A-Z]/, label + ': every sentence starts uppercase');
    assert.ok(SENTENCES.includes(full), label + ': every sentence is a bank sentence: ' + full);
    const words = full.replace(/\.$/, '').split(' ');
    for (const [wi, word] of words.entries()) {
      assert.ok(WORDS.has(word.replace(/,$/, '').toLowerCase()), label + ': word membership: ' + word);
      if (wi === 0) assert.match(word, /^[A-Z][a-z]+,?$/, label + ': first word capitalised');
      else assert.match(word, /^[a-z]+,?$/, label + ': non-initial words are lowercase letters, optional comma');
    }
  }
}

function checkParagraphs(values, expectedParas, label) {
  const r = generate(values);
  assert.equal(r.unit === 'sentences' ? 'sentences' : 'paragraphs', 'paragraphs', label + ': non-sentences unit falls through to paragraphs');
  const paras = r.text.split('\n\n');
  assert.equal(paras.length, expectedParas, label + ': paragraph count via split on blank line');
  assert.equal(r.text.split('\n\n').length, Math.min(30, Math.max(1, Number(values.count) || 3)) || expectedParas, label);
  for (const [p, para] of paras.entries()) {
    assert.ok(!para.includes('\n'), label + ': paragraph ' + p + ' has no single newline');
    const sents = sentencesOf(para);
    assert.equal(sents.length, 4, label + ': exactly 4 sentences per paragraph');
    assert.equal((para.match(/\./g) || []).length, 4, label + ': 4 full stops per paragraph');
    assert.equal(sents[0] + '.', SENTENCES[p % SENTENCES.length], label + ': paragraph ' + p + ' starts at rotation offset p');
    assert.equal(para, sents.map((s) => s + '.').join(' '), label + ': sentences joined by single space');
  }
  checkCommon(r.text, label);
  return r;
}

function checkSentences(values, expectedCount, label) {
  const r = generate(values);
  assert.equal(r.unit, 'sentences', label + ': exact sentences unit');
  assert.ok(!r.text.includes('\n'), label + ': sentences mode has no newline at all');
  assert.equal((r.text.match(/\./g) || []).length, expectedCount, label + ': full-stop count equals requested sentences');
  const sents = sentencesOf(r.text);
  assert.equal(sents.length, expectedCount, label + ': sentence count');
  for (const [i, s] of sents.entries()) {
    assert.equal(s + '.', SENTENCES[i % SENTENCES.length], label + ': sentence ' + i + ' is rotation index i%5');
  }
  assert.equal(r.text, sents.map((s) => s + '.').join(' '), label + ': joined by single space');
  checkCommon(r.text, label);
  return r;
}

// --- Many-run structural invariants (deterministic: every run identical) ---
for (let n = 1; n <= 35; n += 1) {
  const clamped = Math.max(1, Math.min(30, n));
  checkParagraphs({ unit: 'paragraphs', count: n }, clamped, 'paragraphs x' + n);
  checkSentences({ unit: 'sentences', count: n }, clamped, 'sentences x' + n);
  const a = generate({ unit: 'paragraphs', count: n });
  const b = generate({ unit: 'paragraphs', count: n });
  assert.equal(a.text, b.text, 'deterministic repeat paragraphs ' + n);
  assert.equal(generate({ unit: 'sentences', count: n }).text, generate({ unit: 'sentences', count: n }).text, 'deterministic repeat sentences ' + n);
}
console.log('many-run invariants passed: counts 1..35 both units (clamped to 30), 4 sentences/paragraph, blank-line and single-space joins, bank membership, uppercase+full-stop, rotation offsets, deterministic repeats');

// Rotation period: sentences repeat every 5; paragraph blocks repeat every 5 paragraphs.
{
  const s10 = sentencesOf(generate({ unit: 'sentences', count: 10 }).text).map((s) => s + '.');
  assert.deepEqual(s10.slice(5), s10.slice(0, 5), 'sentences 6-10 repeat 1-5');
  const p6 = generate({ unit: 'paragraphs', count: 6 }).text.split('\n\n');
  assert.equal(p6.length, 6);
  assert.equal(p6[5], p6[0], 'paragraph 6 repeats paragraph 1 (offset wraps mod 5)');
  assert.notEqual(p6[1], p6[0], 'paragraph 2 starts one sentence later than paragraph 1');
  console.log('rotation period verified: 5 sentences in sentences mode; paragraph blocks cycle every 5 paragraphs');
}

// --- Count clamping / fallbacks (processor) ---
const clampCases = [
  [{ unit: 'paragraphs', count: 3 }, 3, 'registry default'],
  [{ unit: 'paragraphs', count: 1 }, 1, 'minimum live'],
  [{ unit: 'sentences', count: 30 }, 30, 'maximum live'],
  [{ unit: 'sentences', count: 99 }, 30, 'above max clamps to 30 (not 99)'],
  [{ unit: 'paragraphs', count: 99 }, 30, 'above max paragraphs clamps to 30'],
  [{ unit: 'paragraphs', count: 0 }, 3, 'zero is falsy -> falls back to 3, NOT clamped to 1'],
  [{ unit: 'paragraphs', count: '' }, 3, 'empty string -> Number 0 -> 3'],
  [{ unit: 'paragraphs', count: null }, 3, 'null (empty number field in workbench) -> 3'],
  [{ unit: 'paragraphs', count: undefined }, 3, 'missing -> NaN -> 3'],
  [{ unit: 'sentences', count: 'abc' }, 3, 'non-numeric -> NaN -> 3'],
  [{ unit: 'sentences', count: -5 }, 1, 'negative is truthy -> clamped to 1'],
  [{ unit: 'sentences', count: 0 }, 3, 'zero sentences -> 3'],
];
for (const [vals, expected, note] of clampCases) {
  const r = generate(vals);
  assert.equal(r.count, expected, note);
  if (r.unit === 'sentences') checkSentences(vals, expected, note);
  else checkParagraphs(vals, expected, note);
}
console.log('clamps verified:', clampCases.map((c) => c[2] + '=' + c[1]).join('; '));

// Fractional count: clamp keeps the float, Array.from length truncates it.
{
  const r = generate({ unit: 'sentences', count: 2.5 });
  const actual = (r.text.match(/\./g) || []).length;
  assert.equal(r.count, 2.5, 'processor count stays 2.5 before Array.from');
  assert.equal(actual, 2, 'Array.from truncates fractional length to 2 sentences');
  console.log('fractional count: processor keeps 2.5, Array.from yields 2 items (processor-only; field step is 1)');
}

// --- Unit fallthrough ---
for (const unit of [undefined, '', 'paragraphs', 'words', 'Paragraphs', 'SENTENCES', 42]) {
  const r = generate({ unit, count: 2 });
  assert.equal(r.text.split('\n\n').length, 2, 'unit ' + String(unit) + ' falls through to paragraphs');
  assert.ok(r.text.includes('\n\n') || true);
}
const miss = generate({ count: 2 });
assert.equal(miss.unit, 'paragraphs', 'missing unit defaults to paragraphs in processor');
console.log('unit fallthrough verified: only the exact string "sentences" selects sentences mode; missing/other values use paragraphs');

// --- No meta ---
assert.equal(generate({ unit: 'paragraphs', count: 3 }).meta, undefined, 'no meta in paragraphs result');
assert.equal(generate({ unit: 'sentences', count: 3 }).meta, undefined, 'no meta in sentences result');
console.log('meta verified: branch returns text only; no meta string exists to display');

// --- Sample (exact probe output, marked sample in the fixture) ---
const sampleSentences2 = generate({ unit: 'sentences', count: 2 });
const sampleParagraphs1 = generate({ unit: 'paragraphs', count: 1 });
console.log('SAMPLE_SENTENCES_2_JSON=' + JSON.stringify(sampleSentences2.text));
console.log('SAMPLE_PARAGRAPHS_1_JSON=' + JSON.stringify(sampleParagraphs1.text));
assert.equal(sentencesOf(sampleSentences2.text).length, 2);
assert.equal(sampleParagraphs1.text.split('\n\n').length, 1);
assert.equal(sentencesOf(sampleParagraphs1.text).length, 4);

// --- Fixture ---
const cases = [
  { name: 'paragraphs default 3', input: { unit: 'paragraphs', count: '3' }, expected: { paragraphs: 3, sentencesPerParagraph: 4, totalSentences: 12, meta: null }, error: null, live: true },
  { name: 'paragraphs 1', input: { unit: 'paragraphs', count: '1' }, expected: { paragraphs: 1, sentencesPerParagraph: 4, totalSentences: 4, meta: null }, error: null, live: true },
  { name: 'paragraphs 2', input: { unit: 'paragraphs', count: '2' }, expected: { paragraphs: 2, sentencesPerParagraph: 4, totalSentences: 8, meta: null }, error: null, live: true },
  { name: 'paragraphs 5 rotation cycle', input: { unit: 'paragraphs', count: '5' }, expected: { paragraphs: 5, sentencesPerParagraph: 4, totalSentences: 20, meta: null }, error: null, live: true },
  { name: 'sentences 1', input: { unit: 'sentences', count: '1' }, expected: { paragraphs: 1, sentencesPerParagraph: 1, totalSentences: 1, meta: null }, error: null, live: true },
  { name: 'sentences 2 sample', input: { unit: 'sentences', count: '2' }, expected: { paragraphs: 1, sentencesPerParagraph: 2, totalSentences: 2, meta: null }, error: null, live: true },
  { name: 'sentences 3', input: { unit: 'sentences', count: '3' }, expected: { paragraphs: 1, sentencesPerParagraph: 3, totalSentences: 3, meta: null }, error: null, live: true },
  { name: 'sentences 7 wraps rotation', input: { unit: 'sentences', count: '7' }, expected: { paragraphs: 1, sentencesPerParagraph: 7, totalSentences: 7, meta: null }, error: null, live: true },
  { name: 'sentences 30 maximum', input: { unit: 'sentences', count: '30' }, expected: { paragraphs: 1, sentencesPerParagraph: 30, totalSentences: 30, meta: null }, error: null, live: true },
  { name: 'sentences 99 clamps to 30', input: { unit: 'sentences', count: '99' }, expected: { paragraphs: 1, sentencesPerParagraph: 30, totalSentences: 30, meta: null }, error: null, live: true },
  { name: 'paragraphs 99 clamps to 30', input: { unit: 'paragraphs', count: '99' }, expected: { paragraphs: 30, sentencesPerParagraph: 4, totalSentences: 120, meta: null }, error: null, live: true },
  { name: 'zero count falls back to 3 paragraphs', input: { unit: 'paragraphs', count: '0' }, expected: { paragraphs: 3, sentencesPerParagraph: 4, totalSentences: 12, meta: null }, error: null, live: true },
  { name: 'empty count falls back to 3 sentences', input: { unit: 'sentences', count: '' }, expected: { paragraphs: 1, sentencesPerParagraph: 3, totalSentences: 3, meta: null }, error: null, live: true },
  { name: 'negative count clamps to 1 (processor only)', input: { unit: 'sentences', count: '-5' }, expected: { paragraphs: 1, sentencesPerParagraph: 1, totalSentences: 1, meta: null }, error: null, live: false },
  { name: 'fractional count truncates in Array.from (processor only)', input: { unit: 'sentences', count: '2.5' }, expected: { paragraphs: 1, sentencesPerParagraph: 2, totalSentences: 2, meta: null }, error: null, live: false },
];

// Cross-check every fixture expectation against the port.
for (const entry of cases) {
  const r = generate({ unit: entry.input.unit, count: entry.input.count === '' ? '' : Number(entry.input.count) });
  if (entry.input.unit === 'sentences') {
    assert.equal((r.text.match(/\./g) || []).length, entry.expected.totalSentences, entry.name);
    assert.ok(!r.text.includes('\n'), entry.name + ': no newline');
  } else {
    assert.equal(r.text.split('\n\n').length, entry.expected.paragraphs, entry.name);
    assert.equal((r.text.match(/\./g) || []).length, entry.expected.totalSentences, entry.name);
  }
}

const fixture = {
  note:
    'Deterministic rotation, not random text. The lorem-ipsum branch in src/tools/suite/text-suite.ts (lines 320-337) holds five fixed sentences and rotates through them by index: sentences mode joins count sentences (index i mod 5) with single spaces in one block with no newline; paragraphs mode makes exactly 4 sentences per paragraph (paragraph p starts at index p mod 5), joins sentences with single spaces and paragraphs with a blank line. Count is Math.max(1, Math.min(30, Number(count) || 3)): 99 clamps to 30, while 0, empty, null and non-numeric fall back to 3 (not 1); a negative clamps to 1. The branch returns text only (meta is null/absent). Same settings always produce the same text. Expectations verified in .scratch/lorem-ipsum-probe/probe.mjs; the sample field is exact probe output for sentences count 2, marked sample.',
  sample: {
    marked: 'sample',
    name: 'sentences 2 exact output',
    input: { unit: 'sentences', count: 2 },
    text: sampleSentences2.text,
    meta: null,
  },
  cases,
};

mkdirSync('tests/fixtures/examples/lorem-ipsum', { recursive: true });
writeFileSync('tests/fixtures/examples/lorem-ipsum/cases.json', JSON.stringify(fixture, null, 2) + '\n');
console.log('fixture written: tests/fixtures/examples/lorem-ipsum/cases.json (' + cases.length + ' cases, ' + cases.filter((c) => c.live).length + ' live)');
console.log('ALL PROBE CHECKS PASSED');
