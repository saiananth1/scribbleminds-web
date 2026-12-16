import { readFile } from 'node:fs/promises';

// Extracts u24le/parseWebP/parseGif verbatim from the spec and runs fixture asserts,
// so the parser logic in tests/webp-to-gif-landing.spec.ts is exercised without a server.
const spec = await readFile(new URL('../../tests/webp-to-gif-landing.spec.ts', import.meta.url), 'utf8');
const start = spec.indexOf('function u24le');
const end = spec.indexOf('// This slug is a BrowserWorkflow');
if (start < 0 || end < 0) throw new Error('markers not found');
const code = spec.slice(start, end);
globalThis.expect = (v) => ({ toBe: (e) => { if (v !== e) throw new Error(`expect ${v} toBe ${e}`); } });
const ts = (await import('typescript')).default;
const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const factory = new Function(`${js}; return { u24le, parseWebP, parseGif };`);
const { parseWebP, parseGif } = factory();

const fx = new URL('../../tests/fixtures/examples/webp-to-gif/', import.meta.url);
const assertEq = (label, a, b) => {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${label}: ${sa} !== ${sb}`);
  console.log('OK', label, sa);
};
const animatedWebp = await readFile(new URL('animated.webp', fx));
const aw = parseWebP(animatedWebp);
assertEq('animated.webp chunks', aw.chunkTypes, ['VP8X', 'ANIM', 'ANMF', 'ANMF']);
assertEq('animated.webp flags', aw.vp8xFlags, 0x12);
assertEq('animated.webp loop', aw.animLoop, 3);
assertEq('animated.webp durations', aw.frames.map((f) => f.duration), [120, 240]);
assertEq('animated.webp dispose', aw.frames.map((f) => f.dispose), [0, 0]);
assertEq('animated.webp blend', aw.frames.map((f) => f.blend), [1, 0]);
assertEq('animated.webp subchunks', aw.frames.map((f) => f.subchunks), [['VP8L'], ['VP8L']]);

const staticWebp = await readFile(new URL('static.webp', fx));
assertEq('static.webp chunks', parseWebP(staticWebp).chunkTypes, ['VP8L']);

const animatedGif = await readFile(new URL('animated.gif', fx));
const ag = parseGif(animatedGif);
assertEq('animated.gif logical', [ag.logicalWidth, ag.logicalHeight, ag.gctEntries, ag.netscapeLoopRaw], [64, 32, 4, 2]);
assertEq('animated.gif frames', ag.frames, [
  { left: 0, top: 0, width: 64, height: 32, delayCs: 12, disposal: 1, transparentFlag: 1, transIndex: 0, lctEntries: 0 },
  { left: 0, top: 0, width: 64, height: 32, delayCs: 24, disposal: 1, transparentFlag: 0, transIndex: 0, lctEntries: 2 },
]);

const staticGif = await readFile(new URL('static.gif', fx));
const sg = parseGif(staticGif);
assertEq('static.gif netscape', sg.netscapeLoopRaw, null);
assertEq('static.gif frames', sg.frames, [
  { left: 0, top: 0, width: 64, height: 32, delayCs: 0, disposal: 0, transparentFlag: 1, transIndex: 0, lctEntries: 0 },
]);
console.log('parser check: all OK');
