// Plain-JS replication of the bubble-text branch in
// src/tools/suite/text-extras.ts (lines 252-262; slug === 'bubble-text'):
//   const bubble = (c) => {
//     const code = c.charCodeAt(0);
//     if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
//     if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
//     if (code >= 48 && code <= 57) return String.fromCodePoint(0x2460 + code - 48);
//     if (c === ' ') return ' ';
//     return c;
//   };
//   return { text: [...input].map(bubble).join('') };
// No meta, no error branch: the result is exactly { text: <mapped string> }.
// Equivalence: this file copies that logic verbatim (including the
// redundant space branch and the 0x2460 digit base); only input strings
// and printing are added.
function bubbleText(input) {
  const bubble = (c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x2460 + code - 48);
    if (c === ' ') return ' ';
    return c;
  };
  return [...input].map(bubble).join('');
}

function cps(s) {
  return [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function show(label, input) {
  const out = bubbleText(input);
  console.log(`\n=== ${label} ===`);
  console.log('input  JSON:', JSON.stringify(input));
  console.log('output JSON:', JSON.stringify(out));
  console.log('output code points:', cps(out));
}

// Boundary characters for the three converted ranges.
show('range boundaries AaZz09', 'AaZz09');
// Worked example lines used in the landing guide.
show('worked line 1: mixed case, digits, punctuation', 'Bubble Party 2026!');
show('worked line 2: digit offset + passthrough', 'Level 10: café open @party #new');
// Full digit range: code maps 0->U+2460, 1->U+2461, ..., 9->U+2469.
show('full digit range 0123456789', '0123456789');
// Two-digit numbers convert digit by digit under the same offset.
show('two digit numbers 10 and 09', '10 09');
// Passthrough: accented letter, Greek, emoji (astral), already-circled
// char, combining acute after a converted letter.
show('unicode passthrough', 'Café Ωμέγα 😀 Ⓐ e\u0301');
// Whitespace and line breaks are not converted.
show('spaces, tab, newline preserved', 'Line one\n\tRoom 2');
// Empty and whitespace-only input: no error branch in this code path.
show('empty string', '');
show('whitespace only', '   \n\t');
// Punctuation-only input passes through unchanged.
show('punctuation only', '!?@#:-_');
