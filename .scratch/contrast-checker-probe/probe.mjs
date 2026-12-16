// Plain-JS replication of the slug === 'contrast-checker' branch of
// src/tools/suite/design-extras.ts (hexToRgb, relativeLuminance,
// contrastRatio and the branch's meta/rows), including its exact constants:
//   linearise: v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
//   luminance: 0.2126*R + 0.7152*G + 0.0722*B
//   ratio: (light + 0.05) / (dark + 0.05), light/dark sorted by luminance
//   verdict: ratio >= min ? 'Pass' : 'Fail' on the UNROUNDED ratio
//   display: ratio.toFixed(2)
//   thresholds in rows: 4.5, 3, 7, 4.5, 3

function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) return s.split('').map((c) => parseInt(c + c, 16));
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  throw new Error('Enter a hex color like #2251ff.');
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

function processContrastChecker(values) {
  const fgHex = String(values.foreground || '#111827');
  const bgHex = String(values.background || '#ffffff');
  const ratio = contrastRatio(hexToRgb(fgHex), hexToRgb(bgHex));
  const verdict = (min) => (ratio >= min ? 'Pass' : 'Fail');
  const shown = `${ratio.toFixed(2)}:1`;
  return {
    meta: `Contrast ${shown} — AA normal text: ${verdict(4.5)}, AA large text: ${verdict(3)}`,
    raw: ratio,
    rows: [
      ['Check', 'Required', 'Result', 'Yours'],
      ['AA — normal text', '4.5:1', verdict(4.5), shown],
      ['AA — large text (24px+)', '3:1', verdict(3), shown],
      ['AAA — normal text', '7:1', verdict(7), shown],
      ['AAA — large text', '4.5:1', verdict(4.5), shown],
      ['Non-text UI components', '3:1', verdict(3), shown],
    ],
  };
}

const hexOf = ([r, g, b]) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;

const pairs = [
  ['starting values #111827 on #ffffff', '#111827', '#ffffff'],
  ['black on white #000000 on #ffffff', '#000000', '#ffffff'],
  ['white on black (swapped) #ffffff on #000000', '#ffffff', '#000000'],
  ['identical brand blue #2251ff on #2251ff', '#2251ff', '#2251ff'],
  ['brand blue on white #2251ff on #ffffff', '#2251ff', '#ffffff'],
  ['brand blue on black #2251ff on #000000', '#2251ff', '#000000'],
  ['gray below 4.5 on white #777777 on #ffffff', '#777777', '#ffffff'],
  ['gray above 4.5 on white #767676 on #ffffff', '#767676', '#ffffff'],
  ['display-rounds 4.50 on white #697b70 on #ffffff', '#697b70', '#ffffff'],
  ['gray near 3 on white #949494 on #ffffff', '#949494', '#ffffff'],
  ['gray near 3 on white #959595 on #ffffff', '#959595', '#ffffff'],
  ['gray near 7 on white #595959 on #ffffff', '#595959', '#ffffff'],
  ['gray near 7 on white #5a5a5a on #ffffff', '#5a5a5a', '#ffffff'],
  ['mid gray #808080 on #ffffff', '#808080', '#ffffff'],
  ['mid gray #808080 on #000000', '#808080', '#000000'],
  ['display-rounds 7.00 on white #455c6c on #ffffff', '#455c6c', '#ffffff'],
];

for (const [label, fg, bg] of pairs) {
  const out = processContrastChecker({ foreground: fg, background: bg });
  console.log(`${label}: raw=${out.raw} meta=${JSON.stringify(out.meta)}`);
  console.log(`  rows=${JSON.stringify(out.rows)}`);
}

// Fallbacks and processor-level refusals (picker supplies #rrggbb, so these
// are not reachable from the page controls; recorded as code defines them).
console.log('empty foreground/background ->', JSON.stringify(processContrastChecker({}).meta));
console.log(
  'empty strings ->',
  JSON.stringify(processContrastChecker({ foreground: '', background: '' }).meta),
);
for (const bad of ['#ff000080', '#f008', 'red', 'rgb(255, 0, 0)', '   ', '#gg0000']) {
  try {
    const out = processContrastChecker({ foreground: bad, background: '#ffffff' });
    console.log(`bad fg ${JSON.stringify(bad)}: meta=${JSON.stringify(out.meta)}`);
  } catch (err) {
    console.log(`bad fg ${JSON.stringify(bad)}: ERROR ${JSON.stringify(err.message)}`);
  }
}
for (const short of ['#f00', 'f00', 'FF0000', ' #2251ff ']) {
  const out = processContrastChecker({ foreground: short, background: '#ffffff' });
  console.log(`processor form ${JSON.stringify(short)} on white: meta=${JSON.stringify(out.meta)}`);
}

// Scan neighbourhood cubes around the grays whose ratio on white is near
// each coded threshold (3, 4.5, 7) for a colour whose two-decimal display
// reads exactly the threshold while the unrounded ratio is still below it
// (display-rounds-but-verdict-differs), plus the nearest gray each side.
function scanCube(center, half, threshold) {
  const hits = [];
  for (let r = center - half; r <= center + half; r += 1) {
    for (let g = center - half; g <= center + half; g += 1) {
      for (let b = center - half; b <= center + half; b += 1) {
        const ratio = contrastRatio([r, g, b], [255, 255, 255]);
        if (ratio < threshold && ratio.toFixed(2) === threshold.toFixed(2)) {
          hits.push(`${hexOf([r, g, b])} raw=${ratio} display=${ratio.toFixed(2)}:1`);
          if (hits.length >= 3) return hits;
        }
      }
    }
  }
  return hits;
}

console.log('--- display-rounds-but-below-threshold on white ---');
console.log('near 3:', scanCube(149, 20, 3));
console.log('near 4.5:', scanCube(118, 20, 4.5));
console.log('near 7:', scanCube(89, 20, 7));
console.log('gray steps near 3 on white:', [147, 148, 149, 150, 151].map((v) => {
  const hex = hexOf([v, v, v]);
  const ratio = contrastRatio([v, v, v], [255, 255, 255]);
  return `${hex} raw=${ratio.toFixed(4)} display=${ratio.toFixed(2)}:1`;
}).join(' | '));
console.log('gray steps near 7 on white:', [87, 88, 89, 90, 91].map((v) => {
  const hex = hexOf([v, v, v]);
  const ratio = contrastRatio([v, v, v], [255, 255, 255]);
  return `${hex} raw=${ratio.toFixed(4)} display=${ratio.toFixed(2)}:1`;
}).join(' | '));
