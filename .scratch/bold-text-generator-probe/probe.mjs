// Plain-JS replication of the bold branch in src/tools/suite/text-extras.ts
// (fancyStyles.bold, lines 205-211; dispatched at line 239 for
// slug === 'bold-text-generator'):
//   bold: (s) => [...s].map((c) => {
//     const code = c.charCodeAt(0);
//     if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
//     if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
//     if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
//     return c;
//   }).join(''),
// No meta, no error branch: the result is exactly { text: <mapped string> }.
function bold(s) {
  return [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
    return c;
  }).join('');
}

function cps(s) {
  return [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function show(label, input) {
  const out = bold(input);
  console.log(`\n=== ${label} ===`);
  console.log('input  JSON:', JSON.stringify(input));
  console.log('output JSON:', JSON.stringify(out));
  console.log('output code points:', cps(out));
}

// Boundary characters for the three converted ranges.
show('A range boundaries + digits boundaries', 'AaZz09');
// Mixed-case worked example used in the landing guide.
show('worked example: mixed case, digits, punctuation', 'Bold Sale 2026!');
show('second worked line: punctuation, @ and # pass through', 'Launch: café @sale #sale');
// Passthrough: non-ASCII letters, Greek, emoji (astral), already-bold char,
// combining acute after a converted letter. charCodeAt(0) on an astral
// code point is its high surrogate, which is outside all three ranges, so
// the whole code point returned by [...s] passes through unchanged.
show('unicode passthrough', 'Café Ωμέγα 😀 𝐀 e\u0301');
// Whitespace and line breaks are not converted.
show('spaces, tab, newline preserved', 'Line one\n\tindented 2');
// Empty and whitespace-only input: no error branch in this code path.
show('empty string', '');
show('whitespace only', '   \n\t');
// Full ranges, first/last only printed via the boundary case above.
show('full digit range', '0123456789');
