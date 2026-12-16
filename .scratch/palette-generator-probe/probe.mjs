// Plain-JS replication of the slug === 'palette-generator' branch in
// src/tools/suite/design-suite.ts (processDesignSuite, lines 238-262),
// with the registry field definition in src/tools/suite/registry.ts
// (lines 3296-3307: one color field `base`, initial '#2251ff', label
// 'Brand base hex', action 'Generate Palette'). Equivalence: this file is
// the processor's arithmetic with TypeScript types stripped; no formula,
// fallback constant (34/81/255), mix fraction (0.82/0.5/0.35/0.68),
// Math.round, clamp, uppercase conversion, stop label or output string
// was altered. It verifies fixed cases for the landing guide and its
// Playwright replay test. No text copied from researched pages; the
// mixing math below comes from OUR code, not from any researched page.

function palette(values) {
  const hex = String(values.base || '#2251ff').replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) || 34;
  const g = parseInt(hex.slice(2, 4), 16) || 81;
  const b = parseInt(hex.slice(4, 6), 16) || 255;
  const mix = (t, target) => [Math.round(r + (target - r) * t), Math.round(g + (target - g) * t), Math.round(b + (target - b) * t)];
  const toHex = ([cr, cg, cb]) => `#${[cr, cg, cb].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  const stops = [
    ['100 (Lightest)', toHex(mix(0.82, 255))],
    ['300 (Tint)', toHex(mix(0.5, 255))],
    ['500 (Base)', toHex([r, g, b])],
    ['700 (Shade)', toHex(mix(0.35, 0))],
    ['900 (Darkest)', toHex(mix(0.68, 0))],
  ];
  return {
    channels: [r, g, b],
    meta: `5-step tonal ramp from ${toHex([r, g, b])}`,
    rows: [['Stop', 'HEX'], ...stops],
    text: stops.map(([k, v]) => `--color-${k.split(' ')[0]}: ${v};`).join('\n'),
    swatch: `linear-gradient(90deg, ${stops.map(([, c], i) => `${c} ${i * 20}%, ${c} ${(i + 1) * 20}%`).join(', ')})`,
  };
}

let failures = 0;
function show(label, values) {
  let out;
  try {
    out = palette(values);
  } catch (e) {
    console.log(`${label}: THREW ${JSON.stringify(e.message)}`);
    return null;
  }
  console.log(`\n=== ${label}  values=${JSON.stringify(values)}`);
  console.log(`channels=[${out.channels.join(', ')}]`);
  console.log(`meta=${JSON.stringify(out.meta)}`);
  for (const row of out.rows) console.log(`row ${JSON.stringify(row[0])} -> ${JSON.stringify(row[1])}`);
  console.log('text:');
  console.log(out.text);
  console.log(`swatch=${out.swatch}`);
  return out;
}
function expect(label, cond) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
  if (!cond) failures++;
}

// Required fixed bases.
const brand = show('brand #2251ff (default)', { base: '#2251ff' });
const black = show('black #000000', { base: '#000000' });
const white = show('white #ffffff', { base: '#ffffff' });
const gray = show('mid-gray #808080', { base: '#808080' });

// Cross-checks against shipped behaviour / edge behaviour.
const redBrand = show('cross-check #e63946 (from .scratch/results/palette-generator.json)', { base: '#e63946' });
show('pure red #ff0000 (zero channels fall back)', { base: '#ff0000' });
show('empty base (falls back to #2251ff)', { base: '' });
show('3-digit #f00 (processor slicing, picker never supplies)', { base: '#f00' });
show('name red (invalid hex digits)', { base: 'red' });

console.log('\n--- assertions ---');
// Brand sequence (hand-verifiable from mix formula).
expect('brand channels 34,81,255', JSON.stringify(brand.channels) === '[34,81,255]');
expect('brand 100', brand.rows[1][1] === '#D7E0FF');
expect('brand 300', brand.rows[2][1] === '#91A8FF');
expect('brand 500', brand.rows[3][1] === '#2251FF');
expect('brand 700', brand.rows[4][1] === '#1635A6');
expect('brand 900', brand.rows[5][1] === '#0B1A52');
expect('brand meta', brand.meta === '5-step tonal ramp from #2251FF');
// Black base: every channel is 0, and `0 || fallback` substitutes the
// brand channels, so black produces the brand ramp verbatim.
expect('black falls back to brand channels', JSON.stringify(black.channels) === '[34,81,255]');
expect('black ramp equals brand ramp', JSON.stringify(black.rows) === JSON.stringify(brand.rows));
// White base: channels 255,255,255 stay through both tints; shades darken.
expect('white channels', JSON.stringify(white.channels) === '[255,255,255]');
expect('white 100 is #FFFFFF', white.rows[1][1] === '#FFFFFF');
expect('white 900 is #525252 (68% toward black, not pure black)', white.rows[5][1] === '#525252');
// Gray.
expect('gray 100', gray.rows[1][1] === '#E8E8E8');
expect('gray 300', gray.rows[2][1] === '#C0C0C0');
expect('gray 500', gray.rows[3][1] === '#808080');
expect('gray 700', gray.rows[4][1] === '#535353');
expect('gray 900', gray.rows[5][1] === '#292929');
// #e63946 cross-check matches the recorded shipped run exactly.
expect('#e63946 100 #FBDBDE', redBrand.rows[1][1] === '#FBDBDE');
expect('#e63946 300 #F39CA3', redBrand.rows[2][1] === '#F39CA3');
expect('#e63946 500 #E63946', redBrand.rows[3][1] === '#E63946');
expect('#e63946 700 #96252E', redBrand.rows[4][1] === '#96252E');
expect('#e63946 900 #4A1216', redBrand.rows[5][1] === '#4A1216');
// Endpoint behaviour: for a non-white base, 100 never reaches #FFFFFF and
// 900 never reaches #000000, because the largest mix fractions are 0.82
// toward white and 0.68 toward black.
expect('brand 100 is not pure white', brand.rows[1][1] !== '#FFFFFF');
expect('brand 900 is not pure black', brand.rows[5][1] !== '#000000');
// Uppercase HEX output.
expect('all brand HEX uppercase', brand.rows.slice(1).every(([, v]) => v === v.toUpperCase()));

console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAILURE(S)`}`);
process.exit(failures === 0 ? 0 : 1);
