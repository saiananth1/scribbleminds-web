// Probe for src/tools/definitions/favicon-generator/landing.astro
// Replicates the favicon-generator branch in src/tools/suite/design-suite.ts
// (lines 174-201) and the field defaults/maxLength in
// src/tools/suite/registry.ts (lines 1711-1725). Glyph rasterisation is
// engine-defined, so this probe verifies only geometry/constants:
// canvas size per output, background fill, font-size formula, text
// normalisation, filenames and the verbatim meta line.
// Delivery in code is three separate download entries (no ZIP), so no
// src/tools/zip.ts entry logic applies to this slug.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// --- Verbatim replication of design-suite.ts:174-199 (minus canvas) -------
function generate(values) {
  const letter = String(values.text || 'S').trim().slice(0, 2) || 'S';
  const bg = String(values.background || '#2251ff');
  const fg = String(values.foreground || '#ffffff');
  const sizes = [32, 192, 512].map((size) => ({
    size,
    width: size,
    height: size,
    // ctx.fillRect(0, 0, size, size) with fillStyle = bg (full-bleed fill).
    backgroundFill: [0, 0, size, size],
    font: `700 ${Math.round(size * 0.56)}px Inter, sans-serif`,
    fontSizePx: Math.round(size * 0.56),
    textAlign: 'center',
    textBaseline: 'middle',
    // ctx.fillText(letter, size / 2, size / 2 + size * 0.03)
    textX: size / 2,
    textY: size / 2 + size * 0.03,
  }));
  const filenames = ['favicon-32x32.png', 'icon-192.png', 'icon-512.png'];
  return {
    letter,
    textLengthUnits: letter.length, // UTF-16 code units (String#slice units)
    codePoints: [...letter].length,
    bg,
    fg,
    sizes,
    downloads: filenames.map((filename, i) => ({
      filename,
      size: sizes[i].size,
      // Only the 512 entry carries previewKind:'img' in the branch.
      previewKind: i === 2 ? 'img' : null,
    })),
    delivery: 'separate-download-links',
    meta: 'Generated PNG favicon set (32×32, 192×192, 512×512).',
    canvasError: 'Canvas failed',
  };
}

