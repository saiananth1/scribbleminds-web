// Plain-JS replication of the case-converter branch in
// src/tools/suite/text-suite.ts (toWords lines 4-10, slug branch lines 116-148),
// copied verbatim so outputs below are executable evidence for the landing
// guide and tests/case-converter-landing.spec.ts. No imported site code.

function toWords(input) {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_\-./]+/)
    .filter(Boolean);
}

function convert(input, mode) {
  const words = toWords(input);
  const title = input.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const camel = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
  const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
  const snake = words.map((w) => w.toLowerCase()).join('_');
  const kebab = words.map((w) => w.toLowerCase()).join('-');
  const constant = words.map((w) => w.toUpperCase()).join('_');
  const map = {
    upper: input.toUpperCase(),
    lower: input.toLowerCase(),
    title,
    camel,
    pascal,
    snake,
    kebab,
    constant,
  };
  if (mode !== 'all' && mode in map) return map[mode];
  return [
    `UPPERCASE:     ${map.upper}`,
    `lowercase:     ${map.lower}`,
    `Title Case:    ${map.title}`,
    `camelCase:     ${map.camel}`,
    `PascalCase:    ${map.pascal}`,
    `snake_case:    ${map.snake}`,
    `kebab-case:    ${map.kebab}`,
    `CONSTANT_CASE: ${map.constant}`,
  ].join('\n');
}

const MODES = ['upper', 'lower', 'title', 'camel', 'pascal', 'snake', 'kebab', 'constant'];
const inputs = [
  "hello WORLD_test-case's",
  'the NASA API launched',
  'the of and a',
  'helloWorld XMLParser userProfileSettings',
  'HELLOWorld helloWORLD version2Update 3dModel',
  'file.name/path/to thing',
  'hello, WORLD!',
  '__hello--world..',
  'éclair über cool',
  'straße ist gut',
  'i I İ ı',
  '',
  '   ',
  '  hello   WORLD  ',
  'key: value',
  'HELLO WORLD',
  'helloWorld',
  'hello-world',
  'hello_world',
];

for (const input of inputs) {
  console.log('INPUT', JSON.stringify(input));
  console.log(' words', JSON.stringify(toWords(input)));
  for (const mode of MODES) console.log(` ${mode}`, JSON.stringify(convert(input, mode)));
  console.log(' all', JSON.stringify(convert(input, 'all')));
  console.log('');
}

// Unicode code-point checks for the locale-free toUpperCase/toLowerCase claims.
for (const s of ['ß', 'i', 'I', 'İ', 'ı', 'é']) {
  console.log(
    JSON.stringify(s),
    'upper', JSON.stringify(s.toUpperCase()), [...s.toUpperCase()].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' '),
    '| lower', JSON.stringify(s.toLowerCase()), [...s.toLowerCase()].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' '),
  );
}
console.log('ß length', 'ß'.length, '->', 'ß'.toUpperCase(), 'length', 'ß'.toUpperCase().length);
console.log('equivalence: replication copied line-for-line from text-suite.ts; browser uses same JS String semantics for these operations.');
