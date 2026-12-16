// Plain-JS replication of src/tools/suite/design-suite.ts dpi-calculator branch
// (and registry defaults in src/tools/suite/registry.ts).
// num(k, fallback): Number(values[k]) if finite else fallback.
// widthPx = max(1, num('width',3000)); heightPx = max(1, num('height',2000));
// dpi = max(1, num('dpi',300)); wIn=widthPx/dpi; hIn=heightPx/dpi;
// cm from unrounded wIn*2.54, mm from unrounded wIn*25.4.
function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function dpiCalc(values) {
  const widthPx = Math.max(1, num(values, 'width', 3000));
  const heightPx = Math.max(1, num(values, 'height', 2000));
  const dpi = Math.max(1, num(values, 'dpi', 300));
  const wIn = widthPx / dpi;
  const hIn = heightPx / dpi;
  return {
    inputs: { widthPx, heightPx, dpi },
    meta: `${wIn.toFixed(2)}" × ${hIn.toFixed(2)}" @ ${dpi} DPI`,
    rows: [
      ['Metric', 'Value'],
      ['Print Size (Inches)', `${wIn.toFixed(2)} in × ${hIn.toFixed(2)} in`],
      ['Print Size (cm)', `${(wIn * 2.54).toFixed(2)} cm × ${(hIn * 2.54).toFixed(2)} cm`],
      ['Print Size (mm)', `${(wIn * 25.4).toFixed(1)} mm × ${(hIn * 25.4).toFixed(1)} mm`],
    ],
  };
}

const cases = [
  ['defaults unchanged', { width: '3000', height: '2000', dpi: '300' }],
  ['A4 pixel count @300', { width: '2480', height: '3508', dpi: '300' }],
  ['same pixels @150 (halved dpi doubles inches)', { width: '2480', height: '3508', dpi: '150' }],
  ['exact cm/mm case 1800x1200@150', { width: '1800', height: '1200', dpi: '150' }],
  ['exact inches 3000x2000@150', { width: '3000', height: '2000', dpi: '150' }],
  ['rounding edge: 1000x999@300', { width: '1000', height: '999', dpi: '300' }],
  ['rounding edge: 2481x3508@300 (cm from unrounded inches)', { width: '2481', height: '3508', dpi: '300' }],
  ['tiny: 1x1@300 (0.00 in display)', { width: '1', height: '1', dpi: '300' }],
  ['tiny: 1x1@1', { width: '1', height: '1', dpi: '1' }],
  ['all empty -> floor 1/1/1', { width: '', height: '', dpi: '' }],
  ['all zero -> floor 1/1/1', { width: '0', height: '0', dpi: '0' }],
  ['all negative -> floor 1/1/1', { width: '-500', height: '-12', dpi: '-72' }],
  ['mixed zero width', { width: '0', height: '2000', dpi: '300' }],
  ['mixed zero dpi', { width: '3000', height: '2000', dpi: '0' }],
  ['fractional pixels/dpi 1000.5x999.4@299.5', { width: '1000.5', height: '999.4', dpi: '299.5' }],
  ['fractional dpi 3000x2000@300.5', { width: '3000', height: '2000', dpi: '300.5' }],
  ['non-numeric -> defaults fallback', { width: 'abc', height: 'xyz', dpi: 'no' }],
  ['missing keys -> defaults', {}],
  ['5x4 photo @300', { width: '1500', height: '1200', dpi: '300' }],
  ['600x900 @150 = 4x6 in', { width: '600', height: '900', dpi: '150' }],
];

for (const [name, values] of cases) {
  const r = dpiCalc(values);
  console.log(`\n=== ${name} === values=${JSON.stringify(values)}`);
  console.log(`floored inputs: width=${r.inputs.widthPx} height=${r.inputs.heightPx} dpi=${r.inputs.dpi}`);
  console.log(`meta: ${r.meta}`);
  for (const row of r.rows.slice(1)) console.log(`${row[0]}: ${row[1]}`);
}

// Search for cases where cm/mm derived from the *rounded* inch display
// would differ by 0.01cm / 0.1mm from the code's unrounded derivation.
console.log('\n=== rounded-inches vs unrounded derivation differences (search) ===');
let found = 0;
for (let w = 1; w <= 4000 && found < 12; w += 1) {
  for (const dpi of [300, 150, 96, 72]) {
    const wIn = w / dpi;
    const roundedIn = Number(wIn.toFixed(2));
    const cmDirect = (wIn * 2.54).toFixed(2);
    const cmViaRounded = (roundedIn * 2.54).toFixed(2);
    const mmDirect = (wIn * 25.4).toFixed(1);
    const mmViaRounded = (roundedIn * 25.4).toFixed(1);
    if (cmDirect !== cmViaRounded || mmDirect !== mmViaRounded) {
      console.log(`w=${w} dpi=${dpi} wIn=${wIn} inDisp=${wIn.toFixed(2)} cmDirect=${cmDirect} cmViaRounded=${cmViaRounded} mmDirect=${mmDirect} mmViaRounded=${mmViaRounded}`);
      found++;
      break;
    }
  }
}
