import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/sharpen image/i.test(h), `heading is Sharpen Image: ${h.trim()}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file upload control present');
  const hasAction = await t.page.getByRole('button', { name: /sharpen image/i }).count();
  t.assert(hasAction > 0, 'Sharpen Image action button present');
  const hasAmount = await t.page.locator('input[name="amount"], input[type="number"]').count();
  t.assert(hasAmount > 0, 'amount number control present');

  // Custom (non-sample, non-default) input: photo.jpg is 320x200, amount=2 (default is 1)
  await t.uploadFirst(['photo.jpg']);
  try {
    await t.fill('amount', '2');
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first number input`);
    await t.page.locator('input[type="number"]').first().fill('2');
  }
  const amountVal = await t.page.locator('input[name="amount"], input[type="number"]').first().inputValue().catch(() => '');
  t.assert(amountVal === '2', `custom amount=2 set (actual: ${amountVal})`);

  await t.clickButton(/sharpen image/i);

  // Poll until result reflects OUR custom input (photo-sharpened.png), not any placeholder.
  // Note: meta text may not live in [data-wb-output], so also check page text + download anchor.
  let out = '';
  let pageText = '';
  let err = '';
  let hasDl = false;
  for (let i = 0; i < 40; i++) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    pageText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (err) break;
    if ((out && out.includes('photo-sharpened.png')) || pageText.includes('photo-sharpened.png') || hasDl) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${out}`);
  t.note(`pageText-has-sharpened: ${pageText.includes('photo-sharpened.png')}`);
  t.note(`error: ${err}`);
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);
  t.assert(out.includes('photo-sharpened.png') || pageText.includes('photo-sharpened.png'), 'result names photo-sharpened.png derived from uploaded photo.jpg');
  t.assert(hasDl, 'result download link appeared after sharpening (dimensions verified via PNG IHDR below)');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link present and clickable');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.name === 'photo-sharpened.png', `download filename is photo-sharpened.png (actual: ${d.name})`);
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (actual: ${d.magic})`);
    // Semantic PNG check: IHDR width/height must equal the source photo.jpg (320x200)
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'sharpen-image', d.name);
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      const w = buf.readUInt32BE(16);
      const ht = buf.readUInt32BE(20);
      t.assert(buf.subarray(1, 4).toString() === 'PNG', 'download has PNG signature');
      t.assert(w === 320 && ht === 200, `download PNG dimensions ${w}x${ht} match source 320x200`);
    } else {
      t.assert(false, `downloaded file not found at ${p}`);
    }
  }
}