function hexRgb(hex) {
  const s = hex.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

// --- Sibling comparison (images-extras.ts:466-489, slug text-favicon) -----
// Different processor: font is length-dependent (0.62 single, 0.5 multi),
// output is favicon.ico holding 16/32/48 plus favicon-64.png.
function siblingFontFraction(textLengthUnits) {
  return textLengthUnits > 1 ? 0.5 : 0.62;
}

const cases = [
  {
    name: 'default-single-letter',
    note: 'Registry initial S on #2251ff / #ffffff (registry.ts:1719-1721).',
    values: { text: 'S', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'two-letters-custom-colours',
    note: 'Two ASCII letters fill maxlength=2 exactly; font fraction stays 0.56 (no shrink-to-fit in this branch).',
    values: { text: 'AB', background: '#0f766e', foreground: '#fef08a' },
  },
  {
    name: 'single-emoji-surrogate-pair',
    note: 'Rocket is 1 code point but 2 UTF-16 units, so HTML maxlength=2 is already full and slice(0,2) keeps it whole.',
    values: { text: '🚀', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'three-letters-processor-truncation',
    note: 'The field maxlength=2 stops typing at AB; the processor slice(0,2) would also cut ABC to AB if a longer value reached it.',
    values: { text: 'ABC', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'emoji-plus-letter',
    note: '🚀A is 3 UTF-16 units; slice(0,2) keeps only the surrogate pair and drops the letter.',
    values: { text: '🚀A', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'empty-falls-back-to-S',
    note: 'Empty string is falsy, so `values.text || "S"` supplies S before trim/slice; no error.',
    values: { text: '', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'whitespace-falls-back-to-S',
    note: 'Whitespace survives the || test, trims to empty, then the trailing `|| "S"` supplies S.',
    values: { text: '  ', background: '#2251ff', foreground: '#ffffff' },
  },
  {
    name: 'padded-single-letter-trimmed',
    note: 'Trim happens before slice, so surrounding spaces do not consume the 2-unit budget.',
    values: { text: ' A ', background: '#2251ff', foreground: '#ffffff' },
  },
];

const results = cases.map((c) => {
  const out = generate(c.values);
  return {
    name: c.name,
    note: c.note,
    values: c.values,
    normalizedText: out.letter,
    textLengthUnits: out.textLengthUnits,
    codePoints: out.codePoints,
    backgroundRgb: hexRgb(out.bg),
    foregroundRgb: hexRgb(out.fg),
    cornerPixel: [...hexRgb(out.bg), 255], // canvas starts as bg fillRect; (0,0) is background
    meta: out.meta,
    sizes: out.sizes,
    downloads: out.downloads,
  };
});

const book = {
  tool: 'favicon-generator',
  route: '/design-tools/favicon-generator/',
  source: 'src/tools/suite/design-suite.ts favicon-generator branch (lines 174-201); fields src/tools/suite/registry.ts:1711-1725',
  meta: 'Generated PNG favicon set (32×32, 192×192, 512×512).',
  delivery: 'separate-download-links',
  deliveryNote:
    'The branch returns three download entries and no ZIP. src/tools/zip.ts is not used by this slug.',
  fontRule: '700 round(size * 0.56)px Inter, sans-serif for every size and every text length',
  textRule: 'String(values.text || "S").trim().slice(0, 2) || "S" (UTF-16 code units)',
  siblingContrast: {
    slug: 'text-favicon',
    source: 'src/tools/suite/images-extras.ts:466-489',
    outputs: ['favicon.ico (16/32/48 inside)', 'favicon-64.png'],
    fontFractions: { singleUnit: siblingFontFraction(1), multiUnit: siblingFontFraction(2) },
  },
  sizes: results[0].sizes,
  downloads: results[0].downloads,
  cases: results,
};

let failures = 0;
const expectEq = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
};

expectEq('sizes', results[0].sizes.map((s) => s.size), [32, 192, 512]);
expectEq('font sizes', results[0].sizes.map((s) => s.fontSizePx), [18, 108, 287]);
expectEq('text Y', results[0].sizes.map((s) => s.textY), [16.96, 101.76, 271.36]);
expectEq('filenames', results[0].downloads.map((d) => d.filename), ['favicon-32x32.png', 'icon-192.png', 'icon-512.png']);
expectEq('meta', results[0].meta, book.meta);
expectEq('default normalized', results[0].normalizedText, 'S');
expectEq('two letters normalized', results[1].normalizedText, 'AB');
expectEq('emoji kept whole', results[2].normalizedText, '🚀');
expectEq('emoji units', [results[2].textLengthUnits, results[2].codePoints], [2, 1]);
expectEq('ABC truncated', results[3].normalizedText, 'AB');
expectEq('emoji+letter drops letter', results[4].normalizedText, '🚀');
expectEq('empty -> S', results[5].normalizedText, 'S');
expectEq('whitespace -> S', results[6].normalizedText, 'S');
expectEq('padded A -> A', results[7].normalizedText, 'A');
expectEq('font same for len 1 and 2', results[1].sizes.map((s) => s.fontSizePx), [18, 108, 287]);
expectEq('default corner RGB', results[0].backgroundRgb, [34, 81, 255]);
expectEq('custom corner RGB', results[1].backgroundRgb, [15, 118, 110]);
expectEq('sibling fractions', [book.siblingContrast.fontFractions.singleUnit, book.siblingContrast.fontFractions.multiUnit], [0.62, 0.5]);

const outPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/examples/favicon-generator/cases.json');
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(book, null, 2) + '\n');
console.log(`\nWrote ${outPath}`);
if (failures) process.exit(1);
