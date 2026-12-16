// Probe for barcode-generator (Code 128B Barcode SVG Generator).
// Equivalence: this replicates, verbatim, the hand-table encoding in
// src/tools/suite/calc-suite.ts (slug === 'barcode-generator' branch, lines 527-606)
// and the field definition in src/tools/suite/registry.ts (slug 'barcode-generator'):
//   fields: [{ kind: 'text', id: 'input', maxLength: 64 }], action 'Generate Barcode'.
// No library is used by the tool, so the table below is copied from that code
// (values, not a web source) and re-run here in Node. SVG construction also
// mirrors the code: barW=2, quiet=16, bars y=14 h=74, svg height 114, text y=104.
// Independent check: the generated SVG is parsed back into a module string and
// chunked into 11-module symbols (stop = 13 modules); the checksum symbol is
// then verified with standalone Code 128B arithmetic
//   (startValue + sum(dataValue_i * i)) mod 103,  i starting at 1,
// without reusing the encoder's checksum routine for the verification step.

const CODE128 = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100', '10011001000', '10011000100',
  '10001100100', '11001001000', '11001000100', '11000100100', '10110011100', '10011011100', '10011001110', '10111001100',
  '10011101100', '10011100110', '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110',
  '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010', '11011011000', '11011000110',
  '11000110110', '10100011000', '10001011000', '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110',
  '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110', '11101011000', '11101000110',
  '11100010110', '11101101000', '11101100010', '11100011010', '11101111010', '11001000010', '11110001010', '10100110000',
  '10100001100', '10010110000', '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000',
  '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100', '10011110010', '11110100100', '11110010100',
  '11110010010', '11011011110', '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000',
  '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110', '11110101110', '11010000100',
  '11010010000', '11010011100', '1100011101011',
];

