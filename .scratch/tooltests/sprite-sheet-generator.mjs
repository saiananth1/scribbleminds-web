import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/sprite sheet generator/i.test(heading || ''), `heading is Sprite Sheet Generator: ${heading}`);

  const fileInputCount = await t.page.locator('input[type="file"][data-wb-file]').count();
  t.assert(fileInputCount > 0, 'file input present');
  const columnsCount = await t.page.locator('input[name="columns"][data-wb-field]').count();
  t.assert(columnsCount > 0, 'columns number field present');

  // Primary real use case (custom, not Try sample):
  // pack the 3 fixture images (480x300, 300x220, 320x200) into a 3-column sheet.
  // Expected: cell 480x300, canvas 1440x300, sprite-2 at -960px -0px.
  // Default columns=0 would give ceil(sqrt(3))=2 cols / 960x600, so 3 cols proves custom input took effect.
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.page.waitForTimeout(500);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel}`);
  t.assert(/3 files/i.test(fileLabel || ''), `file label shows 3 files uploaded: ${fileLabel}`);

  await t.fill('columns', '3');
  const colVal = await t.page.locator('input[name="columns"]').first().inputValue().catch(() => '');
  t.assert(String(colVal) === '3', `columns set to 3 (got "${colVal}")`);

  await t.clickButton(/Sprite Sheet Generator/i);

  // Poll until output reflects OUR custom input (placeholder text is in output initially, so waitSettled alone would false-positive)
  let out = '';
  let meta = '';
  let err = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    err = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '') : '';
    }).catch(() => '');
    if (err) break;
    if (out.includes('.sprite-2') && out.includes('-960px')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${meta}`);
  t.note(`error: ${err}`);
  t.note(`output snippet: ${(out || '').slice(0, 400)}`);
  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(out.includes('.sprite-0'), 'output CSS contains .sprite-0');
  t.assert(out.includes('.sprite-1'), 'output CSS contains .sprite-1');
  t.assert(out.includes('.sprite-2'), 'output CSS contains .sprite-2 (third fixture)');
  t.assert(out.includes('width: 480px') && out.includes('height: 300px'), 'CSS uses max cell size 480x300 from fixtures');
  t.assert(out.includes('background-position: -480px -0px'), 'CSS sprite-1 offset -480px -0px (columns=3 row layout)');
  t.assert(out.includes('background-position: -960px -0px'), 'CSS sprite-2 offset -960px -0px proves 3-column layout');
  t.assert(/1440\s*[×x]\s*300/.test(meta || '') && /3 frames/.test(meta || ''), `meta reports 1440x300 with 3 frames: ${meta}`);

  // Downloads: png + css + json links should exist
  const pngClicked = await t.clickDownloadLink(/Download sprite-sheet\.png/i);
  t.assert(pngClicked, 'Download sprite-sheet.png link clicked');
  const cssClicked = await t.clickDownloadLink(/Download sprite-sheet\.css/i);
  t.assert(cssClicked, 'Download sprite-sheet.css link clicked');
  const jsonClicked = await t.clickDownloadLink(/Download sprite-sheet\.json/i);
  t.assert(jsonClicked, 'Download sprite-sheet.json link clicked');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 3, `at least 3 downloads captured (got ${saved.length})`);
  const png = saved.find((d) => d.name === 'sprite-sheet.png');
  t.assert(!!png && png.bytes > 0 && png.magic === 'png', `sprite-sheet.png non-empty PNG magic: ${JSON.stringify(png)}`);
  const cssDl = saved.find((d) => d.name === 'sprite-sheet.css');
  t.assert(!!cssDl && cssDl.bytes > 0, `sprite-sheet.css non-empty: ${JSON.stringify(cssDl)}`);
  const jsonDl = saved.find((d) => d.name === 'sprite-sheet.json');
  t.assert(!!jsonDl && jsonDl.bytes > 0, `sprite-sheet.json non-empty: ${JSON.stringify(jsonDl)}`);

  // Semantic check on downloaded files on disk
  try {
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'sprite-sheet-generator');
    const pngPath = path.join(dlDir, 'sprite-sheet.png');
    if (fs.existsSync(pngPath)) {
      const buf = fs.readFileSync(pngPath);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`png IHDR: ${w}x${h}, bytes=${buf.length}`);
      t.assert(w === 1440 && h === 300, `PNG dimensions 1440x300 (got ${w}x${h})`);
    } else {
      t.assert(false, `sprite-sheet.png not found on disk at ${pngPath}`);
    }
    const cssPath = path.join(dlDir, 'sprite-sheet.css');
    if (fs.existsSync(cssPath)) {
      const css = fs.readFileSync(cssPath, 'utf8');
      t.assert(css.includes('.sprite-2') && css.includes('-960px'), 'downloaded CSS file contains .sprite-2 at -960px');
    } else {
      t.assert(false, 'sprite-sheet.css not found on disk');
    }
    const jsonPath = path.join(dlDir, 'sprite-sheet.json');
    if (fs.existsSync(jsonPath)) {
      const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      t.note(`json meta: ${JSON.stringify(json.meta)} frames=${(json.frames || []).length}`);
      t.assert(json.meta && json.meta.width === 1440 && json.meta.height === 300, 'JSON meta width/height 1440x300');
      t.assert(Array.isArray(json.frames) && json.frames.length === 3, 'JSON has 3 frames');
      t.assert(json.frames[2] && json.frames[2].x === 960 && json.frames[2].y === 0, `JSON frame[2] at x=960 y=0 (got ${JSON.stringify(json.frames[2])})`);
      t.assert(json.frames[0] && json.frames[0].filename === 'sample.png', `JSON frame[0] filename sample.png (got ${JSON.stringify(json.frames[0])})`);
    } else {
      t.assert(false, 'sprite-sheet.json not found on disk');
    }
  } catch (e) {
    t.assert(false, `downloaded file semantic check threw: ${String(e).slice(0, 300)}`);
  }
}
