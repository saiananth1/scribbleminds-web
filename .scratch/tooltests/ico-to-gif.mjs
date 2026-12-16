import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/ICO\s+to\s+GIF/i.test(heading), `heading is ICO to GIF: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/ico/i.test(accept || ''), `file input accepts ICO: ${accept}`);

  const wPresent = await t.page.locator('input[name="width"]').count();
  const hPresent = await t.page.locator('input[name="height"]').count();
  t.assert(wPresent > 0 && hPresent > 0, `width/height resize fields present (w=${wPresent} h=${hPresent})`);

  // Generate a genuine custom ICO in-page: draw 96x64 on canvas -> PNG bytes ->
  // wrap the PNG in a single-entry ICO container (16/32/48-style PNG entries are
  // accepted by this tool; cf. tests/fixtures/image-tools/multi-size-*.ico).
  const pngB64 = await t.page.evaluate(async () => {
    const w = 96, h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15'; ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 15px sans-serif';
    ctx.fillText('ICO QA', 10, 28);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(w - 18, 16, 9, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  t.assert(!!pngB64 && pngB64.length > 100, `generated PNG base64 length=${(pngB64 || '').length}`);
  const png = Buffer.from(pngB64, 'base64');
  t.assert(png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47, `generated PNG magic (bytes=${png.length})`);

  const icoName = 'custom-ico-to-gif-7741.ico';
  const icoPath = path.join(t.fixtures, icoName);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count
  header[6] = 96; // width
  header[7] = 64; // height
  header[8] = 0; // colors
  header[9] = 0; // reserved
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // bit count
  header.writeUInt32LE(png.length, 14); // bytes in resource
  header.writeUInt32LE(22, 18); // image offset
  fs.writeFileSync(icoPath, Buffer.concat([header, png]));
  const icoBuf = fs.readFileSync(icoPath);
  t.assert(icoBuf[0] === 0 && icoBuf[1] === 0 && icoBuf[2] === 1 && icoBuf[3] === 0, `custom ICO magic 00 00 01 00 (bytes=${icoBuf.length})`);
  t.assert(icoBuf.readUInt16LE(4) === 1 && icoBuf[6] === 96 && icoBuf[7] === 64, `custom ICO header count=1 entry 96x64 (count=${icoBuf.readUInt16LE(4)} ${icoBuf[6]}x${icoBuf[7]})`);
  t.note(`wrote custom ICO ${icoPath} bytes=${icoBuf.length}`);

  await t.uploadFirst([icoPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), icoName).catch(() => false);
  t.assert(uploadedName === icoName || bodyHasName, `upload reflected custom ICO (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize to fit 48x32 (exact half of 96x64).
  await t.fill('width', '48');
  await t.fill('height', '32');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '48' && hVal === '32', `width/height fields set to 48x32 (${wVal}x${hVal})`);
  const convertCount = await t.page.getByRole('button', { name: /Convert ICO to GIF/i }).count();
  t.assert(convertCount > 0, `Convert ICO to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/Convert ICO to GIF/i);
  t.note('clicked Convert ICO to GIF');

  // Poll until a real download link / error appears (avoid placeholder false-positive).
  let settledKind = 'timeout';
  let lastError = '';
  let lastOutput = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    lastOutput = await t.outputText().catch(() => '');
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} output=${String(lastOutput).slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared (settled=${settledKind})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body mentions custom gif: ${/custom-ico-to-gif-7741\.gif/i.test(bodyText)}`);
  // Result should reflect OUR custom input stem (not a placeholder/default).
  t.assert(/custom-ico-to-gif-7741/i.test(bodyText) || /custom-ico-to-gif-7741/i.test(lastOutput), 'page result reflects custom input custom-ico-to-gif-7741');

  const clicked = await t.clickDownloadLink(/custom-ico-to-gif-7741\.gif/i).catch(() => false);
  if (!clicked || !t.downloads || t.downloads.length === 0) {
    const ok = await t.clickDownloadLink();
    t.note(`generic download click: ${ok}`);
    t.assert(ok || clicked, 'clicked Download link');
  } else {
    t.assert(clicked, 'clicked Download link for custom gif');
  }
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.gif$/i.test(saved[0].name), `download filename ends .gif: ${saved[0] && saved[0].name}`);
  t.assert(saved.length > 0 && /custom-ico-to-gif-7741\.gif$/i.test(saved[0].name), `download filename is custom-ico-to-gif-7741.gif: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'ico-to-gif', saved[0].name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const headerStr = gif.subarray(0, 6).toString('ascii');
      t.assert(headerStr.startsWith('GIF8'), `GIF header GIF8 (${headerStr}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === 48 && gh === 32, `resized GIF dimensions are 48x32 (got ${gw}x${gh})`);
      t.assert(gif[gif.length - 1] === 0x3b, `GIF trailer 0x3B present (last byte=0x${gif[gif.length - 1].toString(16)})`);
      t.note(`gif header=${headerStr} dims=${gw}x${gh} bytes=${gif.length} file=${saved[0].name}`);
    }
  }
}
