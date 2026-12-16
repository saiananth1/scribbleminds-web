import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/gif/i.test(heading), `heading mentions GIF: "${heading}"`);
  t.assert(/animated gif maker/i.test(heading), `heading is Animated GIF Maker: "${heading}"`);

  // Controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const multiple = fileCount ? await t.page.locator('input[type="file"]').first().getAttribute('multiple').catch(() => '') : '';
  t.note(`file multiple attr=${multiple}`);
  // multiple may be represented as empty string attribute; check via evaluate too
  const isMultiple = await t.page.locator('input[type="file"]').first().evaluate((el) => !!el.multiple).catch(() => false);
  t.assert(isMultiple, 'file input accepts multiple frames');

  const widthLoc = t.page.locator('input[name="width"]').first();
  t.assert(await widthLoc.count() > 0, 'width number input present (name=width)');
  const widthInitial = await widthLoc.inputValue().catch(() => '');
  t.note(`width initial=${widthInitial}`);
  t.assert(widthInitial === '360', `width defaults to 360 (got "${widthInitial}")`);

  const delayLoc = t.page.locator('input[name="delayMs"]').first();
  t.assert(await delayLoc.count() > 0, 'delayMs number input present (name=delayMs)');
  const delayInitial = await delayLoc.inputValue().catch(() => '');
  t.note(`delayMs initial=${delayInitial}`);
  t.assert(delayInitial === '400', `delayMs defaults to 400 (got "${delayInitial}")`);

  const btnCount = await t.page.getByRole('button', { name: /create gif/i }).count();
  t.assert(btnCount > 0, `Create GIF primary button present (count=${btnCount})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/frame images/i.test(bodyText0), 'Frame images label visible');
  t.assert(/output width/i.test(bodyText0), 'Output width label visible');
  t.assert(/frame delay/i.test(bodyText0), 'Frame delay label visible');
  t.assert(/100% local|zero bytes uploaded|local/i.test(bodyText0), 'local processing disclosure visible');

  // Custom realistic input: upload 3 of MY fixture files (not Try sample):
  // sample.png 480x300, sample2.png 300x220, photo.jpg 320x200
  const p1 = path.join(t.fixtures, 'sample.png');
  const p2 = path.join(t.fixtures, 'sample2.png');
  const p3 = path.join(t.fixtures, 'photo.jpg');
  const b1 = fs.readFileSync(p1);
  const b2 = fs.readFileSync(p2);
  const b3 = fs.readFileSync(p3);
  t.assert(b1[0] === 0x89 && b1[1] === 0x50, 'fixture sample.png has PNG magic');
  t.assert(b2[0] === 0x89 && b2[1] === 0x50, 'fixture sample2.png has PNG magic');
  t.assert(b3[0] === 0xff && b3[1] === 0xd8, 'fixture photo.jpg has JPEG magic');
  const w1 = b1.readUInt32BE(16), h1 = b1.readUInt32BE(20);
  const w2 = b2.readUInt32BE(16), h2 = b2.readUInt32BE(20);
  t.note(`sources: sample.png ${w1}x${h1} ${b1.length}B, sample2.png ${w2}x${h2} ${b2.length}B, photo.jpg ${b3.length}B`);
  t.assert(w1 === 480 && h1 === 300, `sample.png is 480x300 (got ${w1}x${h1})`);
  t.assert(w2 === 300 && h2 === 220, `sample2.png is 300x220 (got ${w2}x${h2})`);

  // Expected output geometry: width 240 (custom), height = round(240 * 300/480)=150
  const CUSTOM_WIDTH = '240';
  const CUSTOM_DELAY_MS = '200';
  const EXP_W = 240;
  const EXP_H = 150;
  const EXP_DELAY_CS = 20; // 200ms /10

  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.page.waitForTimeout(800);

  await t.fill('width', CUSTOM_WIDTH);
  await t.fill('delayMs', CUSTOM_DELAY_MS);
  const widthAfter = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const delayAfter = await t.page.locator('input[name="delayMs"]').first().inputValue().catch(() => '');
  t.assert(widthAfter === CUSTOM_WIDTH, `width set to custom ${CUSTOM_WIDTH} (got "${widthAfter}")`);
  t.assert(delayAfter === CUSTOM_DELAY_MS, `delayMs set to custom ${CUSTOM_DELAY_MS} (got "${delayAfter}")`);

  // Run the way a customer would
  await t.clickButton(/create gif/i);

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
    if (/Encoded 3-frame GIF89a \(240\s*[×x]\s*150/i.test(combined)) break;
    if (settledKind === 'error') break;
    // also break if download link visible and meta present partially
    if (/Encoded\s+\d+-frame GIF89a/i.test(combined)) break;
  }
  t.note(`settled=${settledKind} hasMeta=${/Encoded 3-frame GIF89a/i.test(combined)}`);
  const outText = (await t.outputText().catch(() => '')) || '';
  t.note(`outputText=${outText.slice(0, 500)}`);
  const err = await t.errorText().catch(() => '');
  if (err) t.note(`errorText=${err}`);

  t.assert(/Encoded 3-frame GIF89a \(240\s*[×x]\s*150,/.test(combined), 'output meta says "Encoded 3-frame GIF89a (240 × 150, ...)" proving 3 custom frames + custom width used');
  t.assert(!err || /Encoded 3-frame GIF89a/i.test(combined), 'no blocking error when output present');
  t.assert(settledKind !== 'error', `tool settled without error (kind=${settledKind})`);

  // Download the animated GIF like a customer
  const dlClicked = await t.clickDownloadLink(/animated\.gif|Download/i).catch(() => false);
  t.note(`downloadLinkClicked=${dlClicked}`);
  t.assert(dlClicked, 'Download animated.gif link present and clickable after Create GIF');

  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `at least one download captured (count=${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'gif', `download magic is gif (got ${d.magic})`);
    t.assert(/animated\.gif$/i.test(d.name || ''), `download filename is animated.gif (got "${d.name}")`);

    const dlAbs = path.join(path.dirname(t.fixtures), 'downloads', 'gif-maker', d.name);
    t.note(`downloadPath=${dlAbs} exists=${fs.existsSync(dlAbs)}`);
    t.assert(fs.existsSync(dlAbs), `downloaded file readable on disk at ${dlAbs}`);
    if (fs.existsSync(dlAbs)) {
      const buf = fs.readFileSync(dlAbs);
      t.assert(buf.subarray(0, 6).toString() === 'GIF89a', `download header is GIF89a (got "${buf.subarray(0, 6).toString()}")`);
      const outW = buf.readUInt16LE(6);
      const outH = buf.readUInt16LE(8);
      t.note(`output GIF logical screen ${outW}x${outH}, ${buf.length} bytes`);
      t.assert(outW === EXP_W && outH === EXP_H, `GIF dimensions are custom ${EXP_W}x${EXP_H} (got ${outW}x${outH})`);
      t.assert(buf[buf.length - 1] === 0x3b, 'GIF trailer byte 0x3B present at end');
      // NETSCAPE2.0 looping extension
      t.assert(buf.includes(Buffer.from('NETSCAPE2.0')), 'GIF contains NETSCAPE2.0 looping extension');
      // Graphic Control Extensions: 21 F9 04 00 <delayCs LE> 00 00 per frame.
      // Expected delay 200ms => 20cs => 0x14 0x00. Count exact pattern; compressed data could in theory
      // contain the 7-byte sequence spuriously, so count is reported and asserted >=3 not ==3 strictly if higher,
      // but with these solid-color frames expected exactly 3.
      let gceCount = 0;
      const needle = Buffer.from([0x21, 0xf9, 0x04, 0x00, EXP_DELAY_CS & 0xff, (EXP_DELAY_CS >> 8) & 0xff, 0x00, 0x00]);
      let idx = 0;
      while (true) {
        const found = buf.indexOf(needle, idx);
        if (found < 0) break;
        gceCount++;
        idx = found + 1;
      }
      t.note(`GCE delay=${EXP_DELAY_CS}cs count=${gceCount}`);
      t.assert(gceCount >= 3, `GIF has at least 3 Graphic Control Extensions with custom 200ms delay (count=${gceCount})`);
      t.assert(gceCount === 3, `GIF has exactly 3 frames (GCE count=${gceCount}, expected 3)`);
      t.assert(buf.length > 1000, `GIF is substantial (${buf.length} bytes, >1KB for 3 frames at 240x150)`);
    }
  }

  await t.screenshot().catch(() => {});
}
