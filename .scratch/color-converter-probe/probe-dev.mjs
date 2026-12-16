// Plain-JS replication of the slug === 'color-converter' branch of
// src/tools/suite/dev-suite.ts (parseHexRgb, rgbToHsl, relativeLuminance
// and the rows it returns), including its exact constants:
//   linearise: v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
//   luminance: 0.2126*R + 0.7152*G + 0.0722*B
//   vs white: 1.05 / (lum + 0.05);  vs black: (lum + 0.05) / 0.05
//   label: ratio >= 4.5 ? 'WCAG AA Pass' : 'Fail AA' (unrounded ratio)
//   display: ratio.toFixed(2)
// This is the developer-suite 'color-converter' tool (single text field),
// not the design-suite 'color' picker branch in design-extras.ts.

function parseHexRgb(raw) {
  const s = raw.trim();
  const hex3 = /^#?([0-9a-f]{3})$/i.exec(s);
  if (hex3) {
    const [r, g, b] = hex3[1].split('').map((c) => parseInt(c + c, 16));
    return [r, g, b];
  }
  const hex6 = /^#?([0-9a-f]{6})$/i.exec(s);
  if (hex6) {
    return [parseInt(hex6[1].slice(0, 2), 16), parseInt(hex6[1].slice(2, 4), 16), parseInt(hex6[1].slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])].map((v) => Math.max(0, Math.min(255, v)));
  }
  throw new Error('Enter a valid HEX (#2251ff) or rgb(r, g, b) color.');
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function relativeLuminance([r, g, b]) {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function processColorConverter(input) {
  const [r, g, b] = parseHexRgb(input || '#2251ff');
  const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  const [h, s, l] = rgbToHsl(r, g, b);
  const lum = relativeLuminance([r, g, b]);
  const contrastWhite = 1.05 / (lum + 0.05);
  const contrastBlack = (lum + 0.05) / 0.05;
  return {
    meta: `${hex.toUpperCase()} · rgb(${r}, ${g}, ${b})`,
    lum,
    contrastWhite,
    contrastBlack,
    rows: [
      ['Format', 'Value'],
      ['HEX', hex.toUpperCase()],
      ['RGB', `rgb(${r}, ${g}, ${b})`],
      ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
      ['Contrast vs #FFFFFF', `${contrastWhite.toFixed(2)}:1 (${contrastWhite >= 4.5 ? 'WCAG AA Pass' : 'Fail AA'})`],
      ['Contrast vs #000000', `${contrastBlack.toFixed(2)}:1 (${contrastBlack >= 4.5 ? 'WCAG AA Pass' : 'Fail AA'})`],
    ],
  };
}

const cases = [
  ['starting value #2251ff (brand blue)', '#2251ff'],
  ['black #000000 (vs white 21:1, vs black 1:1 identical)', '#000000'],
  ['white #ffffff (vs white 1:1 identical, vs black 21:1)', '#ffffff'],
  ['below-4.5 gray #777777', '#777777'],
  ['just-above darkening #767676', '#767676'],
  ['gray #808080', '#808080'],
  ['pure red #ff0000', '#ff0000'],
  ['boundary display #697B70 (4.50:1 display, Fail AA unrounded)', '#697B70'],
  ['empty string "" (branch fallback)', ''],
  ['spaces only "   "', '   '],
  ['3-digit #f00 (digit-doubled)', '#f00'],
  ['bare ff0000 (no #)', 'ff0000'],
  ['uppercase #2251FF', '#2251FF'],
  ['rgb(34, 81, 255) text', 'rgb(34, 81, 255)'],
  ['rgba(255, 0, 0, 0.5) text (alpha ignored by regex)', 'rgba(255, 0, 0, 0.5)'],
  ['rgb clamped rgb(300, 999, 255)', 'rgb(300, 999, 255)'],
  ['hsl(227, 100%, 57%) text (not parsed)', 'hsl(227, 100%, 57%)'],
  ['named red (not parsed)', 'red'],
  ['8-digit #ff000080', '#ff000080'],
  ['rgb percentages rgb(100%, 0%, 0%)', 'rgb(100%, 0%, 0%)'],
  ['incomplete rgb(255, 0)', 'rgb(255, 0)'],
];

for (const [label, input] of cases) {
  try {
    const out = processColorConverter(input);
    console.log(`${label}: meta=${JSON.stringify(out.meta)} lum=${out.lum}`);
    console.log(`  contrastWhite(raw)=${out.contrastWhite} contrastBlack(raw)=${out.contrastBlack}`);
    console.log(`  rows=${JSON.stringify(out.rows)}`);
  } catch (err) {
    console.log(`${label}: ERROR ${JSON.stringify(err.message)}`);
  }
}

// Focused scan near the 4.5-on-white boundary for a colour whose two-decimal
// display reads 4.50:1 while the unrounded comparison still labels it. The
// scan range is neighbours of the #767676 grey step.
console.log('--- boundary scan (display 4.50:1 but unrounded < 4.5 on white) ---');
let found = 0;
for (let r = 105; r <= 130 && found < 5; r += 1) {
  for (let g = 105; g <= 130 && found < 5; g += 1) {
    for (let b = 105; b <= 130 && found < 5; b += 1) {
      const lum = relativeLuminance([r, g, b]);
      const cw = 1.05 / (lum + 0.05);
      if (cw < 4.5 && cw.toFixed(2) === '4.50') {
        const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
        console.log(`${hex.toUpperCase()} raw=${cw} display=${cw.toFixed(2)}:1 label=Fail AA`);
        found += 1;
      }
    }
  }
}
if (!found) console.log('(none in scanned neighbour range)');
