// Verbatim replication of the character-counter branch in
// src/tools/suite/text-suite.ts (lines 302-308):
//
//   if (slug === 'character-counter') {
//     const noSpaces = input.replace(/\s/g, '').length;
//     return {
//       meta: `${input.length} characters (${noSpaces} without spaces)`,
//       rows: [['Metric', 'Count'], ['Characters (total)', String(input.length)], ['Characters (no whitespace)', String(noSpaces)], ['Bytes (UTF-8)', String(new TextEncoder().encode(input).byteLength)]],
//     };
//   }
//
// Supplementary code-point / grapheme counts below are diagnostics ONLY,
// to explain what .length does NOT do. They are not used by the tool.

function count(input) {
  const noSpaces = input.replace(/\s/g, '').length;
  return {
    meta: `${input.length} characters (${noSpaces} without spaces)`,
    rows: [
      ['Metric', 'Count'],
      ['Characters (total)', String(input.length)],
      ['Characters (no whitespace)', String(noSpaces)],
      ['Bytes (UTF-8)', String(new TextEncoder().encode(input).byteLength)],
    ],
  };
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
function diagnostics(input) {
  return {
    utf16CodeUnits_length: input.length,
    codePoints_spread: [...input].length,
    graphemeClusters: [...segmenter.segment(input)].length,
    utf8Bytes: new TextEncoder().encode(input).byteLength,
  };
}

const cases = [
  { name: 'plain', input: 'Hello world!' },
  { name: 'whitespace-mix-tab-newline-spaces', input: 'a\tb\nc  d' },
  { name: 'precomposed-accent-plus-astral-emoji', input: 'café 😀!' }, // é = U+00E9, 😀 = U+1F600
  { name: 'decomposed-e-acute-plus-emoji', input: 'cafe\u0301 😀!' }, // e + combining acute U+0301
  { name: 'emoji-alone', input: '😀' },
  { name: 'skin-tone-emoji', input: '👍🏽' }, // U+1F44D U+1F3FD
  { name: 'family-zwj', input: '👨‍👩‍👧‍👦' }, // ZWJ sequence, 7 code points
  { name: 'flag', input: '🇺🇸' }, // 2 regional indicators
  { name: 'punctuation-runs', input: 'Wait... really?!' },
  { name: 'empty', input: '' },
  { name: 'whitespace-only', input: '  \n\t ' },
  { name: 'crlf-direct', input: 'a\r\nb' },
  { name: 'lf-only', input: 'a\nb' },
  { name: 'nbsp-between-letters', input: 'a\u00A0b' }, // NO-BREAK SPACE matches \s in JS
  { name: 'workbench-fixture', input: 'Scribbleminds 2026 runs 370+ offline tools locally!' },
];

const out = cases.map(({ name, input }) => ({
  name,
  input: JSON.stringify(input),
  ...count(input),
  diagnostics: diagnostics(input),
}));

console.log(JSON.stringify(out, null, 2));
