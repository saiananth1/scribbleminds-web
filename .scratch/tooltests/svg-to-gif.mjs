import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.assert(/convert svg to gif/i.test(heading), `heading is Convert SVG to GIF: ${heading}`);
  t.note(`heading: ${heading}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/svg/i.test(accept || ''), `file input accepts SVG: ${accept}`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose svg|drag.*files here/i.test(body0), 'dropzone Choose SVG text present');
  t.note(`accept=${accept}`);

  // Genuine custom self-contained SVG (no Try-sample alone): declared 320x200, distinct artwork/text.
  const svgName = 'custom-svg-to-gif-qa7741.svg';
  const svgPath = path.isAbsolute(svgName) ? svgName : path.join(t.fixtures, svgName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2251ff"/><stop offset="1" stop-color="#00a9f4"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><rect x="0" y="166" width="320" height="34" fill="#111827"/><text x="20" y="92" font-family="sans-serif" font-size="32" font-weight="700" fill="#ffffff">SVG QA 7741</text><circle cx="276" cy="48" r="24" fill="#f59e0b"/></svg>`;
  fs.writeFileSync(svgPath, svg);
  const svgBuf = fs.readFileSync(svgPath);
  const svgText = svgBuf.toString();
  t.assert(svgText.includes('width="320"') && svgText.includes('height="200"') && svgText.includes('SVG QA 7741'), `custom SVG written 320x200 with QA text bytes=${svgBuf.length}`);
  t.assert(/<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svgText), 'custom SVG has xmlns and is self-contained');
  t.note(`wrote custom SVG ${svgPath} bytes=${svgBuf.length}`);

  await t.uploadFirst([svgPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), svgName).catch(() => false);
  t.assert(uploadedName === svgName || bodyHasName, `upload reflected custom SVG (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize box to exactly 160x100 (same 1.6 aspect as source, fits without distortion)
  let expectedW = 320, expectedH = 200;
  const hasWidth = await t.page.locator('input[name="width"]').count().catch(() => 0);
  const hasHeight = await t.page.locator('input[name="height"]').count().catch(() => 0);
  t.note(`width/height fields w=${hasWidth} h=${hasHeight}`);
  t.assert(hasWidth > 0 && hasHeight > 0, `width and height fields present`);
  if (hasWidth > 0 && hasHeight > 0) {
    await t.fill('width', '160');
    await t.fill('height', '100');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.assert(wVal === '160' && hVal === '100', `custom resize fields set to 160x100 (${wVal}x${hVal})`);
    if (wVal === '160' && hVal === '100') { expectedW = 160; expectedH = 100; }
  }

  const convertCount = await t.page.getByRole('button', { name: /convert svg to gif/i }).count();
  t.assert(convertCount > 0, `Convert SVG to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/convert svg to gif/i);
  t.note('clicked Convert SVG to GIF');

  // Poll until download link reflects OUR custom input (avoid placeholder false-positive from waitSettled)
  const expectedGifBase = 'custom-svg-to-gif-qa7741';
  let settledKind = 'timeout';
  let lastError = '';
  let dlInfo = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    dlInfo = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { text: (a.textContent || '').trim(), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    if (dlInfo && (/\.gif/i.test(dlInfo.text) || /\.gif/i.test(dlInfo.download))) {
      settledKind = 'output';
      if (dlInfo.text.includes(expectedGifBase) || dlInfo.download.includes(expectedGifBase)) break;
      const bodyNow = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (bodyNow.includes(expectedGifBase)) break;
      await t.page.waitForTimeout(1000);
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} dl=${JSON.stringify(dlInfo)} expected=${expectedW}x${expectedH}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared for custom GIF (settled=${settledKind})`);

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body-after snippet: ${bodyAfter.slice(0, 800).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.gif$/i.test(saved[0].name), `download filename ends .gif: ${saved[0] && saved[0].name}`);
  t.assert(saved.length > 0 && saved[0].name.includes(expectedGifBase), `download filename derived from custom input ${expectedGifBase}.gif: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'svg-to-gif', saved[0].name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === expectedW && gh === expectedH, `GIF dimensions are expected ${expectedW}x${expectedH} (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${saved[0].name}`);
    }
  }
}
