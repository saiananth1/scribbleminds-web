// Probe replicating the base64-codec branch of src/tools/suite/dev-suite.ts
// verbatim (encodeBase64/decodeBase64 helpers, lines 4-19, plus the branch
// wrapper, lines 98-113), so every claim in the landing guide is checked
// against the values the UI actually renders:
//   encode: TextEncoder().encode(text) -> binary string -> btoa(bin);
//           urlSafe replaces + -> -, / -> _ and strips trailing '='
//   decode: trim, replace - -> + and _ -> /, pad with '=' to a multiple of
//           4, atob, bytes -> TextDecoder().decode(bytes)
//   wrapper: empty input throws 'Enter text or Base64 input.' (both
//           directions); decode failures throw 'Input is not valid Base64.'
//           The Variant select is read only on the encode path, so decode
//           normalises both alphabets whatever Variant is chosen.
// Writes tests/fixtures/examples/base64-codec/cases.json with the exact
// outputs this replica produces; tests/base64-codec-landing.spec.ts
// replays those cases through the real controls.
// Equivalence note: Node's global btoa/atob and TextEncoder/TextDecoder
// implement the same WHATWG algorithms the browser uses, so replica
// outputs match the in-browser processor. Internal-whitespace handling is
// explored below but deliberately NOT asserted or used in the fixture:
// the code itself only trims the ends, and any internal-whitespace
// tolerance would come from atob, not from this branch.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const EMPTY_ERROR = 'Enter text or Base64 input.';
const INVALID_ERROR = 'Input is not valid Base64.';

// --- verbatim replica of dev-suite.ts helpers + branch ---
function encodeBase64(text, urlSafe) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

