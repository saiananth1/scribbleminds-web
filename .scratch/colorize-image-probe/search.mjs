// Search for a readable alternate setting (round colour hex a user might pick,
// round strength) whose probe outputs sit far from .5 rounding boundaries,
// so a browser 8-bit blender plausibly lands on the same bytes.
const BLOCKS = [[255,0,0],[0,255,0],[0,0,255],[128,128,128],[0,0,0],[255,255,255]];
const lum = ([r,g,b]) => 0.3*r + 0.59*g + 0.11*b;
function clip(c) {
  const L = lum(c), n = Math.min(...c), x = Math.max(...c);
  let o = c;
  if (n < 0) o = o.map(v => L + ((v-L)*L)/(L-n));
  const L2 = lum(o), x2 = Math.max(...o);
  if (x2 > 255) o = o.map(v => L2 + ((v-L2)*(255-L2))/(x2-L2));
  return o;
}
function out(backdrop, tint, strength) {
  const a = strength/100, d = lum(backdrop) - lum(tint);
  const B = clip(tint.map(v => v+d));
  return backdrop.map((v,i) => a*B[i] + (1-a)*v);
}
function score(tint, strength) {
  let min = 1e9, worst = '';
  BLOCKS.forEach((b,bi) => {
    const o = out(b, tint, strength);
    o.forEach((v,ci) => {
      const dist = Math.abs((v - Math.floor(v)) - 0.5);
      if (dist < min) { min = dist; worst = `block${bi} ch${ci} v=${v.toFixed(4)}`; }
    });
  });
  return { min, worst };
}
const tints = [];
const vals = [0, 51, 85, 115, 128, 170, 204, 255];
for (const r of vals) for (const g of vals) for (const b of vals) {
  if (!r && !g && !b) continue; if (r===255&&g===255&&b===255) continue;
  tints.push([r,g,b]);
}
const strengths = [100, 90, 80, 75, 70, 60, 50, 45, 40];
const results = [];
for (const t of tints) for (const s of strengths) {
  // require gray block visibly tinted: spread of outputs > 60
  const gray = out([128,128,128], t, s);
  const spread = Math.max(...gray) - Math.min(...gray);
  if (spread < 60) continue;
  const { min, worst } = score(t, s);
  const hex = '#' + t.map(v=>v.toString(16).padStart(2,'0')).join('');
  results.push({ hex, tint: t, s, min, worst, gray: gray.map(v=>Math.round(v)) });
}
results.sort((a,b)=>b.min-a.min);
for (const r of results.slice(0,25)) console.log(`${r.hex} @${r.s} minMargin=${r.min.toFixed(3)} worst=${r.worst} grayOut=${r.gray}`);
console.log('...specific candidates...');
for (const [hex,s] of [['#ff7300',100],['#2251ff',45],['#2251ff',100],['#ff0000',100],['#00a040',100]]) {
  const t = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const sc = score(t,s); console.log(`${hex} @${s} min=${sc.min.toFixed(3)} ${sc.worst}`);
}
