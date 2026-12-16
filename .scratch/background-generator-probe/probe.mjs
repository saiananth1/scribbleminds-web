// Probe for src/tools/definitions/background-generator/landing.astro
// Replicates the arithmetic in src/tools/suite/images-extras.ts (background-generator
// branch, lines ~382-464) and src/tools/suite/registry.ts line 3880 defaults.
// The branch does NOT emit CSS text: it draws on a canvas and returns one PNG download.
// Formatting copied from code: meta `Generated ${width} × ${height} background.`,
// filename `background-${width}x${height}.png`.

function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  return [5, 28, 44];
}

function describe(label, values) {
  const width = Math.max(64, Math.min(3840, Math.round(num(values, 'width', 1920))));
  const height = Math.max(64, Math.min(3840, Math.round(num(values, 'height', 1080))));
  const c1 = String(values.color || '#2251ff');
  const c2 = String(values.color2 || '#00a9f4');
  const kind = String(values.style || 'linear');
  let geometry;
  if (kind === 'noise') {
    const base = hexToRgb(c1);
    geometry = {
      kind,
      baseRgb: base,
      note: 'per pixel: base + (Math.random()*64-32) per channel, clamped 0..255; color2 and angle unused',
      channelRanges: base.map((v) => [Math.max(0, v - 32), Math.min(255, v + 32)]),
    };
  } else if (kind === 'radial') {
    geometry = {
      kind,
      centre: [width / 2, height / 2],
      radius: Math.max(width, height) * 0.7,
      stops: [[0, c1], [1, c2]],
      note: 'angle unused',
    };
  } else {
    const angle = Math.round(num(values, 'angle', 135));
    geometry = {
      kind: 'linear (else branch for any non-radial/non-noise)',
      angleDegRounded: angle,
      start: [0, 0],
      end: [width * Math.cos((angle * Math.PI) / 180), height * Math.sin((angle * Math.PI) / 180)],
      stops: [[0, c1], [1, c2]],
    };
  }
  const out = {
    label,
    input: values,
    width, height,
    meta: `Generated ${width} × ${height} background.`,
    filename: `background-${width}x${height}.png`,
    geometry,
  };
  console.log(JSON.stringify(out, null, 2));
  return out;
}

// 1. Defaults from registry line 3880
describe('default', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 1920, height: 1080, angle: 135 });
// 2. Custom radial (same inputs as .scratch/tooltests/background-generator.mjs)
describe('custom radial 800x600', { style: 'radial', color: '#ff6a00', color2: '#ee0979', width: 800, height: 600, angle: 45 });
// 3. Custom linear angle 45 (angle actually used)
describe('custom linear 800x600 angle45', { style: 'linear', color: '#ff6a00', color2: '#ee0979', width: 800, height: 600, angle: 45 });
// 4. Custom linear angle 0 (endpoint due right) and 90 (due down in canvas coords)
describe('linear angle0', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 800, height: 600, angle: 0 });
describe('linear angle90', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 800, height: 600, angle: 90 });
// 5. Angle rounding: 45.6 -> 46, 44.4 -> 44 (Math.round, no clamp)
describe('linear angle45.6', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 800, height: 600, angle: 45.6 });
describe('linear angle44.4', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 800, height: 600, angle: 44.4 });
// 6. Size rounding + clamping to 64..3840
describe('clamp low/high', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 10, height: 9999, angle: 135 });
describe('clamp high/low + fractional rounding', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 5000.4, height: 63.6, angle: 135 });
describe('width rounding 800.5', { style: 'linear', color: '#2251ff', color2: '#00a9f4', width: 800.5, height: 600.4, angle: 135 });
// 7. Non-finite fallback (num fallback)
describe('non-finite width/height/angle', { style: 'linear', color: '', color2: '', width: 'x', height: 'x', angle: 'x' });
// 8. Noise base ranges
describe('noise default colour', { style: 'noise', color: '#2251ff', color2: '#00a9f4', width: 800, height: 600, angle: 135 });
describe('noise invalid hex fallback', { style: 'noise', color: 'nothex', color2: '#00a9f4', width: 800, height: 600, angle: 135 });
// makeCanvas 40-megapixel guard vs the 3840 clamp (both dimensions at max):
console.log(JSON.stringify({ maxClampedPixels: 3840 * 3840, canvasLimit: 40_000_000, exceeds: 3840 * 3840 > 40_000_000 }));