function decodeBase64(b64) {
  const norm = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function run(input, action, urlSafe) {
  const url = urlSafe === 'url';
  if (!input) throw new Error(EMPTY_ERROR);
  if (action === 'decode') {
    try {
      return { meta: 'Decoded UTF-8 text from Base64.', text: decodeBase64(input) };
    } catch {
      throw new Error(INVALID_ERROR);
    }
  }
  return {
    meta: url ? 'Encoded as URL-safe Base64URL.' : 'Encoded as standard Base64.',
    text: encodeBase64(input, url),
  };
}

// --- cases replayed live by the Playwright spec ---
const encodeStandard = [
  ['Hello, World!', 'Hello, World!'],
  ['A (1 byte)', 'A'],
  ['AB (2 bytes)', 'AB'],
  ['ABC (3 bytes)', 'ABC'],
  ['ABCD (4 bytes)', 'ABCD'],
  ['ABCDE (5 bytes)', 'ABCDE'],
  ['ABCDEF (6 bytes)', 'ABCDEF'],
  ['Hi (2 bytes)', 'Hi'],
  ['greater-than x3 (bytes give +)', '>>>'],
  ['question marks x3 (bytes give /)', '???'],
  ['single space', ' '],
  ['line break inside', 'a\nb'],
  ['cafe with e-acute U+00E9', 'café'],
  ['euro sign U+20AC', '€'],
  ['grinning face U+1F600', '\u{1F600}'],
];

const encodeUrl = [
  ['Hello, World! url-safe', 'Hello, World!'],
  ['A (1 byte) url-safe strips ==', 'A'],
  ['AB (2 bytes) url-safe strips =', 'AB'],
  ['ABC (3 bytes) url-safe no padding to strip', 'ABC'],
  ['greater-than x3 url-safe', '>>>'],
  ['question marks x3 url-safe', '???'],
  ['grinning face url-safe (+ and ==)', '\u{1F600}'],
  ['cafe with e-acute url-safe', 'café'],
];

const decodeCases = [
  // [name, input, variant]
  ['Hello, World! padded', 'SGVsbG8sIFdvcmxkIQ==', 'standard'],
  ['Hello, World! padding omitted', 'SGVsbG8sIFdvcmxkIQ', 'standard'],
  ['A padded QQ==', 'QQ==', 'standard'],
  ['A padding omitted QQ', 'QQ', 'standard'],
  ['A partial padding QQ=', 'QQ=', 'standard'],
  ['AB padded QUI=', 'QUI=', 'standard'],
  ['AB padding omitted QUI', 'QUI', 'standard'],
  ['ABC no padding QUJD', 'QUJD', 'standard'],
  ['url-safe minus Pj4- under standard variant', 'Pj4-', 'standard'],
  ['url-safe underscore Pz8_ under standard variant', 'Pz8_', 'standard'],
  ['standard plus Pj4+ under url variant', 'Pj4+', 'url'],
  ['standard slash Pz8/ under url variant', 'Pz8/', 'url'],
  ['url-safe emoji unpadded 8J-YgA', '8J-YgA', 'standard'],
  ['cafe with e-acute padded', 'Y2Fmw6k=', 'standard'],
  ['ends trimmed', '  SGVsbG8sIFdvcmxkIQ==\n', 'standard'],
  ['invalid UTF-8 byte /w== becomes replacement char', '/w==', 'standard'],
  ['spaces only decodes to empty', '   ', 'standard'],
];

const refusalCases = [
  // [name, input, action, variant, error]
  ['empty encode', '', 'encode', 'standard', EMPTY_ERROR],
  ['empty decode', '', 'decode', 'standard', EMPTY_ERROR],
  ['empty encode url-safe', '', 'encode', 'url', EMPTY_ERROR],
  ['invalid chars !!!', '!!!', 'decode', 'standard', INVALID_ERROR],
  ['asterisk SGVsbG8*', 'SGVsbG8*', 'decode', 'standard', INVALID_ERROR],
  ['dot SGVs.bG8=', 'SGVs.bG8=', 'decode', 'standard', INVALID_ERROR],
  ['single char A (length mod 4 = 1)', 'A', 'decode', 'standard', INVALID_ERROR],
  ['padding only ====', '====', 'decode', 'standard', INVALID_ERROR],
  ['padding in middle QQ==QQ==', 'QQ==QQ==', 'decode', 'standard', INVALID_ERROR],
  ['plain text Hello, World! as Base64', 'Hello, World!', 'decode', 'standard', INVALID_ERROR],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE STANDARD:');
for (const [name, input] of encodeStandard) show(`  ${name} ${JSON.stringify(input)} ->`, run(input, 'encode', 'standard').text);

console.log('\nENCODE URL-SAFE:');
for (const [name, input] of encodeUrl) show(`  ${name} ${JSON.stringify(input)} ->`, run(input, 'encode', 'url').text);

console.log('\nDECODE:');
for (const [name, input, variant] of decodeCases) show(`  ${name} ${JSON.stringify(input)} [${variant}] ->`, run(input, 'decode', variant).text);

console.log('\nREFUSALS:');
for (const [name, input, action, variant] of refusalCases) {
  let out;
  try { out = `NO ERROR: ${JSON.stringify(run(input, action, variant).text)}`; } catch (e) { out = `ERROR: ${JSON.stringify(e.message)}`; }
  show(`  ${name} ${JSON.stringify(input)} [${action}/${variant}] ->`, out);
}

console.log('\nEXPLORATION (not asserted, not in fixture):');
const explore = (label, fn) => { try { show(`  ${label} ->`, fn()); } catch (e) { show(`  ${label} ->`, `ERROR: ${e.message}`); } };
explore('internal space "SGVs bG8=" via decodeBase64 (atob tolerance, code only trims)', () => decodeBase64('SGVs bG8='));
explore('internal newline "SGVs\\nbG8=" via decodeBase64', () => decodeBase64('SGVs\nbG8='));
explore('excess padding "QQ===" via decodeBase64', () => decodeBase64('QQ==='));
explore('encode metadata standard', () => run('A', 'encode', 'standard').meta);
explore('encode metadata url-safe', () => run('A', 'encode', 'url').meta);
explore('decode metadata', () => run('QQ==', 'decode', 'standard').meta);
explore('UTF-8 bytes of cafe/euro/emoji', () => [new TextEncoder().encode('café').length, new TextEncoder().encode('€').length, new TextEncoder().encode('\u{1F600}').length]);
explore('decode "w6k=" (é bytes c3 a9 fragment?)', () => decodeBase64('w6k='));

console.log('\nROUND TRIPS:');
show('  Hello, World! standard encode->decode', run(run('Hello, World!', 'encode', 'standard').text, 'decode', 'standard').text);
show('  emoji url encode->decode', run(run('\u{1F600}', 'encode', 'url').text, 'decode', 'standard').text);
show('  cafe standard encode->decode', run(run('café', 'encode', 'standard').text, 'decode', 'standard').text);

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(run('Hello, World!', 'encode', 'standard').text === 'SGVsbG8sIFdvcmxkIQ==', 'Hello, World! -> SGVsbG8sIFdvcmxkIQ==');
assert(run('A', 'encode', 'standard').text === 'QQ==', '1 byte -> == padding');
assert(run('AB', 'encode', 'standard').text === 'QUI=', '2 bytes -> = padding');
assert(run('ABC', 'encode', 'standard').text === 'QUJD', '3 bytes -> no padding');
assert(run('ABCD', 'encode', 'standard').text === 'QUJDRA==', '4 bytes -> == padding on final byte');
assert(run('ABCDE', 'encode', 'standard').text === 'QUJDREU=', '5 bytes -> = padding');
assert(run('ABCDEF', 'encode', 'standard').text === 'QUJDREVG', '6 bytes -> no padding');
assert(run('>>>', 'encode', 'standard').text === 'Pj4+', '>>> standard contains +');
assert(run('???', 'encode', 'standard').text === 'Pz8/', '??? standard contains /');
assert(run('>>>', 'encode', 'url').text === 'Pj4-', '>>> url-safe swaps + for -');
assert(run('???', 'encode', 'url').text === 'Pz8_', '??? url-safe swaps / for _');
assert(run('A', 'encode', 'url').text === 'QQ', 'url-safe strips trailing ==');
assert(run('AB', 'encode', 'url').text === 'QUI', 'url-safe strips trailing =');
assert(run('ABC', 'encode', 'url').text === 'QUJD', 'url-safe 3 bytes unchanged');
assert(run('Hello, World!', 'encode', 'url').text === 'SGVsbG8sIFdvcmxkIQ', 'url-safe Hello, World! drops ==');
assert(run(' ', 'encode', 'standard').text === 'IA==', 'single space encodes (not empty)');
assert(run('SGVsbG8sIFdvcmxkIQ==', 'decode', 'standard').text === 'Hello, World!', 'decode padded');
assert(run('SGVsbG8sIFdvcmxkIQ', 'decode', 'standard').text === 'Hello, World!', 'decode missing padding re-padded');
assert(run('QQ', 'decode', 'standard').text === 'A' && run('QQ=', 'decode', 'standard').text === 'A', 'decode QQ / QQ= both -> A');
assert(run('QUI', 'decode', 'standard').text === 'AB', 'decode QUI (no =) -> AB');
assert(run('Pj4-', 'decode', 'standard').text === '>>>' && run('Pz8_', 'decode', 'standard').text === '???', 'decode accepts -_ under standard variant');
assert(run('Pj4+', 'decode', 'url').text === '>>>' && run('Pz8/', 'decode', 'url').text === '???', 'decode accepts +/ under url variant (variant ignored on decode)');
assert(run('  SGVsbG8sIFdvcmxkIQ==\n', 'decode', 'standard').text === 'Hello, World!', 'decode trims ends');
assert(run('   ', 'decode', 'standard').text === '', 'spaces-only decode -> empty text, no error');
assert(run('/w==', 'decode', 'standard').text === '\uFFFD', 'invalid UTF-8 byte 0xFF -> U+FFFD replacement, no error');
for (const [name, input, action, variant, error] of refusalCases) {
  let msg = null;
  try { run(input, action, variant); } catch (e) { msg = e.message; }
  assert(msg === error, `refusal ${name} throws verbatim ${JSON.stringify(error)} (got ${JSON.stringify(msg)})`);
}
assert(run(run('café', 'encode', 'standard').text, 'decode', 'standard').text === 'café', 'cafe round trip via UTF-8');
assert(run(run('\u{1F600}', 'encode', 'url').text, 'decode', 'standard').text === '\u{1F600}', 'emoji url-safe round trip');
console.log('\nAll assertions passed.');

// Fixture: the exact replica outputs the Playwright spec replays live.
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'base64-codec');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: [
    ...encodeStandard.map(([name, input]) => ({ name, input, variant: 'standard', expected: run(input, 'encode', 'standard').text })),
    ...encodeUrl.map(([name, input]) => ({ name, input, variant: 'url', expected: run(input, 'encode', 'url').text })),
  ],
  decode: decodeCases.map(([name, input, variant]) => ({ name, input, variant, expected: run(input, 'decode', variant).text })),
  refusals: refusalCases.map(([name, input, action, variant, error]) => ({ name, input, action, variant, error })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/base64-codec/cases.json');
