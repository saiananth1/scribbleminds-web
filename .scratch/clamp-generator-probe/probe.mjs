// Plain-JS replication of the clamp-generator branch in
// src/tools/suite/design-suite.ts (lines 96-107), with the field
// defaults from src/tools/suite/registry.ts (lines 1647-1653):
//   minSize 18 (field min 8), maxSize 48 (field min 8),
//   minViewport 360 (field min 200), maxViewport 1280 (field min 320)
// Equivalence: this function copies the processor arithmetic and string
// assembly verbatim (num helper, viewport-order throw, slope, intercept,
// clampVal with toFixed(3)/toFixed(4), css, meta). The only context not
// replicated is workbench rendering, which is Playwright's job.

function clampGen(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const minPx = num('minSize', 18);
  const maxPx = num('maxSize', 48);
  const minVw = num('minViewport', 360);
  const maxVw = num('maxViewport', 1280);
  if (maxVw <= minVw) throw new Error('Max viewport width must be greater than min viewport width.');
  const slope = (maxPx - minPx) / (maxVw - minVw);
  const intercept = minPx - slope * minVw;
  const clampVal = `clamp(${(minPx / 16).toFixed(3)}rem, ${(intercept / 16).toFixed(4)}rem + ${(slope * 100).toFixed(4)}vw, ${(maxPx / 16).toFixed(3)}rem)`;
  const css = `font-size: ${clampVal};`;
  return { meta: `${minPx}px → ${maxPx}px across ${minVw}px–${maxVw}px`, text: css, clampVal, slope, intercept, css, minPx, maxPx, minVw, maxVw };
}

const cases = [
  { name: 'defaults', values: { minSize: 18, maxSize: 48, minViewport: 360, maxViewport: 1280 } },
  { name: 'recorded-live-20-64-375-1440', values: { minSize: 20, maxSize: 64, minViewport: 375, maxViewport: 1440 } },
  { name: 'small-range-16-24-320-1280', values: { minSize: 16, maxSize: 24, minViewport: 320, maxViewport: 1280 } },
  { name: 'equal-sizes-min-eq-max', values: { minSize: 24, maxSize: 24, minViewport: 360, maxViewport: 1280 } },
  { name: 'reversed-sizes-48-18', values: { minSize: 48, maxSize: 18, minViewport: 360, maxViewport: 1280 } },
  { name: 'zero-intercept-16-64-320-1280', values: { minSize: 16, maxSize: 64, minViewport: 320, maxViewport: 1280 } },
  { name: 'negative-intercept-16-80-360-1280', values: { minSize: 16, maxSize: 80, minViewport: 360, maxViewport: 1280 } },
  { name: 'fractional-18.5-32.25', values: { minSize: 18.5, maxSize: 32.25, minViewport: 360, maxViewport: 1280 } },
  { name: 'below-field-min-4-12-100-900', values: { minSize: 4, maxSize: 12, minViewport: 100, maxViewport: 900 } },
];

const out = cases.map((c) => {
  const r = clampGen(c.values);
  return { name: c.name, values: c.values, meta: r.meta, text: r.text, clampVal: r.clampVal, slope: r.slope, intercept: r.intercept, slope100Fixed: (r.slope * 100).toFixed(4), interceptRemFixed: (r.intercept / 16).toFixed(4) };
});
console.log(JSON.stringify(out, null, 2));

console.log('\n--- errors / edges ---');
for (const [name, values] of [
  ['reversed-viewports', { minSize: 18, maxSize: 48, minViewport: 1280, maxViewport: 360 }],
  ['equal-viewports', { minSize: 18, maxSize: 48, minViewport: 800, maxViewport: 800 }],
]) {
  try { console.log(name, clampGen(values)); } catch (e) { console.log(name, 'THROWS:', e.message); }
}
console.log('non-finite fallbacks (x/undefined):', JSON.stringify(clampGen({ minSize: 'x', maxSize: undefined, minViewport: 'x', maxViewport: undefined })));
console.log('empty-string minSize (Number("")=0):', JSON.stringify(clampGen({ minSize: '', maxSize: 48, minViewport: 360, maxViewport: 1280 })));
console.log('no upper clamp maxSize 500:', clampGen({ minSize: 18, maxSize: 500, minViewport: 360, maxViewport: 1280 }).text);
console.log('recorded live check 20/64/375/1440 === clamp(1.250rem, 0.2817rem + 4.1315vw, 4.000rem):',
  clampGen({ minSize: 20, maxSize: 64, minViewport: 375, maxViewport: 1440 }).clampVal === 'clamp(1.250rem, 0.2817rem + 4.1315vw, 4.000rem)');
// Endpoint check with unrounded arithmetic (defaults)
{
  const r = clampGen({ minSize: 18, maxSize: 48, minViewport: 360, maxViewport: 1280 });
  const at = (vw) => r.intercept + r.slope * vw;
  console.log('defaults endpoints unrounded: at360=', at(360), 'at1280=', at(1280), 'mid820=', at(820));
}
