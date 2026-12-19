import { chromium } from 'playwright';
import fs from 'node:fs';
import { PDFDocument, decodePDFRawStream, PDFArray, PDFName, PDFDict } from 'pdf-lib';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4363';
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
async function shot(name) { await page.screenshot({ path: `${OUT}/interact-${name}.png` }); }

const overlayBox = () => page.locator('[data-overlay]').boundingBox();
async function clickOverlay(fx, fy) {
  await page.locator('[data-overlay]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const box = await overlayBox();
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await page.waitForTimeout(150);
}
const objectCount = () => page.locator('[data-objects] li').count();
const positionText = async () => (await page.locator('[data-edit-position]').textContent())?.trim() ?? '';
const errorText = async () => (await page.locator('[data-error]').textContent())?.trim() ?? '';
async function selectKind(kind) { await page.locator(`input[data-kind][value="${kind}"]`).check({ force: true }); await page.waitForTimeout(80); }
async function dragObject(index, dx, dy) {
  const node = page.locator('[data-overlay] .edit-object').nth(index);
  await node.scrollIntoViewIfNeeded();
  const b = await node.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
function pctFromLabel(label, key) {
  const m = label.match(new RegExp(`${key} (\\d+)%`));
  return m ? Number(m[1]) : NaN;
}
async function dump(tag) {
  const items = await page.locator('[data-objects] li span').allTextContents();
  console.log(`DUMP ${tag}: objects=${await objectCount()} list=[${items.join(' | ')}] pos=${await positionText()}`);
}

await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(700);

// ---------- A. place text ----------
await page.fill('[data-text]', 'Audit note');
await clickOverlay(0.25, 0.2);
check('A1 text placed', (await objectCount()) === 1, `count=${await objectCount()}`);
const pos1 = await positionText();
check('A2 position announced', /Text box 1 at left 25%, top 20%, page 1 of 3/.test(pos1), pos1);
await shot('01-text-placed');

// ---------- B. drag move ----------
await dragObject(0, 120, 60);
const pos2 = await positionText();
check('B1 drag moved object', pctFromLabel(pos2, 'left') > 25 && pctFromLabel(pos2, 'top') > 20, pos2);

// ---------- C. resize via handle ----------
const sizeBefore = await page.locator('[data-overlay] .edit-object').first().getAttribute('data-size');
const handle = page.locator('[data-resize]');
const hb = await handle.boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
await page.mouse.down();
await page.mouse.move(hb.x + hb.width / 2 + 60, hb.y + hb.height / 2 + 40, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(150);
const sizeAfter = await page.locator('[data-overlay] .edit-object').first().getAttribute('data-size');
check('C1 resize handle changes text size', Number(sizeAfter) > Number(sizeBefore), `${sizeBefore} -> ${sizeAfter}`);

// ---------- D. font / size / colour ----------
await page.locator('[data-overlay] .edit-object').first().click();
await page.selectOption('[data-font]', 'times');
await page.fill('[data-text-size]', '30');
await page.locator('input[data-text-color][value="red"]').check({ force: true });
await page.waitForTimeout(120);
const style = await page.locator('[data-overlay] .edit-object').first().evaluate((n) => ({ font: getComputedStyle(n).fontFamily, color: getComputedStyle(n).color, size: n.dataset.size }));
check('D1 font changed', /Georgia|Times/.test(style.font), JSON.stringify(style));
check('D2 size changed', style.size === '30', `data-size=${style.size}`);
check('D3 colour changed', style.color === 'rgb(213, 31, 49)', style.color);
await shot('02-styled');

// ---------- E. cover box ----------
await selectKind('cover');
await clickOverlay(0.62, 0.08);
check('E1 cover placed', (await objectCount()) === 2, `count=${await objectCount()}`);

// ---------- F. invalid: image without a chosen file ----------
await selectKind('image');
await clickOverlay(0.1, 0.5);
check('F1 image without file shows error', /Choose a PNG or JPEG image first/.test(await errorText()), await errorText());

// ---------- G. image ----------
await page.setInputFiles('[data-image-picker]', `${OUT}/logo.png`);
await page.waitForFunction(() => document.querySelector('[data-status]')?.textContent?.includes('ready') || document.querySelector('[data-status]')?.textContent?.includes('select the preview'), null, { timeout: 5000 }).catch(() => {});
const imgStatus = (await page.locator('[data-status]').textContent())?.trim();
check('G1 image ready status', /ready/.test(imgStatus ?? ''), imgStatus);
await clickOverlay(0.12, 0.55);
check('G2 image placed', (await objectCount()) === 3, `count=${await objectCount()}`);
check('G3 image renders <img>', (await page.locator('.edit-object img').count()) === 1);
await page.setInputFiles('[data-image-picker]', `${OUT}/red.jpg`);
await page.waitForTimeout(500);
await clickOverlay(0.8, 0.68);
check('G4 JPEG image placed', (await objectCount()) === 4, `count=${await objectCount()}`);
await page.locator('[data-objects] li').last().getByRole('button', { name: /Delete/ }).click();
await page.waitForTimeout(120);

// ---------- H. rect (outline + filled) and line ----------
await selectKind('rect');
await page.locator('input[data-shape-color][value="blue"]').check({ force: true });
let before = await objectCount();
await clickOverlay(0.1, 0.7);
check('H1 outline rect placed', (await objectCount()) === before + 1, `count=${await objectCount()}`);
await page.locator('[data-filled]').check({ force: true });
before = await objectCount();
await clickOverlay(0.6, 0.75);
check('H2 filled rect placed', (await objectCount()) === before + 1, `count=${await objectCount()}`);
await selectKind('line');
before = await objectCount();
await clickOverlay(0.1, 0.85);
check('H3 horizontal line placed', (await objectCount()) === before + 1, `count=${await objectCount()}`);
await page.selectOption('[data-line-direction]', 'vertical');
before = await objectCount();
await clickOverlay(0.85, 0.3);
check('H4 vertical line placed', (await objectCount()) === before + 1, `count=${await objectCount()}`);
check('H5 placed list matches objects', (await page.locator('[data-objects] li').count()) === (await objectCount()));
await dump('after-H');
await shot('03-all-kinds');

// ---------- I. delete via list ----------
const listBefore = await page.locator('[data-objects] li').count();
await page.locator('[data-objects] li').last().getByRole('button', { name: /Delete/ }).click();
await page.waitForTimeout(150);
check('I1 delete from list', (await page.locator('[data-objects] li').count()) === listBefore - 1, `list=${await page.locator('[data-objects] li').count()}`);
await dump('after-I');

// ---------- J. keyboard move / resize / delete ----------
await page.locator('[data-overlay] .edit-object').first().click();
const kbPosBefore = await positionText();
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowDown');
const kbPosAfter = await positionText();
check('J1 arrow keys move', pctFromLabel(kbPosAfter, 'left') > pctFromLabel(kbPosBefore, 'left') && pctFromLabel(kbPosAfter, 'top') > pctFromLabel(kbPosBefore, 'top'), `${kbPosBefore} -> ${kbPosAfter}`);
const kbSizeBefore = await page.locator('[data-overlay] .edit-object').first().getAttribute('data-size');
await page.keyboard.press('+');
const kbSizeAfter = await page.locator('[data-overlay] .edit-object').first().getAttribute('data-size');
check('J2 plus key resizes', Number(kbSizeAfter) > Number(kbSizeBefore), `${kbSizeBefore} -> ${kbSizeAfter}`);
// delete the last object with the keyboard
const jBefore = await objectCount();
await page.locator('[data-overlay] .edit-object').last().click();
await page.keyboard.press('Delete');
await page.waitForTimeout(150);
check('J3 Delete key removes object', (await objectCount()) === jBefore - 1, `count=${await objectCount()}`);
await dump('after-J');

// ---------- K. undo / redo ----------
const undoRedo = await page.locator('button, a').evaluateAll((els) => els.filter((e) => /undo|redo/i.test(`${e.textContent} ${e.getAttribute('aria-label')}`)).length);
console.log(`INFO  K1 undo/redo controls present :: found=${undoRedo}`);
if (!undoRedo) {
  const before = await objectCount();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  check('K2 Ctrl+Z has no effect (no undo implemented)', (await objectCount()) === before, `count ${before} -> ${await objectCount()}`);
}

// ---------- L. drag outside the page ----------
await page.locator('[data-overlay] .edit-object').first().click();
const box = await overlayBox();
const objBox = await page.locator('[data-overlay] .edit-object').first().boundingBox();
await page.mouse.move(objBox.x + objBox.width / 2, objBox.y + objBox.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width + 500, box.y + box.height + 500, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(150);
const outPos = await positionText();
check('L1 drag outside clamps to page', pctFromLabel(outPos, 'left') <= 95 && pctFromLabel(outPos, 'top') <= 95, outPos);

// ---------- M. invalid: empty text ----------
await selectKind('text');
await page.fill('[data-text]', '');
await clickOverlay(0.2, 0.35);
check('M1 empty text opens inline editor', (await page.locator('.edit-inline-input').count()) === 1);
await page.keyboard.press('Escape');
await page.waitForTimeout(120);
const countBeforeSave = await objectCount();
await page.click('[data-save]');
await page.waitForTimeout(500);
check('M2 save with empty text shows error', /has no text/.test(await errorText()), await errorText());
check('M3 no result produced', await page.locator('[data-result]').isHidden());
await dump('after-M-save');
// remove the empty text object
await page.locator('[data-objects] li').last().getByRole('button', { name: /Delete/ }).click();
await page.waitForTimeout(120);

// ---------- N. invalid: unsupported characters ----------
await page.locator('[data-overlay] .edit-object').first().click();
await page.fill('[data-text]', 'Hello ✓');
check('N1 unsupported char warns', /Use Latin letters/.test(await errorText()), await errorText());
await page.fill('[data-text]', 'Hello 🌱');
check('N2 emoji warns', /Use Latin letters/.test(await errorText()), await errorText());
await page.fill('[data-text]', 'Audit note');

// ---------- O. text size clamping ----------
// select a rectangle so the size input cannot mutate an existing text object
await page.locator('[data-overlay] .edit-object').nth(4).click();
await page.fill('[data-text]', 'Size check');
await page.fill('[data-text-size]', '100');
let oBefore = await objectCount();
await clickOverlay(0.5, 0.4);
const clampedHigh = await page.locator('[data-overlay] .edit-object').last().getAttribute('data-size');
check('O1 size above 72 clamps', (await objectCount()) === oBefore + 1 && Number(clampedHigh) === 72, `count=${await objectCount()} data-size=${clampedHigh}`);
await page.fill('[data-text-size]', '2');
oBefore = await objectCount();
await clickOverlay(0.5, 0.45);
const clampedLow = await page.locator('[data-overlay] .edit-object').last().getAttribute('data-size');
check('O2 size below 8 clamps', (await objectCount()) === oBefore + 1 && Number(clampedLow) === 8, `count=${await objectCount()} data-size=${clampedLow}`);
await page.fill('[data-text-size]', '18');
await page.fill('[data-text]', 'Audit note');
// remove the two clamp-test objects so the saved file stays simple
for (let i = 0; i < 2; i++) {
  await page.locator('[data-objects] li').last().getByRole('button', { name: /Delete/ }).click();
  await page.waitForTimeout(80);
}

// ---------- P. second page ----------
await page.locator('.edit-sheet').nth(1).scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await selectKind('cover');
await clickOverlay(0.3, 0.3);
const multiPos = await positionText();
check('P1 item lands on page 2', /page 2 of 3/.test(multiPos), multiPos);
await dump('after-P');
await page.locator('.edit-sheet').first().scrollIntoViewIfNeeded();
await page.waitForTimeout(300);

// ---------- Q. zoom ----------
const zoom0 = (await page.locator('[data-zoom]').textContent())?.trim();
await page.locator('[data-zoom-in]').click();
const zoom1 = (await page.locator('[data-zoom]').textContent())?.trim();
await page.locator('[data-zoom-out]').click();
const zoom2 = (await page.locator('[data-zoom]').textContent())?.trim();
const fit = page.locator('[data-zoom-fit]');
let fitZoom = 'n/a';
if (await fit.count()) { await fit.click(); fitZoom = (await page.locator('[data-zoom]').textContent())?.trim(); }
check('Q1 zoom in/out works', zoom1 !== zoom0 && zoom2 === zoom0, `${zoom0} -> ${zoom1} -> ${zoom2}; fit=${fitZoom}`);
await page.waitForTimeout(400);

// ---------- R. save + download ----------
const objectsAtSave = await objectCount();
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 30000 });
const summary = (await page.locator('[data-summary]').textContent())?.trim();
check('R1 result shown', /edit/.test(summary ?? ''), summary);
const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
await page.locator('[data-download]').click();
const download = await downloadPromise;
const savedPath = `${OUT}/simple-3p-edited.pdf`;
await download.saveAs(savedPath);
check('R2 download saved', fs.existsSync(savedPath) && fs.statSync(savedPath).size > 0, `${download.suggestedFilename()} ${fs.statSync(savedPath).size} bytes`);
await shot('04-saved');

// ---------- S. adjust / start over ----------
await page.click('[data-adjust]');
check('S1 adjust edits hides result', await page.locator('[data-result]').isHidden());
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 30000 });
await page.click('[data-start-over]');
await page.waitForTimeout(300);
check('S2 start over hides workspace', await page.locator('[data-workspace]').isHidden());

