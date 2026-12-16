// Verbatim replication of the duplicate-word-finder branch in
// src/tools/suite/text-suite.ts (lines 363-373):
//
//   if (slug === 'duplicate-word-finder') {
//     const counts = new Map<string, number>();
//     for (const w of input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
//       counts.set(w, (counts.get(w) ?? 0) + 1);
//     }
//     const dupes = [...counts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 50);
//     return {
//       meta: `${dupes.length} repeated word(s)`,
//       rows: [['Word', 'Occurrences'], ...dupes.map(([w, c]) => [w, String(c)])],
//     };
//   }
//
// Tokens are diagnostics ONLY (what the regex extracts); the tool itself
// returns only meta + rows. Equivalence: find() below is copied token-for-
// token from the branch, so every meta/rows value here is what the real
// processor returns for the same input string, in the same JS runtime family.

function findRepeats(input) {
  const counts = new Map();
  for (const w of input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const dupes = [...counts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 50);
  return {
    meta: `${dupes.length} repeated word(s)`,
    rows: [['Word', 'Occurrences'], ...dupes.map(([w, c]) => [w, String(c)])],
  };
}

function tokens(input) {
  return input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

// 55 distinct words, each twice, first-seen order w55..w01 (descending names),
// to prove the slice(0, 50) cap and that ties keep first-seen order.
const capWords = Array.from({ length: 55 }, (_, i) => `w${String(55 - i).padStart(2, '0')}`);
const capInput = [...capWords, ...capWords].join(' ');

const cases = [
  { name: 'workbench-fixture', input: 'Local tools run fast because local processing keeps local data private.' },
  { name: 'case-and-punctuation-attached', input: 'The cat sat. The dog sat, and the cat ran.' },
  { name: 'ties-first-seen-not-alphabetical', input: 'zebra apple mango zebra apple mango kiwi kiwi' },
  { name: 'higher-count-outranks-first-seen', input: 'beta beta alpha alpha alpha gamma' },
  { name: 'apostrophes-and-hyphens-split', input: "Don't use well-known tricks \u2014 don't!" },
  { name: 'curly-apostrophe-splits', input: 'don\u2019t don\u2019t done done' },
  { name: 'numbers-decimal-underscore', input: 'Room 101, room 101! 3.14 and 3 14 hello_world hello world' },
  { name: 'unicode-precomposed-letters', input: 'Caf\u00e9 CAF\u00c9 caf\u00e9 \u2014 r\u00e9sum\u00e9 R\u00c9SUM\u00c9' },
  { name: 'decomposed-vs-precomposed', input: 'cafe\u0301 cafe\u0301 caf\u00e9 caf\u00e9' }, // e + combining acute U+0301 vs precomposed U+00E9
  { name: 'adjacent-double', input: 'the the cat and the dog' },
  { name: 'no-repeats', input: 'alpha beta gamma delta' },
  { name: 'empty', input: '' },
  { name: 'punctuation-and-emoji-only', input: '!!! \u{1F600} ??? \u2014' },
  { name: 'fifty-row-cap-55-tied-words', input: capInput },
  { name: 'sharp-s-casing', input: 'Stra\u00dfe STRASSE Stra\u00dfe ẞtra\u00dfe' },
];

const out = cases.map(({ name, input }) => ({
  name,
  input: JSON.stringify(input),
  tokens: tokens(input),
  ...findRepeats(input),
}));

console.log(JSON.stringify(out, null, 2));
