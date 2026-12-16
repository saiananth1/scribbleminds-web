// Plain-JS replication of the slug='color' branch in
// src/tools/suite/design-extras.ts (processDesignExtras, lines 81-102),
// with hexToRgb / rgbToHex / rgbToHsl / relativeLuminance / contrastRatio
// copied verbatim from lines 3-47 of the same file (TypeScript type
// annotations removed only). Equivalence: this file is the processor's
// arithmetic with types stripped; no formula, rounding, fallback or error
// string was altered. Verifies fixed cases for the landing guide and its
// Playwright replay test. No text copied from researched pages.

function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) return s.split('').map((c) => parseInt(c + c, 16));
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  throw new Error('Enter a hex color like #2251ff.');
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100), 1];
}

function relativeLuminance(r, g, b) {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(...fg);
  const l2 = relativeLuminance(...bg);
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

// Replication of the slug === 'color' branch (design-extras.ts lines 81-102).
function convert(values) {
  const hex = String(values.color || values.input || '#2251ff').trim();
  const [r, g, b] = hexToRgb(hex.startsWith('#') || /^[0-9a-f]{3,6}$/i.test(hex) ? hex : '#2251ff');
  const [h, s, l] = rgbToHsl(r, g, b);
  const cssHex = rgbToHex(r, g, b);
  return {
    meta: cssHex,
    rows: [
      ['Format', 'Value'],
      ['HEX', cssHex],
      ['RGB', `rgb(${r}, ${g}, ${b})`],
      ['RGBA (opaque)', `rgba(${r}, ${g}, ${b}, 1)`],
      ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
      ['CMYK (approx.)', (() => { const k = 1 - Math.max(r, g, b) / 255; const f = (c) => (k === 1 ? 0 : Math.round(((1 - c / 255 - k) / (1 - k)) * 100)); return `${f(r)}%, ${f(g)}%, ${f(b)}%, ${Math.round(k * 100)}%`; })()],
      ['On white contrast', `${contrastRatio([r, g, b], [255, 255, 255]).toFixed(2)}:1`],
      ['On black contrast', `${contrastRatio([r, g, b], [0, 0, 0]).toFixed(2)}:1`],
    ],
    text: `--color: ${cssHex};\ncolor: ${cssHex};\nbackground: ${cssHex};`,
  };
}

let failures = 0;
function show(label, values, expectedMeta) {
  let out;
  try {
    out = convert(values);
  } catch (err) {
    console.log(`${label}: ERROR "${err.message}"`);
    return null;
  }
  const ok = !expectedMeta || out.meta === expectedMeta;
  if (!ok) failures += 1;
  console.log(`${label}: meta="${out.meta}"${expectedMeta ? (ok ? ' [match]' : ` [MISMATCH expected "${expectedMeta}"]`) : ''}`);
  console.log(`  rows=${JSON.stringify(out.rows)}`);
  console.log(`  text=${JSON.stringify(out.text)}`);
  return out;
}
function showError(label, values, expectedMessage) {
  try {
    const out = convert(values);
    failures += 1;
    console.log(`${label}: NO ERROR (unexpected) meta="${out.meta}"`);
  } catch (err) {
    const ok = err.message === expectedMessage;
    if (!ok) failures += 1;
    console.log(`${label}: ERROR "${err.message}"${ok ? ' [match]' : ' [MISMATCH]'}`);
  }
}

// --- Worked examples for the landing guide ---
show('brand blue #2251ff (picker default / initial)', { color: '#2251ff' }, '#2251ff');
show('brand blue uppercase #2251FF', { color: '#2251FF' }, '#2251ff');
show('pure red #ff0000', { color: '#ff0000' }, '#ff0000');
show('pure red 3-digit #f00 (digit-doubled)', { color: '#f00' }, '#ff0000');
show('pure red bare ff0000 (no #)', { color: 'ff0000' }, '#ff0000');
show('gray #808080', { color: '#808080' }, '#808080');
show('black #000000 (CMYK k=1 edge)', { color: '#000000' }, '#000000');
show('white #ffffff', { color: '#ffffff' }, '#ffffff');

// --- Processor-level fallbacks: non-hex input that is neither #-prefixed
// nor bare 3-6 hex digits is silently replaced with #2251ff (line 83).
show('missing color key {} -> fallback', {}, '#2251ff');
show('empty color "" -> fallback', { color: '' }, '#2251ff');
show('rgb(255, 0, 0) -> fallback (not parsed)', { color: 'rgb(255, 0, 0)' }, '#2251ff');
show('rgba(255, 0, 0, 0.5) alpha -> fallback (not parsed)', { color: 'rgba(255, 0, 0, 0.5)' }, '#2251ff');
show('hsl(0, 100%, 50%) -> fallback (not parsed)', { color: 'hsl(0, 100%, 50%)' }, '#2251ff');
show('named red -> fallback (not parsed)', { color: 'red' }, '#2251ff');

// --- Processor-level errors: #-prefixed (or bare 3-6 length) values that are
// not exactly 3 or 6 hex digits throw from hexToRgb (line 7). The picker UI
// (input type=color) only ever supplies #rrggbb, so ordinary use cannot
// reach these; they are recorded here for the guide's technical details.
showError('alpha 8-digit #ff000080', { color: '#ff000080' }, 'Enter a hex color like #2251ff.');
showError('alpha 4-digit #f008', { color: '#f008' }, 'Enter a hex color like #2251ff.');
showError('5-digit #12345', { color: '#12345' }, 'Enter a hex color like #2251ff.');
showError('non-hex #gg0000', { color: '#gg0000' }, 'Enter a hex color like #2251ff.');

// --- Rounding spot-checks stated in the guide ---
// HSL channels are Math.round(h*360), Math.round(s*100), Math.round(l*100):
// brand blue hue 227.23... -> 227, lightness 56.67... -> 57 (see rows above).
const brand = convert({ color: '#2251ff' });
console.log(`brand HSL row: ${brand.rows[4][1]} (hue/sat/light rounded to integers)`);
console.log(`brand CMYK row: ${brand.rows[5][1]} (each channel Math.round(...*100), k=Math.round(k*100))`);
const black = convert({ color: '#000000' });
console.log(`black CMYK row: ${black.rows[5][1]} (k=1 branch forces c=m=y=0)`);

console.log(failures ? `FAILURES: ${failures}` : 'ALL EXPECTED METAS MATCH');
process.exit(failures ? 1 : 0);