// ---------- verification of the saved file ----------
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
const doc = await PDFDocument.load(fs.readFileSync(savedPath));
check('V1 page count preserved', doc.getPageCount() === 3, `pages=${doc.getPageCount()}`);
const c1 = pageContent(doc, 0);
const c2 = pageContent(doc, 1);
const hasTextLiteral = c1.includes('(Audit note)') || /4175646974206E6F7465/i.test(c1);
check('V2 text drawn on page 1', hasTextLiteral, `content length=${c1.length}`);
const whiteRect = c1.includes('1 1 1 rg');
check('V3 cover rectangle drawn on page 1', whiteRect);
check('V4 image XObject drawn on page 1', /\/Im\d+ Do/.test(c1) || /Do\b/.test(c1), (c1.match(/\/[A-Za-z0-9]+ Do/g) ?? []).join(','));
check('V5 line operators present', /\bm\b[\s\S]{0,80}?\bl\b[\s\S]{0,80}?S/.test(c1));
check('V6 second page got the cover edit', c2.includes('1 1 1 rg') && /f\b/.test(c2), `page2 content=${c2.length}`);

// position check for the text: find "x y Td" just before the text show operator
let td = null;
const noteToken = c1.search(/\(Audit note\)|4175646974206E6F7465/i);
if (noteToken > 0) {
  const before = c1.slice(0, noteToken);
  const tms = [...before.matchAll(/([-\d.]+) ([-\d.]+) Tm/g)];
  const last = tms[tms.length - 1];
  if (last) td = { x: Number(last[1]), y: Number(last[2]) };
}
const { width: PW, height: PH } = doc.getPage(0).getSize();
check('V7 text at the dragged position (bottom-right)', td !== null && td.x / PW > 0.7 && td.y / PH < 0.1, JSON.stringify({ td, page: [PW, PH], fractions: td ? [td.x / PW, td.y / PH] : null }));
// cover was placed at 62% left, 8% top, 30% x 6% on page 1
const cover = c1.match(/1 1 1 rg[\s\S]{0,300}?1 0 0 1 ([-\d.]+) ([-\d.]+) cm/);
let coverOk = false, coverDetail = 'not found';
if (cover) {
  const [x, y] = cover.slice(1).map(Number);
  coverOk = Math.abs(x / PW - 0.62) < 0.03 && Math.abs(y / PH - (1 - 0.08 - 0.06)) < 0.03;
  coverDetail = JSON.stringify({ x: x / PW, bottom: y / PH });
}
check('V8 cover at the expected position', coverOk, coverDetail);
fs.writeFileSync(`${OUT}/interact-results.json`, JSON.stringify(results, null, 2));
fs.writeFileSync(`${OUT}/interact-logs.txt`, logs.join('\n'));
console.log('\nLOGS:\n' + (logs.join('\n') || '(none)'));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
await browser.close();
