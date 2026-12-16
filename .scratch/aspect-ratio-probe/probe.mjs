// Probe replicating src/tools/suite/calc-suite.ts aspect-ratio branch exactly:
//   const num = (k, fallback = 0) => { const v = Number(values[k]); return Number.isFinite(v) ? v : fallback; };
//   const w = Math.max(1, Math.round(num('width', 1920)));
//   const h = Math.max(1, Math.round(num('height', 1080)));
//   const d = gcd(w, h);
//   const rw = w / d; const rh = h / d;
//   meta = `${w} × ${h} → Ratio ${rw}:${rh}`
//   rows = Property/Value, Simplified Ratio, Decimal Ratio (w/h).toFixed(4),
//          Total Pixels `${(w*h).toLocaleString()} px (${((w*h)/1e6).toFixed(2)} MP)`,
//          720p equivalent width `${Math.round(720*(w/h))} × 720`,
//          1080p equivalent width `${Math.round(1080*(w/h))} × 1080`
// gcd (same file):
//   let x = Math.abs(Math.trunc(a)); let y = Math.abs(Math.trunc(b));
//   while (y !== 0) [x, y] = [y, x % y]; return x || 1;
// There is no throw in the aspect-ratio branch.

function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function aspectRatio(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const w = Math.max(1, Math.round(num('width', 1920)));
  const h = Math.max(1, Math.round(num('height', 1080)));
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  return {
    meta: `${w} × ${h} → Ratio ${rw}:${rh}`,
    rows: [
      ['Property', 'Value'],
      ['Simplified Ratio', `${rw}:${rh}`],
      ['Decimal Ratio', (w / h).toFixed(4)],
      ['Total Pixels', `${(w * h).toLocaleString()} px (${((w * h) / 1e6).toFixed(2)} MP)`],
      ['720p equivalent width', `${Math.round(720 * (w / h))} × 720`],
      ['1080p equivalent width', `${Math.round(1080 * (w / h))} × 1080`],
    ],
    gcd: d,
    w,
    h,
  };
}

const cases = [
  ['defaults 1920x1080', { width: 1920, height: 1080 }],
  ['1200x800', { width: 1200, height: 800 }],
  ['odd 1366x768 (looks 16:9, exact gcd 2)', { width: 1366, height: 768 }],
  ['2560x1440', { width: 2560, height: 1440 }],
  ['1024x768', { width: 1024, height: 768 }],
  ['portrait 1080x1920', { width: 1080, height: 1920 }],
  ['square 1000x1000', { width: 1000, height: 1000 }],
  ['3440x1440', { width: 3440, height: 1440 }],
  ['800x600', { width: 800, height: 600 }],
  ['decimal inputs 1920.4x1080.6 -> rounds 1920x1081', { width: 1920.4, height: 1080.6 }],
  ['decimal .5 up 1200.5x800.4 -> 1201x800', { width: 1200.5, height: 800.4 }],
  ['zero width 0x1080 -> clamp 1x1080', { width: 0, height: 1080 }],
  ['negative both -50x-80 -> clamp 1x1', { width: -50, height: -80 }],
  ['empty strings -> Number("")=0 -> clamp 1x1', { width: '', height: '' }],
  ['empty width only ""x800 -> 1x800', { width: '', height: 800 }],
  ['non-finite fallback abc/x -> defaults 1920x1080', { width: 'abc', height: 'x' }],
  ['fraction below .5 1199.4x799.6 -> 1199x800', { width: 1199.4, height: 799.6 }],
];

for (const [name, values] of cases) {
  const r = aspectRatio(values);
  console.log(`\n=== ${name} ===`);
  console.log(`gcd: ${r.gcd}  w: ${r.w}  h: ${r.h}`);
  console.log('meta:', r.meta);
  console.log('rows:', JSON.stringify(r.rows));
}
