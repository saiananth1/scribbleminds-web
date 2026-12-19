import { chromium } from 'playwright';
import fs from 'node:fs';
import { PDFDocument, decodePDFRawStream, PDFArray } from 'pdf-lib';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`CONSOLE: ${m.text()}`); });
page.on('requestfailed', (r) => logs.push(`REQFAIL: ${r.url()} ${r.failure()?.errorText}`));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`);
}
const positionText = async () => (await page.locator('[data-edit-position]').textContent())?.trim() ?? '';
function pctFromLabel(label, key) {
  const m = label.match(new RegExp(`${key} (\\d+)%`));
  return m ? Number(m[1]) : NaN;
}
async function gotoSheet(index) {
  await page.locator('.edit-sheet').nth(index).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
}
async function clickOverlay(fx, fy) {
  const box = await page.locator('[data-overlay]').boundingBox();
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await page.waitForTimeout(200);
}

await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${FIX}/rotated.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(700);

const expected = [
  { rot: 0, w: 612, h: 792 },
  { rot: 90, w: 792, h: 612 },
  { rot: 180, w: 612, h: 792 },
  { rot: 270, w: 792, h: 612 },
];
const placed = [];
for (let i = 0; i < 4; i++) {
  await gotoSheet(i);
  const sheet = page.locator('.edit-sheet').nth(i);
  const ratio = await sheet.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.width / r.height;
  });
  const exp = expected[i];
  check(`P${i + 1} preview aspect for /Rotate ${exp.rot}`, Math.abs(ratio - exp.w / exp.h) < 0.04, `got=${ratio.toFixed(3)} expected=${(exp.w / exp.h).toFixed(3)}`);

  await page.fill('[data-text]', `Rot page ${i + 1}`);
  await clickOverlay(0.3, 0.25);
  const pos = await positionText();
  check(`P${i + 1} text placed on rotated page`, new RegExp(`page ${i + 1} of 4`).test(pos), pos);
  let fracs = { left: 0.3, top: 0.25 };
  if (i === 1) {
    // drag on the rotated page and confirm the announced fraction follows the pointer
    const node = page.locator('[data-overlay] .edit-object').first();
    const b = await node.boundingBox();
    const ob = await page.locator('[data-overlay]').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2 + 40, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const moved = await positionText();
    fracs = { left: 0.3 + 80 / ob.width, top: 0.25 + 40 / ob.height };
    check('P2 drag on rotated page updates position', Math.abs(pctFromLabel(moved, 'left') / 100 - fracs.left) < 0.03 && Math.abs(pctFromLabel(moved, 'top') / 100 - fracs.top) < 0.03, `${moved} expected≈${(fracs.left * 100).toFixed(0)}%,${(fracs.top * 100).toFixed(0)}%`);
  }
  placed.push({ page: i, ...fracs, visualW: exp.w, visualH: exp.h, rot: exp.rot });
}
await page.screenshot({ path: `${OUT}/rotated-workspace.png` });

await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 30000 });
const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
await page.locator('[data-download]').click();
const download = await downloadPromise;
const savedPath = `${OUT}/rotated-edited.pdf`;
await download.saveAs(savedPath);
check('R1 rotated PDF saved', fs.existsSync(savedPath) && fs.statSync(savedPath).size > 0, `${download.suggestedFilename()} ${fs.statSync(savedPath).size} bytes`);

// verify content streams
const doc = await PDFDocument.load(fs.readFileSync(savedPath));
check('V0 page count preserved', doc.getPageCount() === 4, `pages=${doc.getPageCount()}`);
function pageContent(doc, index) {
  const page = doc.getPage(index);
  const contents = page.node.Contents();
  const chunks = [];
  const visit = (ref) => {
    const obj = doc.context.lookup(ref);
    if (obj instanceof PDFArray) { for (let i = 0; i < obj.size(); i++) visit(obj.get(i)); }
    else if (obj) chunks.push(Buffer.from(decodePDFRawStream(obj).decode()));
  };
  if (contents) visit(contents);
  return Buffer.concat(chunks).toString('latin1');
}
const matrices = { 0: '1 0 0 1 0 0 cm', 90: '0 1 -1 0 612 0 cm', 180: '-1 0 0 -1 612 792 cm', 270: '0 -1 1 0 0 792 cm' };
for (const item of placed) {
  const c = pageContent(doc, item.page);
  check(`V${item.page + 1}a rotation matrix for /Rotate ${item.rot}`, c.includes(matrices[item.rot]), `expected "${matrices[item.rot]}"`);
  const noteToken = c.search(new RegExp(`\\(Rot page ${item.page + 1}\\)|${Buffer.from(`Rot page ${item.page + 1}`).toString('hex')}`, 'i'));
  let tm = null;
  if (noteToken > 0) {
    const before = c.slice(0, noteToken);
    const tms = [...before.matchAll(/([-\d.]+) ([-\d.]+) Tm/g)];
    const last = tms[tms.length - 1];
    if (last) tm = { x: Number(last[1]), y: Number(last[2]) };
  }
  const size = 18;
  const expectedX = item.left * item.visualW + size * 0.1;
  const expectedY = item.visualH - item.top * item.visualH - size;
  const ok = tm && Math.abs(tm.x - expectedX) < 6 && Math.abs(tm.y - expectedY) < 6;
  check(`V${item.page + 1}b text at expected visual position`, ok, `got=${JSON.stringify(tm)} expected≈${JSON.stringify({ x: Math.round(expectedX), y: Math.round(expectedY) })}`);
}
fs.writeFileSync(`${OUT}/rotated-results.json`, JSON.stringify(results, null, 2));
fs.writeFileSync(`${OUT}/rotated-logs.txt`, logs.join('\n'));
console.log('\nLOGS:\n' + (logs.join('\n') || '(none)'));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
await browser.close();
