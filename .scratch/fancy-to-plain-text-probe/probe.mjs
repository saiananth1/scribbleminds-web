// Probe for fancy-to-plain-text: replicates the reverse logic in
// src/tools/suite/text-extras.ts lines 263-282 verbatim (NFKD + combining
// strip + explicit ranges + bubble), plus the sibling generators from the
// same file (fancyStyles + bubble + strikethrough + small caps) so round
// trips through OUR OWN generators can be checked. Fixed strings only.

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

// --- sibling generators, copied from text-extras.ts fancyStyles / bubble / strike / smallcaps ---
const fancyStyles = {
  bold: (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
    return c;
  }).join(''),
  italic: (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + code - 97);
    return c;
  }).join(''),
  cursive: (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
    return c;
  }).join(''),
  boldItalic: (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d468 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d482 + code - 97);
    return c;
  }).join(''),
  monospace: (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d670 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d68a + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7f6 + code - 48);
    return c;
  }).join(''),
};
const bubbleGen = (s) => [...s].map((c) => {
  const code = c.charCodeAt(0);
  if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
  if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
  if (code >= 48 && code <= 57) return String.fromCodePoint(0x2460 + code - 48);
  return c;
}).join('');
const strikeGen = (s) => s.split('').map((c) => (c === '\n' || c === ' ' ? c : `${c}̶`)).join('');
const SMALL = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' };
const smallCapsGen = (s) => [...s.toLowerCase()].map((c) => SMALL[c] ?? c).join('');

import assert from 'node:assert/strict';

const cps = (s) => [...s].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ');
function show(label, input) {
  const out = fancyToPlain(input);
  console.log(`\n[${label}]`);
  console.log(`  in : ${JSON.stringify(input)}  cps=${cps(input)}`);
  console.log(`  out: ${JSON.stringify(out)}  cps=${cps(out)}`);
  return out;
}

// Round trips through our own generators
for (const [name, gen] of Object.entries(fancyStyles)) {
  show(`gen-${name} 'Sale 2026'`, gen('Sale 2026'));
  show(`gen-${name} alphabet`, gen('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'));
}
show("gen-bubble 'Sale 2026'", bubbleGen('Sale 2026'));
show("gen-bubble digits 0123456789", bubbleGen('0123456789'));
show("gen-bubble alphabet", bubbleGen('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'));
show("gen-strike 'Sale!'", strikeGen('Sale!'));
show("gen-smallcaps 'sale'", smallCapsGen('Sale'));

// Properly encoded Letterlike holes
show('proper script holes', 'ℬℰℱℋℐℒℳℛℯℊℴ');
show('proper italic h U+210E', '\u210Eello');
show('gen italic h hole U+1D455', '\uD835\uDC55'); // 𝘩? actually 1D455
show('proper double-struck holes', 'ℂℍℕℙℚℝℤ');
show('proper fraktur holes', 'ℭℌℑℜℨ');

// Styles NOT in explicit ranges (NFKD only?)
const fromCp = (...cpsArr) => String.fromCodePoint(...cpsArr);
show('sans-serif AazZ09 (1D5A0..)', fromCp(0x1d5a0, 0x1d5ba, 0x1d5b9, 0x1d7e2, 0x1d7eb));
show('sans-bold digits 1D7EC..', fromCp(0x1d7ec, 0x1d7f5));
show('fraktur (1D504)', String.fromCodePoint(0x1d504, 0x1d51e, 0x1d531));
show('double-struck letters (1D538)', String.fromCodePoint(0x1d538, 0x1d552, 0x1d565));
show('bold script (1D4D0)', String.fromCodePoint(0x1d4d0, 0x1d4ea, 0x1d503));
show('script proper (1D49C, no holes A a Z z)', String.fromCodePoint(0x1d49c, 0x1d4b6, 0x1d4b5, 0x1d4cf));
show('circled proper', 'Ⓐⓩⓐ');
show('circled digits 1..20', '①②③⑩⑪⑳');
show('parenthesized', 'Ⓐ⒜');
show('negative circled/squared', '🅰🄰');
show('fullwidth', 'ＡＢｚ０');

// Mixed + unicode side effects
show('mixed bold+plain', `${fancyStyles.bold('Bold')} plain ${bubbleGen('bubble')} 2026!`);
show('accented café precomposed', 'café');
show('combining e+acute', 'café');
show('ligature', 'oﬃce ﬁle');
show('fraction+superscript', '½ x²');
show('greek+cyrillic+emoji', 'Ωμέγα Привет 😀');
show('micro sign', 'µm');
show('kelvin/angstrom signs', '\u212B \u212A');
show('already plain punctuation', 'Hello, World! #sale @sale');
show('empty', '');
show('whitespace only', '  \n\t');
show('newline/tab preserved fancy', `${fancyStyles.bold('Line one')}\n\t${fancyStyles.bold('two 2')}`);

