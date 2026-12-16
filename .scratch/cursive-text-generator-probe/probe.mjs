// Plain-JS replication of fancyStyles.cursive in
// src/tools/suite/text-extras.ts (lines 218-223), dispatched for
// slug === 'cursive-text-generator' (line 241):
//   cursive: (s) => [...s].map((c) => {
//     const code = c.charCodeAt(0);
//     if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
//     if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
//     return c;
//   }).join(''),
// No digit branch, no exception table, no meta/error branch: the result
// is exactly { text: <mapped string> }.
// Equivalence: this file copies that logic verbatim; only the input
// strings and printing below are added. Known quirk carried over
// faithfully: the naive offset lands B,E,F,H,I,L,M,R (capitals) and
// e,g,o (small) on code points U+1D49D, U+1D4A0, U+1D4A1, U+1D4A3,
// U+1D4A4, U+1D4A7, U+1D4A8, U+1D4AD, U+1D4BA, U+1D4BC, U+1D4C4,
// which Unicode leaves reserved/unassigned in the Mathematical
// Script block (the assigned script forms of those letters live in
// Letterlike Symbols, e.g. U+212C for B). This probe does NOT patch
// them, exactly as the processor does not.
function cursive(input) {
  return [...input].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
    return c;
  }).join('');
}

function cps(s) {
  return [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function show(label, input) {
  const out = cursive(input);
  console.log(`\n=== ${label} ===`);
  console.log('input  JSON:', JSON.stringify(input));
  console.log('output JSON:', JSON.stringify(out));
  console.log('output code points:', cps(out));
}

// Boundary characters for the two converted ranges.
show('range boundaries AaZz', 'AaZz');
// Worked example lines used in the landing guide (line 1 avoids the
// reserved-hole letters so the script glyphs are assigned; line 2
// shows digits, punctuation, @/# and an accented letter passing
// through, while still avoiding e/g/o holes in its converted words).
show('worked line 1: clean script letters + digits unchanged', 'Script Party 2026!');
show('worked line 2: passthrough symbols + accented letter', 'café au lait: @party #party');
// Digits: there is no digit branch, so 0-9 pass through as plain ASCII.
show('full digit range 0123456789', '0123456789');
// Reserved-hole letters under the naive offset (exact code points).
show('reserved-hole capitals BEFHILMR', 'BEFHILMR');
show('reserved-hole small ego in Hello', 'Hello ego');
// Passthrough: accented letter, Greek, emoji (astral), already-script
// char U+1D49C, combining acute after a converted letter (a -> U+1D4B6).
show('unicode passthrough', 'Café Ωμέγα 😀 \u{1D49C} a\u0301');
// Whitespace and line breaks are not converted (digits stay plain too).
show('spaces, tab, newline preserved', 'Line one\n\tRoom 2');
// Empty and whitespace-only input: no error branch in this code path.
show('empty string', '');
show('whitespace only', '   \n\t');
// Punctuation-only input passes through unchanged.
show('punctuation only', '!?@#:-_');