// --- Encoder copied from calc-suite.ts (barcode-generator branch only) ---
function encodeLikeCode(valuesInput) {
  const raw = String(valuesInput || 'SCRIBBLEMINDS-2026').trim();
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let label = raw;
  if (!raw) throw new Error('Enter text or digits to encode.');
  const codes = [104]; // Start B, hard-coded in the tool
  for (const ch of raw) {
    const code = ch.charCodeAt(0) - 32;
    if (code < 0 || code > 95) throw new Error('Code 128B supports printable ASCII characters (32-127).');
    codes.push(code);
  }
  const checksum = codes.reduce((acc, v, idx) => acc + (idx === 0 ? v : v * idx), 0) % 103;
  codes.push(checksum, 106);
  const bars = codes.map((c) => CODE128[c]).join('');
  const barW = 2;
  const quiet = 16;
  const width = bars.length * barW + quiet * 2;
  const rects = bars
    .split('')
    .map((b, i) => (b === '1' ? `<rect x="${quiet + i * barW}" y="14" width="${barW}" height="74" fill="#051C2C" />` : ''))
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="114" viewBox="0 0 ${width} 114"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}<text x="${width / 2}" y="104" text-anchor="middle" font-family="monospace" font-size="13" fill="#051C2C">${esc(label)}</text></svg>`;
  const filename = `barcode-generator-${label.replace(/[^a-z0-9_-]+/gi, '_')}.svg`;
  return { raw, label, codes, checksum, bars, width, svg, filename };
}

// --- Independent decode of the SVG rects ---
function decodeSvg(svg) {
  const m = svg.match(/<svg[^>]*width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
  const width = Number(m[1]);
  const height = Number(m[2]);
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="#051C2C" ?\/>/g)]
    .map((r) => ({ x: Number(r[1]), y: Number(r[2]), w: Number(r[3]), h: Number(r[4]) }));
  const barW = 2;
  const quiet = 16;
  const modules = (width - quiet * 2) / barW;
  const pattern = Array(modules).fill('0');
  for (const r of rects) {
    const idx = (r.x - quiet) / barW;
    if (!Number.isInteger(idx) || pattern[idx] !== '0') throw new Error(`rect alignment/dupe at x=${r.x}`);
    pattern[idx] = '1';
    if (r.w !== barW || r.y !== 14 || r.h !== 74) throw new Error(`unexpected rect geometry ${JSON.stringify(r)}`);
  }
  const moduleString = pattern.join('');
  const chunks = [];
  let pos = 0;
  while (pos < moduleString.length) {
    const remaining = moduleString.length - pos;
    const take = remaining === 13 ? 13 : 11;
    chunks.push(moduleString.slice(pos, pos + take));
    pos += take;
  }
  const values = chunks.map((c) => CODE128.indexOf(c));
  const dataValues = values.slice(1, -2);
  const decodedText = dataValues.map((v) => String.fromCharCode(v + 32)).join('');
  // Standalone checksum arithmetic (Start B = 104, weights 1..n over data):
  const total = values[0] + dataValues.reduce((s, v, i) => s + v * (i + 1), 0);
  const expectedChecksum = total % 103;
  return {
    width,
    height,
    rectCount: rects.length,
    firstRectX: rects[0]?.x,
    modules,
    moduleString,
    chunks,
    values,
    decodedText,
    total,
    expectedChecksum,
    decodedChecksum: values[values.length - 2],
    stopValue: values[values.length - 1],
  };
}

function run(input) {
  try {
    const enc = encodeLikeCode(input);
    const dec = decodeSvg(enc.svg);
    const ok =
      dec.values[0] === 104 &&
      dec.decodedText === enc.label &&
      dec.decodedChecksum === enc.checksum &&
      dec.expectedChecksum === enc.checksum &&
      dec.stopValue === 106 &&
      dec.modules === enc.bars.length;
    console.log(JSON.stringify({
      input: JSON.stringify(input),
      rawAfterFallbackAndTrim: JSON.stringify(enc.raw),
      codesStartDataChecksumStop: enc.codes,
      checksum: enc.checksum,
      filename: enc.filename,
      svgWidth: enc.width,
      svgHeight: 114,
      modules: enc.bars.length,
      barRects: dec.rectCount,
      oneModules: (enc.bars.match(/1/g) || []).length,
      firstBarX: dec.firstRectX,
      quietUnitsEachSide: 16,
      moduleWidthUnits: 2,
      quietModulesEachSide: 16 / 2,
      decodedText: dec.decodedText,
      decodedValues: dec.values,
      independentTotal: dec.total,
      independentChecksum: dec.expectedChecksum,
      ok,
    }, null, 1));
    if (!ok) process.exitCode = 1;
    return true;
  } catch (e) {
    console.log(JSON.stringify({ input: JSON.stringify(input), error: e.message }));
    return false;
  }
}

console.log('== successes ==');
run('WIDGET-SKU-8842-X');
run('A12');
run('SKU-8842');
run('HELLO WORLD');
run('  A12  ');
run('SCRIBBLEMINDS-2026'); // also the hard-coded fallback label
run('\x7f'); // DEL: code 95 passes the 0..95 check despite the wording of the error
console.log('== fallback / refusals ==');
run(''); // falsy input -> fallback default in code, NOT the empty error
run('   '); // truthy whitespace -> trim -> '' -> empty error
run('café'); // é = 233 -> 201 > 95
run('A\tB'); // tab = 9 -> -23 < 0 (internal, so trim does not remove it)
run('🚀'); // surrogate pair, charCodeAt(0) of first code unit > 95 offset
// Equivalence against a real browser download captured earlier by the
// .scratch tool test (barcode-generator-WIDGET-SKU-8842-X.svg, 7085 bytes):
{
  const { readFileSync, existsSync } = await import('node:fs');
  const p = '.scratch/downloads/barcode-generator/barcode-generator-WIDGET-SKU-8842-X.svg';
  if (existsSync(p)) {
    const real = readFileSync(p, 'utf8');
    const mine = encodeLikeCode('WIDGET-SKU-8842-X').svg;
    console.log(JSON.stringify({ realDownloadBytes: real.length, probeBytes: mine.length, byteIdentical: real === mine }));
    if (real !== mine) process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ realDownloadBytes: null, note: 'no prior download file present to compare' }));
  }
}
console.log('== lengths ==');
// Emit the Playwright fixture expected download for the worked example.
{
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync('tests/fixtures/examples/barcode-generator', { recursive: true });
  writeFileSync('tests/fixtures/examples/barcode-generator/A12.svg', encodeLikeCode('A12').svg);
  writeFileSync(
    'tests/fixtures/examples/barcode-generator/WIDGET-SKU-8842-X.svg',
    encodeLikeCode('WIDGET-SKU-8842-X').svg,
  );
  console.log('wrote tests/fixtures/examples/barcode-generator/A12.svg and WIDGET-SKU-8842-X.svg');
}
for (const s of ['A', 'AB', 'A12', 'SKU-8842', 'WIDGET-SKU-8842-X', 'x'.repeat(64)]) {
  const enc = encodeLikeCode(s);
  console.log(`${JSON.stringify(s.length === 64 ? s.slice(0, 10) + '…(64)' : s)} len=${s.length} codes=${JSON.stringify(enc.codes)} checksum=${enc.checksum} modules=${enc.bars.length} width=${enc.width} rects=${(enc.bars.match(/1/g) || []).length} file=${enc.filename}`);
}
