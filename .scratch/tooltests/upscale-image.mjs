import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/upscale image/i.test(h), `heading is Upscale image (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Enlargement control present before upload, default 2x
  const factorLoc = t.page.locator('select[name="factor"]').first();
  t.assert((await factorLoc.count()) > 0, 'Enlargement select[name="factor"] present');
  const defaultFactor = await factorLoc.inputValue().catch(() => '?');
  t.note(`default factor: ${defaultFactor}`);
  t.assert(defaultFactor === '2', `default enlargement is 2 (got ${defaultFactor})`);

  // Our own realistic input: sample2.png fixture, read its IHDR to compute expected output
  const fixturePath = path.join(process.cwd(), '.scratch', 'fixtures', 'sample2.png');
  const inBuf = fs.readFileSync(fixturePath);
  const inW = inBuf.readUInt32BE(16);
  const inH = inBuf.readUInt32BE(20);
  t.note(`input sample2.png dimensions: ${inW}x${inH}, bytes=${inBuf.length}`);
  t.assert(inW === 300 && inH === 220, `fixture sample2.png is 300x220 (got ${inW}x${inH})`);

  await t.uploadFirst(['sample2.png']);

  // Poll until original preview reflects upload
  const preview = t.page.getByRole('img', { name: 'Preview of the original image' });
  let previewVisible = false;
  for (let i = 0; i < 40 && !previewVisible; i++) {
    previewVisible = await preview.first().isVisible().catch(() => false);
    if (!previewVisible) await t.page.waitForTimeout(500);
  }
  t.assert(previewVisible, 'original image preview visible after uploading sample2.png (300x220)');
  t.assert((await t.page.getByRole('button', { name: 'Upscale image', exact: true }).count()) > 0, 'primary "Upscale image" button present after upload');
  if (!previewVisible) {
    const err = await t.errorText();
    t.note(`preview not visible; error=${err}`);
    return;
  }

  // Custom action: set enlargement to 4x (non-default)
  await t.fill('factor', '4');
  const factorVal = await factorLoc.inputValue().catch(() => '?');
  t.note(`factor after fill: ${factorVal}`);
  t.assert(factorVal === '4', `enlargement set to 4 (got ${factorVal})`);

  const expectedW = inW * 4; // 1200
  const expectedH = inH * 4; // 880

  // Run the tool the way a customer would
  await t.page.getByRole('button', { name: 'Upscale image', exact: true }).first().click();

  // Poll until output reflects OUR custom input (download link visible) - not just waitSettled placeholder
  const dlLink = t.page.getByRole('link', { name: /Download/i }).first();
  let linkVisible = false;
  let lastOut = '';
  for (let i = 0; i < 80 && !linkVisible; i++) {
    linkVisible = await dlLink.isVisible().catch(() => false);
    if (linkVisible) break;
    const err = await t.errorText();
    if (err) { t.note(`error while waiting: ${err}`); break; }
    lastOut = await t.outputText().catch(() => '');
    await t.page.waitForTimeout(500);
  }
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Upscale image (error="${errText}")`);
  t.assert(linkVisible, 'download link visible after upscaling');
  if (!linkVisible) {
    t.note(`last output text before timeout: ${lastOut.slice(0, 300)}`);
    return;
  }

  const linkName = (await dlLink.textContent().catch(() => '')) || '';
  t.note(`download link: ${linkName.trim()}`);
  const outText = await t.outputText().catch(() => '');
  t.note(`output text: ${outText.slice(0, 500)}`);
  // If output text mentions dimensions, they must match our 4x expectation
  if (/1200\s*[x×]\s*880/.test(outText)) {
    t.assert(true, 'output text mentions 1200x880');
  } else {
    t.note('output text did not literally mention 1200x880; relying on PNG IHDR check');
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (!saved.length) return;
  const d = saved[0];
  t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
  t.assert(/upscale/i.test(d.name), `download filename indicates upscale (got ${d.name})`);

  // Semantic verification: PNG IHDR must be exactly 4x input = 1200x880
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'upscale-image', d.name);
  const buf = fs.readFileSync(dest);
  const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  t.assert(isPngSig, 'file starts with PNG signature');
  if (isPngSig) {
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`PNG dimensions: ${w}x${hgt}, bytes=${buf.length}, name=${d.name}`);
    t.assert(w === expectedW, `upscaled width = ${expectedW}px (4x ${inW}) (got ${w})`);
    t.assert(hgt === expectedH, `upscaled height = ${expectedH}px (4x ${inH}) (got ${hgt})`);
  }
}
