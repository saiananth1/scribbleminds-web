import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.assert(/convert png to gif/i.test(heading), `heading is Convert PNG to GIF: ${heading}`);
  t.note(`heading: ${heading}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/png/i.test(accept || ''), `file input accepts PNG: ${accept}`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose png|drag.*files here/i.test(body0), 'dropzone Choose PNG text present');
  t.note(`accept=${accept}`);

  // Generate a genuine custom PNG in-page: 320x200 distinct gradient, text QA, amber circle.
  const b64 = await t.page.evaluate(async () => {
    const w = 320, h = 200;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#2251ff'); grad.addColorStop(1, '#00a9f4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827'; ctx.fillRect(0, h - 34, w, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 32px sans-serif';
    ctx.fillText('PNG QA 7741', 20, 92);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 44, 48, 24, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return '';
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  t.assert(!!b64 && b64.length > 100, `generated custom PNG base64 length=${(b64 || '').length}`);

  const pngName = 'custom-png-to-gif-qa7741.png';
  const pngPath = path.join(t.fixtures, pngName);
  fs.writeFileSync(pngPath, Buffer.from(b64, 'base64'));
  const pngBuf = fs.readFileSync(pngPath);
  t.assert(pngBuf[0] === 0x89 && pngBuf[1] === 0x50 && pngBuf[2] === 0x4e && pngBuf[3] === 0x47, `custom input has PNG magic (bytes=${pngBuf.length})`);
  // IHDR width/height at bytes 16-24
  const srcW = pngBuf.readUInt32BE(16), srcH = pngBuf.readUInt32BE(20);
  t.assert(srcW === 320 && srcH === 200, `custom PNG IHDR is 320x200 (got ${srcW}x${srcH})`);
  t.note(`wrote custom PNG ${pngPath} bytes=${pngBuf.length} ${srcW}x${srcH}`);

  await t.uploadFirst([pngPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), pngName).catch(() => false);
  t.assert(uploadedName === pngName || bodyHasName, `upload reflected custom PNG (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize to exactly half 160x100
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

  const convertCount = await t.page.getByRole('button', { name: /convert png to gif/i }).count();
  t.assert(convertCount > 0, `Convert PNG to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/convert png to gif/i);
  t.note('clicked Convert PNG to GIF');

  // Poll until download link reflects OUR custom input (avoid placeholder false-positive from waitSettled)
  const expectedGifBase = 'custom-png-to-gif-qa7741';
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
      // give a short grace for our-specific naming, then accept gif link
      await t.page.waitForTimeout(1000);
      break;
    }
    // also check downloads array via harness waitSettled fallback? poll body for gif filename
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} dl=${JSON.stringify(dlInfo)} expected=${expectedW}x${expectedH}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared for custom GIF (settled=${settledKind})`);

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body-after snippet: ${bodyAfter.slice(0, 800).replace(/\s+/g, ' ')}`);
  if (bodyAfter.includes(`${expectedW}`) && bodyAfter.includes(`${expectedH}`)) {
    t.assert(true, `result page mentions expected dimensions ${expectedW}x${expectedH}`);
  } else {
    t.note(`result page did not explicitly mention ${expectedW}x${expectedH}; relying on GIF header`);
  }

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
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'png-to-gif', saved[0].name);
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