show('combining enclosing circle U+20DD (outside strip range)', 'a\u20DD');
show('cjk+hebrew', '漢字 שלום');
show('negative circled digit', '❶🅰');
show('small caps full sample unchanged', smallCapsGen('Small Caps'));

// Which stage does the work? NFKD alone vs full function, for key chars
// --- exact fixture strings (built from replicated generators / code points) ---
const properScript = (word) => {
  const caps = 0x1d49c, small = 0x1d4b6;
  return [...word].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(caps + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(small + code - 97);
    return c;
  }).join('');
};
// 'Script' contains no hole letters (B,E,F,H,I,L,M,R,e,g,o), so properScript == generator here.
const workedIn = `${fancyStyles.bold('Sale 2026!')}\n${fancyStyles.italic('Hello')} ${properScript('Script')} ${bubbleGen('party')}`;
const fixtures = [
  ['worked example', workedIn],
  ['bold boundaries AaZz09', fancyStyles.bold('AaZz09')],
  ['italic h generator hole + Planck form', `${fancyStyles.italic('hello')} \u210Eello`],
  ['bold-italic boundaries', fancyStyles.boldItalic('AaZz')],
  ['monospace boundaries and digits', fancyStyles.monospace('AaZz09')],
  ['proper script caps/small boundaries', `${String.fromCodePoint(0x1d49c, 0x1d4b6, 0x1d4b5, 0x1d4cf)}`],
  ['letterlike script holes', 'ℬℰℱℋℐℒℳℛℯℊℴ'],
  ['cursive generator reserved slots', fancyStyles.cursive('BEFHILMRego')],
  ['cursive generator Sale (e hole)', fancyStyles.cursive('Sale')],
  ['bubble generator round trip Sale 2026', bubbleGen('Sale 2026')],
  ['circled digits one to twenty sample', '①②③⑩⑪⑳'],
  ['fraktur double-struck bold-script sans sample', `${String.fromCodePoint(0x1d504, 0x1d51e, 0x1d531)} ${String.fromCodePoint(0x1d538, 0x1d552, 0x1d565)} ${String.fromCodePoint(0x1d4d0, 0x1d4ea, 0x1d503)} ${String.fromCodePoint(0x1d5a0, 0x1d5ba, 0x1d5b9, 0x1d7e2, 0x1d7eb)}`],
  ['strikethrough generator sample', strikeGen('Sale!')],
  ['mixed fancy and plain', `${fancyStyles.bold('Bold')} plain ${bubbleGen('bubble')} 2026!`],
  ['accents ligatures fractions superscripts', 'café oﬃce ½ x²'],
  ['small caps and negative circled unchanged', `${smallCapsGen('Small Caps')} 🅰❶`],
  ['other scripts and emoji', 'Ωμέγα Привет 漢字 😀'],
  ['spaces tab newline preserved', fancyStyles.bold('Line one') + '\n\t' + fancyStyles.bold('two 2')],
  ['empty string', ''],
  ['whitespace only', '  \n\t'],
];
console.log('\n--- fixture cases (JSON) ---');
for (const [name, input] of fixtures) {
  const expected = fancyToPlain(input);
  console.log(JSON.stringify({ name, input, expected }));
}
// Self-checks on the load-bearing expectations used in landing/test copy.
assert.equal(fancyToPlain(workedIn), 'Sale 2026!\nHello Script party');
assert.equal(fancyToPlain(`${fancyStyles.italic('hello')} \u210Eello`), 'hello hello');
assert.equal(fancyToPlain(fancyStyles.cursive('Sale')), `Sal${String.fromCodePoint(0x1d4ba)}`);
assert.equal(fancyToPlain(bubbleGen('Sale 2026')), 'Sale 3137');
assert.equal(fancyToPlain('①②③⑩⑪⑳'), '123101120');
assert.equal(fancyToPlain('café oﬃce ½ x²'), 'cafe office 1\u20442 x2');
assert.equal(fancyToPlain('Ωμέγα Привет 漢字 😀'), 'Ωμεγα Привет 漢字 😀');
assert.equal(fancyToPlain(''), '');
console.log('\nAll fixture self-checks passed.');

console.log('\n--- stage check: NFKD+strip only vs full ---');
for (const [label, ch] of [
  ['bold A', '\u{1D400}'], ['italic h hole (gen)', '\u{1D455}'], ['script B hole (gen)', '\u{1D49D}'],
  ['script e hole (gen)', '\u{1D4BA}'], ['bubble A', 'Ⓐ'], ['circled 1', '①'], ['circled 20', '⑳'],
  ['sans digit 9', '\u{1D7EB}'], ['small cap a', 'ᴀ'],
]) {
  const stage1 = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  console.log(`${label}: in=${cps(ch)} afterNFKD=${JSON.stringify(stage1)} (${cps(stage1)}) full=${JSON.stringify(fancyToPlain(ch))} (${cps(fancyToPlain(ch))})`);
}
