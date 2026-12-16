// Probe for src/tools/definitions/text-favicon/landing.astro
// Replicates the text-favicon branch in src/tools/suite/images-extras.ts
// (lines 466-489) and the registry defaults (src/tools/suite/registry.ts:3869;
// makeJellyTool leaves liveRun unset, so line 118 defaults it to true).
// Glyph rendering itself is engine-defined (canvas fillText with the named
// font stack), so this probe asserts only geometry: canvas sizes, the
// full-canvas background fill that determines the corner pixels, the
// font-size formula, text normalisation, and filename/meta logic.
// Formatting copied from code:
//   text: String(values.text || 'S').trim().slice(0, 2) || 'S'
//   font: `700 ${Math.round(size * (text.length > 1 ? 0.5 : 0.62))}px Inter, sans-serif`
//   meta: `Favicon for “${text}” (multi-size .ico + 64px PNG).`
//   downloads: favicon.ico (16/32/48 PNG entries) + favicon-64.png (64x64)

const ICO_SIZES = [16, 32, 48];
const PNG_SIZE = 64;

function normalizeText(input) {
  return String(input || 'S').trim().slice(0, 2) || 'S';
}

function fontPx(text, size) {
  return Math.round(size * (text.length > 1 ? 0.5 : 0.62));
}

function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(s)) throw new Error(`probe expects a 6-digit hex colour, got ${hex}`);
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

// The branch fills fillRect(0, 0, size, size) with the background before any
// text is drawn, centred, so the four corner pixels are background coloured.
function cornerCovered(x, y, size) {
  return x >= 0 && x < size && y >= 0 && y < size;
}

function describe(label, values, expected) {
  const text = normalizeText(values.text);
  const bg = String(values.background || '#2251ff');
  const fg = String(values.foreground || '#ffffff');
  const sizes = [...ICO_SIZES, PNG_SIZE];
  const fontPxBySize = Object.fromEntries(sizes.map((size) => [size, fontPx(text, size)]));
  const drawPlan = sizes.map((size) => ({
    size,
    bgFillRect: [0, 0, size, size],
    font: `700 ${fontPx(text, size)}px Inter, sans-serif`,
    fontPx: fontPx(text, size),
    textAlign: 'center',
    textBaseline: 'middle',
    fillText: [text, size / 2, size / 2 + size * 0.03],
    corners: [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]].map(([x, y]) => ({
      at: [x, y],
      coveredByBgFill: cornerCovered(x, y, size),
      rgb: hexToRgb(bg),
    })),
  }));
  const out = {
    label,
    input: values,
    normalizedText: text,
    codeUnitLength: text.length,
    background: bg,
    foreground: fg,
    backgroundRgb: hexToRgb(bg),
    foregroundRgb: hexToRgb(fg),
    fontPxBySize,
    drawPlan,
    png64: { width: PNG_SIZE, height: PNG_SIZE, filename: 'favicon-64.png' },
    ico: { filename: 'favicon.ico', sizes: ICO_SIZES },
    meta: `Favicon for “${text}” (multi-size .ico + 64px PNG).`,
  };

  // Assertions against independently computed expectations.
  const fail = (msg) => { throw new Error(`${label}: ${msg}`); };
  if (text !== expected.normalizedText) fail(`normalized ${JSON.stringify(text)} != ${JSON.stringify(expected.normalizedText)}`);
  if (text.length !== expected.codeUnitLength) fail(`length ${text.length} != ${expected.codeUnitLength}`);
  if (fontPx(text, PNG_SIZE) !== expected.fontPx64) fail(`fontPx64 ${fontPx(text, PNG_SIZE)} != ${expected.fontPx64}`);
  for (const plan of drawPlan) {
    if (plan.bgFillRect[2] !== plan.size || plan.bgFillRect[3] !== plan.size) fail('bg fill is not the full canvas');
    for (const corner of plan.corners) if (!corner.coveredByBgFill) fail(`corner ${corner.at} outside bg fill`);
    const [, cx, cy] = plan.fillText;
    if (Math.abs(cx - plan.size / 2) > 1e-9) fail('fillText x is not centred');
    if (Math.abs(cy - (plan.size / 2 + plan.size * 0.03)) > 1e-9) fail('fillText y formula mismatch');
  }
  console.log(JSON.stringify(out, null, 2));
  return out;
}

// Length 1 (default S on #2251ff / #ffffff): 0.62 factor -> 40px at 64.
describe('default S', { text: 'S', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: 'S', codeUnitLength: 1, fontPx64: 40 });
// Length 2 (custom Hi): 0.5 factor -> 32px at 64.
describe('custom Hi', { text: 'Hi', background: '#0f172a', foreground: '#facc15' },
  { normalizedText: 'Hi', codeUnitLength: 2, fontPx64: 32 });
// Empty text: fallback 'S', length 1 -> 40px at 64.
describe('empty text', { text: '', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: 'S', codeUnitLength: 1, fontPx64: 40 });
// Whitespace only trims to empty, then falls back the same way.
describe('whitespace text', { text: '   ', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: 'S', codeUnitLength: 1, fontPx64: 40 });
// Length 4 input: slice(0, 2) keeps 'AB', length 2 -> 32px at 64.
describe('four characters ABCD', { text: 'ABCD', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: 'AB', codeUnitLength: 2, fontPx64: 32 });
// Slice is by UTF-16 code unit, not grapheme: one astral emoji has length 2,
// so it takes the 0.5 factor (32px at 64), same fillText path as a letter.
describe('single emoji', { text: '🚀', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: '🚀', codeUnitLength: 2, fontPx64: 32 });
// Surrounding spaces are trimmed before the slice.
describe('padded A', { text: '  A  ', background: '#2251ff', foreground: '#ffffff' },
  { normalizedText: 'A', codeUnitLength: 1, fontPx64: 40 });
