// Probe for ean-barcode (EAN-13 Retail Barcode SVG Generator).
//
// Method: the encoder below is a runnable mirror copied from the tool's own
// code in src/tools/suite/calc-suite.ts (slug === 'ean-barcode' branch,
// lines 527-606) and the field definition in src/tools/suite/registry.ts
// (slug 'ean-barcode': text field 'input', maxLength 13, action
// 'Generate EAN-13'). calc-suite.ts is not imported because it is TypeScript
// wired into the whole suite; the mirror reproduces its branch logic and
// SVG string byte-for-byte (same tables, same template).
//
// The DECODE below is independent of the encoder: it parses the SVG rects,
// rebuilds the 95-module string, chunks it (101 | 6x7 | 01010 | 6x7 | 101),
// reverse-looks-up each 7-module chunk in the L/G/R tables, recovers the
// first digit from the L/G parity sequence, and recomputes the mod-10
// check digit. Round-trip must return the full 13-digit label.
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// --- Encoder mirror (calc-suite.ts ean-barcode branch) ---
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function encodeLikeCode(rawInput) {
  const raw = String(rawInput || '400638133393').trim();
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const needLen = 12;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < needLen) throw new Error(`Enter at least ${needLen} digits.`);
  const base = digits.slice(0, needLen);
  let sum = 0;
  const products = [];
  for (let i = 0; i < needLen; i++) {
    const d = Number(base[i]);
    const mult = i % 2 === 0 ? 1 : 3;
    sum += d * mult;
    products.push(d * mult);
  }
  const check = (10 - (sum % 10)) % 10;
  const full = `${base}${check}`;
  const label = full;
  const pat = EAN_PARITY[Number(full[0])];
  const bars = '101'
    + full.slice(1, 7).split('').map((c, idx) => (pat[idx] === 'G' ? G : L)[Number(c)]).join('')
    + '01010'
    + full.slice(7).split('').map((c) => R[Number(c)]).join('')
    + '101';
  const barW = 2;
  const quiet = 16;
  const width = bars.length * barW + quiet * 2;
  const rects = bars
    .split('')
    .map((b, i) => (b === '1' ? `<rect x="${quiet + i * barW}" y="14" width="${barW}" height="74" fill="#051C2C" />` : ''))
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="114" viewBox="0 0 ${width} 114"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}<text x="${width / 2}" y="104" text-anchor="middle" font-family="monospace" font-size="13" fill="#051C2C">${esc(label)}</text></svg>`;
  const meta = `EAN-BARCODE (${label})`;
  const filename = `ean-barcode-${label.replace(/[^a-z0-9_-]+/gi, '_')}.svg`;
  return { svg, bars, label, base, sum, products, check, pat, width, meta, filename, rectCount: (bars.match(/1/g) || []).length };
}

// --- Independent decoder: rects -> modules -> digits -> checksum assert ---
const PARITY_TO_FIRST = Object.fromEntries(EAN_PARITY.map((p, i) => [p, String(i)]));
function decodeSvg(svg) {
  const [, widthS, heightS] = svg.match(/<svg[^>]*width="(\d+)" height="(\d+)"/);
  const width = Number(widthS);
  const height = Number(heightS);
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="#051C2C" ?\/>/g)]
    .map((r) => ({ x: Number(r[1]), y: Number(r[2]), w: Number(r[3]), h: Number(r[4]) }));
  const modules = (width - 32) / 2;
  const pattern = Array.from({ length: modules }, () => '0');
  for (const rect of rects) {
    assert.deepEqual({ y: rect.y, w: rect.w, h: rect.h }, { y: 14, w: 2, h: 74 });
    pattern[(rect.x - 16) / 2] = '1';
  }
  const moduleString = pattern.join('');
  assert.equal(moduleString.length, 95);
  assert.equal(moduleString.slice(0, 3), '101'); // left guard
  assert.equal(moduleString.slice(45, 50), '01010'); // centre guard
  assert.equal(moduleString.slice(92), '101'); // right guard
  const leftChunks = [];
  let paritySeq = '';
  let leftDigits = '';
  for (let k = 0; k < 6; k++) {
    const chunk = moduleString.slice(3 + k * 7, 3 + (k + 1) * 7);
    leftChunks.push(chunk);
    const inL = L.indexOf(chunk);
    const inG = G.indexOf(chunk);
    assert.ok((inL >= 0) !== (inG >= 0), `left chunk ${chunk} must be in exactly one of L/G`);
    paritySeq += inL >= 0 ? 'L' : 'G';
    leftDigits += String(inL >= 0 ? inL : inG);
  }
  const firstDigit = PARITY_TO_FIRST[paritySeq];
  assert.ok(firstDigit !== undefined, `parity sequence ${paritySeq} must map to a first digit`);
  let rightDigits = '';
  const rightChunks = [];
  for (let k = 0; k < 6; k++) {
    const chunk = moduleString.slice(50 + k * 7, 50 + (k + 1) * 7);
    rightChunks.push(chunk);
    const inR = R.indexOf(chunk);
    assert.ok(inR >= 0, `right chunk ${chunk} must be an R pattern`);
    rightDigits += String(inR);
  }
  const decoded = firstDigit + leftDigits + rightDigits;
  // Independent mod-10 recompute over the first 12 decoded digits.
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(decoded[i]) * (i % 2 === 0 ? 1 : 3);
  const recomputed = (10 - (s % 10)) % 10;
  assert.equal(recomputed, Number(decoded[12]), `check digit mismatch on ${decoded}`);
  const textMatch = svg.match(/<text x="(\d+)" y="(\d+)"[^>]*>([^<]*)<\/text>/);
  return { width, height, rects, modules, moduleString, leftChunks, rightChunks, paritySeq, decoded, sum: s, check: recomputed, textX: Number(textMatch[1]), textY: Number(textMatch[2]), text: textMatch[3] };
}

const results = [];
function run(input, note) {
  const enc = encodeLikeCode(input);
  const dec = decodeSvg(enc.svg);
  assert.equal(dec.decoded, enc.label, 'decode round-trip must return the label');
  assert.equal(dec.text, enc.label);
  results.push({ input, note, ...enc, decoded: dec.decoded, paritySeqDecoded: dec.paritySeq, leftChunks: dec.leftChunks, rightChunks: dec.rightChunks, moduleString: dec.moduleString, rects: dec.rects.length, firstX: dec.rects[0].x, textX: dec.textX });
  console.log(JSON.stringify({
    input, note, label: enc.label, base: enc.base, sum: enc.sum, products: enc.products,
    check: enc.check, parity: enc.pat, parityDecoded: dec.paritySeq, decoded: dec.decoded,
    modules: enc.bars.length, width: enc.width, height: 114, rectCount: enc.rectCount,
    firstRectX: dec.rects[0].x, lastRectX: dec.rects[dec.rects.length - 1].x, textX: dec.textX,
    meta: enc.meta, filename: enc.filename,
    leftChunks: dec.leftChunks, rightChunks: dec.rightChunks, moduleString: dec.moduleString,
  }, null, 1));
  return enc;
}

// Worked example 1: 590123412345 -> check 7 (known valid 590...457 shape).
run('590123412345', 'worked example');
// Worked/default example 2: tool default -> check 1.
run('400638133393', 'default');
run('', 'empty field encodes default (falsy input)');
// All-zero: sum 0 -> outer %10 gives check 0, first digit 0 parity LLLLLL.
run('000000000000', 'zero sum -> check 0');
// 13 digits given with a WRONG final digit: code slices first 12 and
// recomputes, so the wrong 13th digit is discarded, no validation error.
run('5901234123459', '13-digit input, wrong check digit discarded');
// Non-digits stripped before counting (code line: raw.replace(/\D/g,'')).
run('590-1234-12345', 'punctuation in raw value stripped by processor logic');

// Refusals, verbatim:
for (const bad of ['5901234', 'abcdefghijkl', '   ', '5901234abcd']) {
  try {
    encodeLikeCode(bad);
    console.log(`UNEXPECTED SUCCESS for ${JSON.stringify(bad)}`);
    process.exitCode = 1;
  } catch (e) {
    console.log(`refusal ${JSON.stringify(bad)} -> ${JSON.stringify(e.message)}`);
    assert.equal(e.message, 'Enter at least 12 digits.');
  }
}
// Whitespace-only is truthy, trims to '', digits '' -> same refusal (above).
// Empty string is falsy -> default (run above).

// Fixtures for the Playwright spec (byte-identical to mirror encoder output):
mkdirSync('tests/fixtures/examples/ean-barcode', { recursive: true });
writeFileSync('tests/fixtures/examples/ean-barcode/5901234123457.svg', run('590123412345', 'fixture').svg);
writeFileSync('tests/fixtures/examples/ean-barcode/4006381333931.svg', run('400638133393', 'fixture').svg);
console.log('wrote tests/fixtures/examples/ean-barcode/5901234123457.svg and 4006381333931.svg');
console.log('ALL PROBE ASSERTIONS PASSED');
