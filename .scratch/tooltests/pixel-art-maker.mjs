import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Pixel Art Maker/i.test(heading), `heading is Pixel Art Maker (got: ${heading})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Pixelate Image|Blocky pixel-art/i.test(bodyText), 'page describes pixelate / blocky pixel-art purpose');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file upload control present');

  const blockLocator = t.page.locator('input[name="blockSize"], textarea[name="blockSize"], select[name="blockSize"]');
  const blockCount = await blockLocator.count();
  t.note(`blockSize field count: ${blockCount}`);
  t.assert(blockCount > 0, 'blockSize field present by name attr');

  const actionCount = await t.page.getByRole('button', { name: /Pixel Art Maker/i }).count();
  t.assert(actionCount > 0, 'Pixel Art Maker action button present');

  // PRIMARY real use case with OWN custom input:
  // photo.jpg is 320x200. Custom blockSize=24 (not default 12)
  // => small = round(320/24)=13, round(200/24)=8 => canvas 312 x 192
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  await t.fill('blockSize', '24');
  const blockVal = await blockLocator.first().inputValue().catch(() => '');
  t.note(`blockSize after fill: ${blockVal}`);
  t.assert(String(blockVal) === '24', `blockSize set to custom 24 (got: ${blockVal})`);

  await t.clickButton(/Pixel Art Maker/i);

  // Poll until output reflects OUR custom 24px input (avoid false-positive on placeholder/default 12px)
  // Meta may render outside [data-wb-output], so poll full body text as well as harness outputText().
  let output = '';
  let bodyAfter = '';
  let err = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    bodyAfter = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    err = await t.errorText().catch(() => '');
    if (err) break;
    const combined = `${output}\n${bodyAfter}`;
    if (/24px blocks/.test(combined) && /312\s*×\s*192/.test(combined)) break;
    await t.page.waitForTimeout(500);
  }
  const combinedOutput = `${output}\n${bodyAfter}`;
  t.note(`output(data-wb-output): ${output}`);
  t.note(`body contains 24px: ${/24px/.test(bodyAfter)}`);
  t.note(`error: ${err}`);
  output = combinedOutput;

  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(/24px blocks/.test(output), 'output meta shows custom 24px blocks (not default 12)');
  t.assert(/312\s*×\s*192/.test(output), 'output meta shows expected 312 × 192 canvas for 320x200 @24px');
  t.assert(/Pixel-art render/i.test(output), 'output meta mentions Pixel-art render');

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`download link clicked: ${clicked}`);
  t.assert(clicked, 'download link present and clicked');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  if (saved.length > 0) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got: ${d.magic})`);
    t.assert(/photo-pixelart\.png$/i.test(d.name), `download filename is photo-pixelart.png (got: ${d.name})`);

    // Strong semantic check: PNG IHDR dimensions must be 312x192
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pixel-art-maker', d.name);
    try {
      const buf = fs.readFileSync(dest);
      const isPng = buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      t.assert(isPng, 'downloaded file has PNG signature');
      if (isPng && buf.length >= 24) {
        const w = buf.readUInt32BE(16);
        const h = buf.readUInt32BE(20);
        t.note(`PNG IHDR: ${w}x${h}`);
        t.assert(w === 312 && h === 192, `PNG dimensions are 312x192 (got: ${w}x${h})`);
      }
    } catch (e) {
      t.assert(false, `could not read downloaded PNG for dimension check: ${e.message}`);
    }
  }
}
