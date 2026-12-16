// Probe replicating the dot-case branch of src/tools/suite/dev-extras.ts
// (processDevExtras, slug === 'dot-case', lines 327-334) exactly:
//
//   function toWords(input: string): string[] {           // lines 9-11
//     return input.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2')
//       .split(/[\s_\-./]+/).filter(Boolean);
//   }
//   const words = toWords(input).map((w) => w.toLowerCase());   // line 332
//   return { text: words.join('.') };                            // line 333
//
// The dev-suite dispatcher (src/tools/suite/dev-suite.ts line 94-95) calls
// processDevExtras first and returns its result when non-null, so this
// branch — not text-suite.ts — is what serves slug 'dot-case'
// (registry: src/tools/suite/registry.ts line 3959, single textarea field
// 'input', action 'Dot Case').
//
// Equivalence check: text-suite.ts lines 4-10 define a separate toWords for
// case-converter. It is a duplicated copy (same trim, same
// /([a-z0-9])([A-Z])/g break, same /[\s_\-./]+/ split, same filter(Boolean)),
// not a shared import. Both copies are asserted equal on every case below.

function toWordsDevExtras(input) {
  return input.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_\-./]+/).filter(Boolean);
}

function toWordsTextSuite(input) {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_\-./]+/)
    .filter(Boolean);
}

function dotCase(input) {
  const words = toWordsDevExtras(input).map((w) => w.toLowerCase());
  return words.join('.');
}

const cases = [
  // camelCase / PascalCase inputs: break only between [a-z0-9] and [A-Z]
  ['helloWorld', 'hello.world'],
  ['getUserName', 'get.user.name'],
  ['UserProfileSettings', 'user.profile.settings'],
  ['Word', 'word'],
  // snake_case / kebab-case / spaces / dots / slashes all split
  ['hello_world-foo bar', 'hello.world.foo.bar'],
  ['user.profile/settings page', 'user.profile.settings.page'],
  ['file.name/path/to thing', 'file.name.path.to.thing'],
  ['user...profile', 'user.profile'],
  ['__hello--world..', 'hello.world'],
  // already dotted input is re-split on dots and rejoined the same way
  ['user.profile.name', 'user.profile.name'],
  ['release 2.4.1', 'release.2.4.1'],
  // acronyms: no break between two uppercase letters, so a capital run
  // joined to a capitalised word stays ONE word and is lowercased whole
  ['XMLParser', 'xmlparser'],
  ['HTTPRequest status', 'httprequest.status'],
  ['parseHTTPServer', 'parse.httpserver'],
  ['helloWORLD', 'hello.world'],
  ['HELLOWorld', 'helloworld'],
  ['the NASA API launched', 'the.nasa.api.launched'],
  // digits: break only when a digit is followed by an uppercase letter
  ['version2Update', 'version2.update'],
  ['myVar2Name', 'my.var2.name'],
  ['API2024Response', 'api2024.response'],
  ['word2vec', 'word2vec'],
  ['error code 500', 'error.code.500'],
  // punctuation outside the split set stays inside its word
  ['hello, WORLD!', 'hello,.world!'],
  ["don't stop", "don't.stop"],
  ["hello_world_test-case's", "hello.world.test.case's"],
  // multiline: newlines are whitespace separators; output is one line
  ['helloWorld\nfooBar', 'hello.world.foo.bar'],
  ['line one\nline two', 'line.one.line.two'],
  // unicode: default toLowerCase() with no locale argument; the boundary
  // regex only recognises ASCII [a-z0-9] -> [A-Z]
  ['straße ist gut', 'straße.ist.gut'],
  ['ÉclairTest', 'éclair.test'],
  ['ßTest', 'ßtest'],
  ['Iı', 'iı'],
  // empty / whitespace-only / separators-only: no words survive, no error
  ['', ''],
  ['   ', ''],
  [' \n\t ', ''],
  ['__--..//  ', ''],
];

let failures = 0;
for (const [input, expected] of cases) {
  const actual = dotCase(input);
  const textSuiteActual = toWordsTextSuite(input).map((w) => w.toLowerCase()).join('.');
  const sameSplitting = textSuiteActual === actual;
  const ok = actual === expected;
  if (!ok || !sameSplitting) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} input=${JSON.stringify(input)} words=${JSON.stringify(toWordsDevExtras(input))} output=${JSON.stringify(actual)} expected=${JSON.stringify(expected)} textSuiteCopyMatches=${sameSplitting}`);
  if (!ok) console.log(`  ^^ MISMATCH`);
}

// Code-point checks for the Unicode cases.
const istanbul = dotCase('İSTANBUL'); // İ = U+0130
const istanbulCps = [...istanbul].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
console.log(`\nİSTANBUL -> ${JSON.stringify(istanbul)} codePoints=${istanbulCps.join(' ')} (expect 0069 0307 = 'i' + COMBINING DOT ABOVE, then 's','t','a','n','b','u','l')`);
if (istanbul !== 'i̇stanbul') { console.log('FAIL İSTANBUL exact string'); failures += 1; }
if (istanbulCps[0] !== '0069' || istanbulCps[1] !== '0307') { console.log('FAIL İSTANBUL code points'); failures += 1; }

const strasse = dotCase('straße');
const strasseCps = [...strasse].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
console.log(`straße -> ${JSON.stringify(strasse)} codePoints=${strasseCps.join(' ')} (expect ß stays single U+00DF under toLowerCase)`);
if (strasse !== 'straße' || !strasseCps.includes('00DF')) { console.log('FAIL straße'); failures += 1; }

const dotless = dotCase('Iı');
const dotlessCps = [...dotless].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
console.log(`Iı -> ${JSON.stringify(dotless)} codePoints=${dotlessCps.join(' ')} (expect 0069 0131: I->i default mapping, ı U+0131 unchanged)`);
if (dotless !== 'iı' || dotlessCps.join(' ') !== '0069 0131') { console.log('FAIL Iı'); failures += 1; }

console.log(failures === 0 ? `\nAll ${cases.length} cases + code-point checks pass; dev-extras and text-suite toWords copies agree on every case.` : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
