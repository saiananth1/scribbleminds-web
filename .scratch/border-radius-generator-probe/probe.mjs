// Plain-JS replication of the slug === 'border-radius-generator' branch of
// src/tools/suite/design-suite.ts (lines 46-58), with num() copied from the
// top of processDesignSuite (lines 8-11).
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function generate(values) {
  const tl = Math.max(0, Math.round(num(values, 'tl', 16)));
  const tr = Math.max(0, Math.round(num(values, 'tr', 16)));
  const br = Math.max(0, Math.round(num(values, 'br', 16)));
  const bl = Math.max(0, Math.round(num(values, 'bl', 16)));
  const css = `border-radius: ${tl}px ${tr}px ${br}px ${bl}px;`;
  return {
    corners: { tl, tr, br, bl },
    css,
    meta: css,
    text: css,
    format: 'code',
    swatchStyle: {
      background: '#2251ff',
      borderRadius: `${tl}px ${tr}px ${br}px ${bl}px`,
      height: '84px',
      width: '160px',
      margin: '8px auto',
    },
  };
}

// CSS shorthand collapsing (MDN / CSS Backgrounds 3): the four-value form
// tl tr br bl can be shortened when corners repeat diagonally:
//   all equal            -> 1 value
//   tl==br and tr==bl    -> 2 values (tl tr)
//   tr==bl               -> 3 values (tl tr br)
//   otherwise            -> 4 values
// This is only an equivalence check: the tool itself always writes 4 values.
function collapsed(c) {
  const px = (n) => `${n}px`;
  if (c.tl === c.tr && c.tr === c.br && c.br === c.bl) return `border-radius: ${px(c.tl)};`;
  if (c.tl === c.br && c.tr === c.bl) return `border-radius: ${px(c.tl)} ${px(c.tr)};`;
  if (c.tr === c.bl) return `border-radius: ${px(c.tl)} ${px(c.tr)} ${px(c.br)};`;
  return `border-radius: ${px(c.tl)} ${px(c.tr)} ${px(c.br)} ${px(c.bl)};`;
}

const cases = [
  { name: 'defaults (no values)', values: {} },
  { name: 'symmetric uniform 24', values: { tl: 24, tr: 24, br: 24, bl: 24 } },
  { name: 'symmetric diagonal pairs 20/8', values: { tl: 20, tr: 8, br: 20, bl: 8 } },
  { name: 'asymmetric 20 8 0 12', values: { tl: 20, tr: 8, br: 0, bl: 12 } },
  { name: 'top corners only 32 32 0 0', values: { tl: 32, tr: 32, br: 0, bl: 0 } },
  { name: 'zero corners all square', values: { tl: 0, tr: 0, br: 0, bl: 0 } },
  { name: 'negative clamped to zero', values: { tl: -5, tr: 10, br: -1, bl: 4 } },
  { name: 'fractional rounded', values: { tl: 16.6, tr: 8.4, br: 12.5, bl: 0.4 } },
  { name: 'non-numeric falls back to 16', values: { tl: 'oops', tr: 8 } },
  { name: 'large no upper clamp 999', values: { tl: 999, tr: 999, br: 999, bl: 999 } },
  { name: 'mixed string numbers', values: { tl: '10', tr: '20', br: '30', bl: '40' } },
];

for (const c of cases) {
  const out = generate(c.values);
  console.log(JSON.stringify({
    name: c.name,
    values: c.values,
    corners: out.corners,
    css: out.css,
    collapsedEquivalent: collapsed(out.corners),
    containsSlash: out.css.includes('/'),
    containsPercent: out.css.includes('%'),
    swatch: out.swatchStyle,
  }, null, 2));
}

// Elliptical check: CSS permits a slash form (horizontal / vertical radii),
// e.g. `border-radius: 40px 20px 40px 20px / 20px 40px 20px 40px;`, but this
// tool has no vertical-radius fields, no unit toggle and no link toggle, so
// no input can make it emit a slash or a %. Every case above confirms that.
console.log('slash emitted by any case:', cases.some((c) => generate(c.values).css.includes('/')));
console.log('percent emitted by any case:', cases.some((c) => generate(c.values).css.includes('%')));
