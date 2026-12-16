import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/pixelate image/i.test(heading), `heading is Pixelate Image: "${heading}"`);

  // Controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const blockCount = await t.page.locator('input[name="blockSize"]').count();
  t.assert(blockCount > 0, `blockSize number input present (count=${blockCount})`);
  const blockInitial = blockCount ? await t.page.locator('input[name="blockSize"]').first().inputValue().catch(() => '') : '';
  t.note(`blockSize initial=${blockInitial}`);
  t.assert(blockInitial === '14', `blockSize defaults to 14 (got "${blockInitial}")`);

  const pixelBtnCount = await t.page.getByRole('button', { name: /pixelate image/i }).count();
  t.assert(pixelBtnCount > 0, `Pixelate Image primary button present (count=${pixelBtnCount})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose image/i.test(bodyText0), 'Choose image label visible');
  t.assert(/pixel block size/i.test(bodyText0), 'Pixel block size label visible');
  t.assert(/100% local|zero bytes uploaded/i.test(bodyText0), 'local processing disclosure visible');

  // Custom realistic input: upload sample.png fixture (480x300, not Try sample)
  // and set a custom block size of 24px (not the default 14).
  const srcPath = path.join(t.fixtures, 'sample.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src.length > 1000, `fixture sample.png is a real png (>1k, ${src.length} bytes)`);
  t.assert(src[0] === 0x89 && src[1] === 0x50 && src[2] === 0x4e && src[3] === 0x47, 'fixture sample.png has PNG magic');
  // PNG IHDR dimensions are big-endian uint32 at offsets 16 and 20
  const srcW = src.readUInt32BE(16);
  const srcH = src.readUInt32BE(20);
  t.note(`source PNG ${srcW}x${srcH}, ${src.length} bytes`);
  t.assert(srcW === 480 && srcH === 300, `source sample.png is 480x300 (got ${srcW}x${srcH})`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(600);

  const CUSTOM_BLOCK = '24';
  await t.fill('blockSize', CUSTOM_BLOCK);
  const blockAfter = await t.page.locator('input[name="blockSize"]').first().inputValue().catch(() => '');
  t.assert(blockAfter === CUSTOM_BLOCK, `blockSize set to custom ${CUSTOM_BLOCK} (got "${blockAfter}")`);

  // Run the way a customer would
  await t.clickButton(/Pixelate Image/);

  // Poll for the pixelation result
  let combined = '';
  let settledKind = '';
  for (let i = 0; i < 40; i++) {
    const settled = await t.waitSettled(2000).catch(() => ({ kind: 'x' }));
    settledKind = settled.kind || '';
    combined = await t.page.evaluate(() => {
      const parts = [];
      const out = document.querySelector('[data-wb-output]');
      if (out) parts.push(out.textContent || '', out.innerText || '');
      parts.push(document.body.innerText || '');
      return parts.join('\n');
    }).catch(() => '');
    if (/Pixelated with 24px mosaic blocks/i.test(combined)) break;
    if (settledKind === 'error') break;
  }
  t.note(`settled=${settledKind} combinedLen=${combined.length} hasMeta24=${/Pixelated with 24px mosaic blocks/i.test(combined)}`);

  const err = await t.errorText().catch(() => '');
  if (err) t.note(`errorText=${err}`);

  t.assert(/Pixelated with 24px mosaic blocks\./.test(combined), 'output meta says "Pixelated with 24px mosaic blocks." (proves custom blockSize was used)');
  t.assert(!err || /Pixelated with 24px/i.test(combined), 'no blocking error when output present');

  // Download the pixelated PNG like a customer
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`downloadLinkClicked=${dlClicked}`);
  t.assert(dlClicked, 'Download link present and clickable after pixelation');

  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `at least one download captured (count=${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/pixelated\.png$/i.test(d.name || ''), `download filename ends -pixelated.png (got "${d.name}")`);
    t.assert(/sample-pixelated\.png$/i.test(d.name || ''), `download filename is sample-pixelated.png (got "${d.name}")`);

    // Semantic checks on the actual downloaded file on disk
    const dlPath = path.join(t.fixtures, '..', 'downloads', 'image-pixelate', d.name);
    // harness DL_DIR is <root>/.scratch/downloads/<slug>/<name>; t.fixtures is <root>/.scratch/fixtures
    const dlAbs = path.join(path.dirname(t.fixtures), 'downloads', 'image-pixelate', d.name);
    t.note(`downloadPath=${dlAbs} exists=${fs.existsSync(dlAbs)}`);
    if (fs.existsSync(dlAbs)) {
      const buf = fs.readFileSync(dlAbs);
      t.assert(buf[0] === 0x89 && buf[1] === 0x50, 'downloaded file has PNG magic bytes');
      const outW = buf.readUInt32BE(16);
      const outH = buf.readUInt32BE(20);
      t.note(`output PNG ${outW}x${outH}, ${buf.length} bytes (source ${src.length} bytes)`);
      t.assert(outW === srcW && outH === srcH, `output dimensions preserved ${srcW}x${srcH} (got ${outW}x${outH})`);
      t.assert(buf.length !== src.length || !buf.equals(src), 'output bytes differ from source (image was actually transformed)');
      t.assert(!buf.equals(src), 'output is not identical to source sample.png');
    } else {
      t.note(`dlPath-alt=${dlPath}`);
      t.assert(false, `downloaded file readable on disk at ${dlAbs}`);
    }
  }

  await t.screenshot().catch(() => {});
}
