import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /image to ico/i.test(h), `heading is Image to ICO: "${h}"`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, `file input present (count=${hasFile})`);

  // Primary button should be present before running
  const btnCount = await t.page.getByRole('button', { name: /image to ico/i }).count();
  t.note(`primary button count (Image to ICO): ${btnCount}`);
  t.assert(btnCount > 0, 'primary action button "Image to ICO" present');

  // Custom real use case: upload sample2.png (distinct from sample.png default/sample)
  // Expected stem: sample2 -> sample2.ico, meta mentions sample2.png
  await t.uploadFirst(['sample2.png']);
  await t.page.waitForTimeout(600);

  // Run the tool the way a customer would
  let clicked = false;
  try {
    await t.clickButton(/image to ico/i);
    clicked = true;
  } catch (e) {
    t.note(`primary click failed (may auto-run): ${e.message}`);
  }
  t.note(`clicked primary: ${clicked}`);

  // Poll until output reflects OUR custom input (sample2.png), not placeholder/default
  let output = '';
  let err = '';
  let bodyText = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    err = await t.errorText();
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (err) break;
    if (/sample2\.png/i.test(output) || /sample2\.ico/i.test(output) || /Download sample2\.ico/i.test(bodyText)) break;
    // also break if output contains multi-size meta for sample2 in body
    if (/Built multi-size \.ico.*sample2\.png/i.test(bodyText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText: ${output.slice(0, 500)}`);
  t.note(`errorText: ${err.slice(0, 500)}`);
  t.note(`body snippet: ${bodyText.slice(0, 800).replace(/\s+/g, ' ')}`);

  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  const reflectsCustom =
    /sample2/i.test(output) || /sample2\.ico/i.test(bodyText) || /Built multi-size \.ico.*sample2\.png/i.test(bodyText);
  t.assert(reflectsCustom, 'output reflects custom input sample2.png (mentions sample2 / sample2.ico)');

  // Wait for download link
  let hasDownload = false;
  const dlDeadline = Date.now() + 20000;
  while (Date.now() < dlDeadline) {
    hasDownload = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDownload) break;
    await t.page.waitForTimeout(500);
  }
  t.assert(hasDownload, 'download link for .ico appears');
  t.assert(/multi-size/i.test(output) || /multi-size/i.test(bodyText) || /16.*32.*48.*256/.test(output + bodyText), 'output mentions multi-size (16,32,48,256)');

  const clickedDl = await t.clickDownloadLink(/sample2\.ico/i).catch(async () => {
    return await t.clickDownloadLink();
  });
  // clickDownloadLink with pattern may not return true if pattern mismatch but still... try generic if needed
  t.note(`clickDownloadLink(sample2.ico) tried`);
  if (!t.downloads || t.downloads.length === 0) {
    const ok = await t.clickDownloadLink();
    t.note(`generic download click: ${ok}`);
  }
  await t.page.waitForTimeout(1000);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${saved.map(d => d.name + ':' + d.bytes).join(',')}`);
    t.assert(saved.some((d) => /sample2\.ico$/i.test(d.name)), `download filename is sample2.ico: ${saved.map(d=>d.name).join(',')}`);
  }

  // Semantic ICO verification reading the saved file directly
  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'image-to-ico');
  let icoPath = null;
  try {
    const files = fs.readdirSync(dlDir).filter(f => /\.ico$/i.test(f));
    t.note(`ico files in ${dlDir}: ${files.join(',')}`);
    if (files.length) icoPath = path.join(dlDir, files.includes('sample2.ico') ? 'sample2.ico' : files[0]);
  } catch (e) {
    t.note(`read dlDir failed: ${e.message}`);
  }
  t.assert(!!icoPath && fs.existsSync(icoPath), `saved .ico file exists on disk: ${icoPath}`);

  if (icoPath && fs.existsSync(icoPath)) {
    const buf = fs.readFileSync(icoPath);
    t.note(`ico bytes=${buf.length} first16=${buf.subarray(0,16).toString('hex')}`);
    t.assert(buf.length > 500, `ico non-trivial size >500 bytes (${buf.length})`);
    // ICO header: reserved 0, type 1 (little-endian)
    t.assert(buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0, 'ICO magic 00 00 01 00');
    const count = buf.readUInt16LE(4);
    t.assert(count === 4, `ICO entry count == 4 (16,32,48,256), got ${count}`);
    if (count === 4 && buf.length >= 6 + 4 * 16) {
      const widths = [0,1,2,3].map(i => buf[6 + i*16]); // 0 means 256
      const heights = [0,1,2,3].map(i => buf[6 + i*16 + 1]);
      t.note(`entry widths=${widths.join(',')} heights=${heights.join(',')}`);
      t.assert(widths[0] === 16 && widths[1] === 32 && widths[2] === 48 && widths[3] === 0, 'ICO widths are 16,32,48,256(0)');
      t.assert(heights[0] === 16 && heights[1] === 32 && heights[2] === 48 && heights[3] === 0, 'ICO heights are 16,32,48,256(0)');
      const planes = buf.readUInt16LE(6+4);
      const bitCount = buf.readUInt16LE(6+6);
      t.assert(planes === 1 && bitCount === 32, `ICO first entry planes=1 bitCount=32 (got ${planes}/${bitCount})`);
      const firstOffset = buf.readUInt32LE(6+12);
      const firstSize = buf.readUInt32LE(6+8);
      t.assert(firstOffset > 0 && firstOffset < buf.length, `first entry offset in range (${firstOffset})`);
      t.assert(firstSize > 0 && firstOffset + firstSize <= buf.length, `first entry size in range (${firstSize})`);
      if (firstOffset + 8 <= buf.length) {
        const pngMagic = buf.subarray(firstOffset, firstOffset+4);
        t.assert(pngMagic[0] === 0x89 && pngMagic[1] === 0x50 && pngMagic[2] === 0x4e && pngMagic[3] === 0x47, `embedded first image is PNG (magic ${pngMagic.toString('hex')})`);
      }
    }
  }
}
