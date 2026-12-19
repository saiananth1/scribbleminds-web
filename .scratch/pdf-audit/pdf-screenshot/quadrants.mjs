import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, rgb } from 'pdf-lib';
import sharp from 'sharp';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';
const fixDir = `${outDir}/fixtures`;
const dlDir = `${outDir}/downloads`;
await mkdir(fixDir, { recursive: true });
await mkdir(dlDir, { recursive: true });

// Quadrant page 200x100 (PDF y-up): bottom-left blue, bottom-right yellow, top-left red, top-right green.
async function makeQuadrants(rotate) {
  const doc = await PDFDocument.create();
  const p = doc.addPage([200, 100]);
  p.drawRectangle({ x: 0, y: 0, width: 100, height: 50, color: rgb(0, 0, 1) });     // bottom-left blue
  p.drawRectangle({ x: 100, y: 0, width: 100, height: 50, color: rgb(1, 1, 0) });   // bottom-right yellow
  p.drawRectangle({ x: 0, y: 50, width: 100, height: 50, color: rgb(1, 0, 0) });    // top-left red
  p.drawRectangle({ x: 100, y: 50, width: 100, height: 50, color: rgb(0, 1, 0) });  // top-right green
  if (rotate) p.setRotation({ type: 'degrees', angle: 90 });
  const path = `${fixDir}/quadrants${rotate ? '-rot90' : ''}.pdf`;
  await writeFile(path, await doc.save());
  return path;
}
const plainPath = await makeQuadrants(false);
const rotPath = await makeQuadrants(true);

const NAMED = { red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], yellow: [255, 255, 0], white: [255, 255, 255] };
async function sample(path, x, y) {
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
}
function near(actual, expected, tol = 24) {
  return actual.every((c, i) => Math.abs(c - expected[i]) <= tol);
}
function nameOf(rgbArr) {
  for (const [name, v] of Object.entries(NAMED)) if (near(rgbArr, v)) return name;
  return `rgb(${rgbArr.join(',')})`;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });

let fails = 0;
let seq = 0;
async function capture(file, values) {
  seq += 1;
  await page.setInputFiles('#wb-pdf-screenshot-file', file);
  const all = { page: 1, scale: 1, x: 0, y: 0, width: 100, height: 100, ...values };
  for (const [k, v] of Object.entries(all)) await page.fill(`#wb-pdf-screenshot-${k}`, String(v));
  await page.click('[data-wb-run]');
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const err = document.querySelector('[data-wb-error]');
    return (meta && !meta.hidden) || (err && !err.hidden);
  }, { timeout: 60000 });
  const meta = (await page.textContent('[data-wb-meta]'))?.trim();
  const err = await page.$eval('[data-wb-error]', (e) => (e.hidden ? '' : e.textContent.trim()));
  if (err) return { id: seq, values, error: err };
  const link = page.locator('[data-wb-actions] a[download]').first();
  const dlPromise = page.waitForEvent('download');
  await link.click();
  const dl = await dlPromise;
  const p = `${dlDir}/quad-${seq}-${dl.suggestedFilename()}`;
  await dl.saveAs(p);
  return { id: seq, values, meta, path: p };
}

const checks = [];
function check(label, actual, expectedName) {
  const ok = near(actual, NAMED[expectedName]);
  if (!ok) fails += 1;
  checks.push({ label, actual: nameOf(actual), raw: actual, expected: expectedName, ok });
}

// ---------- unrotated 200x100 @ scale 1 ----------
let c = await capture(plainPath, {});
check('plain full TL', await sample(c.path, 50, 25), 'red');
check('plain full TR', await sample(c.path, 150, 25), 'green');
check('plain full BL', await sample(c.path, 50, 75), 'blue');
check('plain full BR', await sample(c.path, 150, 75), 'yellow');
c = await capture(plainPath, { x: 0, y: 0, width: 50, height: 50 });
check('plain x0y0 c', await sample(c.path, 50, 25), 'red');
c = await capture(plainPath, { x: 50, y: 0, width: 50, height: 50 });
check('plain x50y0 c', await sample(c.path, 50, 25), 'green');
c = await capture(plainPath, { x: 0, y: 50, width: 50, height: 50 });
check('plain x0y50 c', await sample(c.path, 50, 25), 'blue');
c = await capture(plainPath, { x: 50, y: 50, width: 50, height: 50 });
check('plain x50y50 c', await sample(c.path, 50, 25), 'yellow');
c = await capture(plainPath, { x: 25, y: 25, width: 50, height: 50 });
check('plain frac TL', await sample(c.path, 25, 12), 'red');
check('plain frac TR', await sample(c.path, 75, 12), 'green');
check('plain frac BL', await sample(c.path, 25, 37), 'blue');
check('plain frac BR', await sample(c.path, 75, 37), 'yellow');
c = await capture(plainPath, { x: 0, y: 0, width: 25, height: 50 });
check('plain w25 c', await sample(c.path, 12, 25), 'red');

// ---------- rotated 90 (displayed 100x200) ----------
c = await capture(rotPath, {});
// full display 100x200: TL blue, TR red, BL yellow, BR green
check('rot full TL', await sample(c.path, 25, 50), 'blue');
check('rot full TR', await sample(c.path, 75, 50), 'red');
check('rot full BL', await sample(c.path, 25, 150), 'yellow');
check('rot full BR', await sample(c.path, 75, 150), 'green');
c = await capture(rotPath, { x: 0, y: 0, width: 50, height: 50 });
check('rot x0y0 c', await sample(c.path, 25, 50), 'blue');
c = await capture(rotPath, { x: 50, y: 0, width: 50, height: 50 });
check('rot x50y0 c', await sample(c.path, 25, 50), 'red');
c = await capture(rotPath, { x: 0, y: 50, width: 50, height: 50 });
check('rot x0y50 c', await sample(c.path, 25, 50), 'yellow');
c = await capture(rotPath, { x: 50, y: 50, width: 50, height: 50 });
check('rot x50y50 c', await sample(c.path, 25, 50), 'green');
c = await capture(rotPath, { x: 25, y: 25, width: 50, height: 50 });
check('rot frac TL', await sample(c.path, 12, 25), 'blue');
check('rot frac TR', await sample(c.path, 37, 25), 'red');
check('rot frac BL', await sample(c.path, 12, 75), 'yellow');
check('rot frac BR', await sample(c.path, 37, 75), 'green');

// ---------- dims sanity ----------
const dims = await sharp(`${dlDir}/quad-1-quadrants-page-1.png`).metadata();
checks.push({ label: 'plain full dims', actual: `${dims.width}x${dims.height}`, expected: '200x100', ok: dims.width === 200 && dims.height === 100 });

for (const ch of checks) console.log(`${ch.ok ? 'ok  ' : 'FAIL'} ${ch.label}: actual=${ch.actual} expected=${ch.expected}${ch.ok ? '' : ` raw=${ch.raw}`}`);
console.log(`\n${fails} failing checks of ${checks.length}; console logs:`, logs);
await browser.close();
