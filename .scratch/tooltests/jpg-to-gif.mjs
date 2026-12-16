import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.assert(/convert jpg to gif/i.test(heading), `heading is Convert JPG to GIF: ${heading}`);
  t.note(`heading: ${heading}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/jpg|jpeg/i.test(accept || ''), `file input accepts JPG: ${accept}`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose jpg|drag.*files here/i.test(body0), 'dropzone Choose JPG text present');
  const convertBefore = await t.page.getByRole('button', { name: /convert jpg to gif/i }).count();
  t.note(`convert button count before upload=${convertBefore}`);

  // Generate a genuine custom JPG in-page: 240x150 distinct gradient, text QA7741, amber circle.
  const b64 = await t.page.evaluate(async () => {
    const w = 240, h = 150;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827'; ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 28px sans-serif';
    ctx.fillText('JPG QA 7741', 18, 72);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 36, 36, 20, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) return '';
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  t.assert(!!b64 && b64.length > 100, `generated custom JPG base64 length=${(b64 || '').length}`);

  const jpgName = 'custom-jpg-to-gif-qa7741.jpg';
  const jpgPath = path.join(t.fixtures, jpgName);
  fs.writeFileSync(jpgPath, Buffer.from(b64, 'base64'));
  const jpgBuf = fs.readFileSync(jpgPath);
  t.assert(jpgBuf[0] === 0xff && jpgBuf[1] === 0xd8, `custom input has JPEG magic FF D8 (bytes=${jpgBuf.length})`);
  // Parse JPEG SOF0 for dimensions (FF C0 segment)
  let srcW = 0, srcH = 0;
  for (let i = 0; i < jpgBuf.length - 9; i++) {
    if (jpgBuf[i] === 0xff && jpgBuf[i + 1] === 0xc0) { srcH = jpgBuf.readUInt16BE(i + 5); srcW = jpgBuf.readUInt16BE(i + 7); break; }
  }
  t.assert(srcW === 240 && srcH === 150, `custom JPG SOF is 240x150 (got ${srcW}x${srcH})`);
  t.note(`wrote custom JPG ${jpgPath} bytes=${jpgBuf.length} ${srcW}x${srcH}`);

  await t.uploadFirst([jpgPath]);
  await t.page.waitForTimeout(1000);
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), jpgName).catch(() => false);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  t.assert(uploadedName === jpgName || bodyHasName, `upload reflected custom JPG (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize to exactly half 120x75 if fields exist (live page has width/height).
  let expectedW = 240, expectedH = 150;
  const hasWidth = await t.page.locator('input[name="width"]').count().catch(() => 0);
  const hasHeight = await t.page.locator('input[name="height"]').count().catch(() => 0);
  t.note(`width/height fields w=${hasWidth} h=${hasHeight}`);
  if (hasWidth > 0 && hasHeight > 0) {
    try {
      await t.fill('width', '120');
      await t.fill('height', '75');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.assert(wVal === '120' && hVal === '75', `custom resize fields set to 120x75 (${wVal}x${hVal})`);
      if (wVal === '120' && hVal === '75') { expectedW = 120; expectedH = 75; }
    } catch (e) {
      t.note(`resize fill failed, expecting original dims: ${String(e).slice(0, 200)}`);
    }
  }

  const convertCount = await t.page.getByRole('button', { name: /convert jpg to gif/i }).count();
  t.assert(convertCount > 0, `Convert JPG to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/convert jpg to gif/i);
  t.note('clicked Convert JPG to GIF');

  // Poll until download link reflects OUR custom gif (avoid placeholder false-positive).
  const expectedGifBase = 'custom-jpg-to-gif-qa7741';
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
    if (dlInfo && (/\.gif/i.test(dlInfo.text) || /\.gif/i.test(dlInfo.download) || expectedGifBase.length === 0)) {
      // Prefer a link mentioning our base if available; accept any gif link after polling a bit for base match
      settledKind = 'output';
      if (dlInfo.text.includes(expectedGifBase) || dlInfo.download.includes(expectedGifBase)) break;
      // if gif link without our name, keep polling briefly for our-specific link, but remember it
      // Check body for expected name; if present break
      const bodyNow = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (bodyNow.includes(expectedGifBase)) break;
      await t.page.waitForTimeout(1000);
      // after grace, accept
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} dl=${JSON.stringify(dlInfo)} expected=${expectedW}x${expectedH}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared for custom GIF (settled=${settledKind})`);

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body-after snippet: ${bodyAfter.slice(0, 600).replace(/\s+/g, ' ')}`);
  // Dimensions text in result row (if shown) should reflect expected size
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
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'jpg-to-gif', saved[0].name);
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
