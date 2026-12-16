import fs from 'node:fs';
import path from 'node:path';

function webpInfo(buf) {
  if (!buf || buf.length < 21) return null;
  const riff = buf.subarray(0, 4).toString('ascii');
  const webp = buf.subarray(8, 12).toString('ascii');
  const chunk = buf.length >= 16 ? buf.subarray(12, 16).toString('ascii') : '';
  let dims = null;
  try {
    if (chunk === 'VP8X' && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      dims = { w, h };
    } else if (chunk === 'VP8L' && buf.length >= 25) {
      // signature byte at 20, then 14-bit (w-1), 14-bit (h-1) little-endian bits
      const bits = buf.readUInt32LE(21);
      dims = { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
    } else if (chunk === 'VP8 ' && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      dims = { w, h };
    }
  } catch {}
  return { riff, webp, chunk, dims };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert psd to webp/i.test(h), `heading is "Convert PSD to WebP" (got: ${h.trim()})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', accept: i.getAttribute('accept') || '',
    }));
    const body = document.body.innerText || '';
    return { btns, inputs, hasPsdHint: /PSD \(/.test(body), hasWebP: /WebP/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.psd|photoshop/i.test(i.accept || '')), 'PSD file upload input present');
  t.assert(controls.hasPsdHint, 'page shows PSD source hint');
  t.assert(controls.hasWebP, 'page mentions WebP target');
  t.assert((controls.btns || []).some((b) => /choose psd/i.test(b)), 'Choose PSD button present');
  t.assert((controls.btns || []).some((b) => /convert psd to webp/i.test(b)), 'Convert PSD to WebP primary button present');
  t.assert((controls.inputs || []).some((i) => i.name === 'width') && (controls.inputs || []).some((i) => i.name === 'height') && (controls.inputs || []).some((i) => i.name === 'quality'), 'width/height/quality fields present');

  // Custom realistic PSD input: real fixture copied under a distinctive customer filename
  const srcPsd = path.join(process.cwd(), 'tests/fixtures/image-tools/layers.psd');
  const customName = 'custom-psd-webp-qa9182.psd';
  const customPath = path.join(t.fixtures, customName);
  t.assert(fs.existsSync(srcPsd), `real PSD fixture exists at ${srcPsd}`);
  if (!fs.existsSync(srcPsd)) return;
  fs.copyFileSync(srcPsd, customPath);
  const psdBuf = fs.readFileSync(customPath);
  const magic = psdBuf.subarray(0, 4).toString('ascii');
  const psdH = psdBuf.readUInt32BE(14);
  const psdW = psdBuf.readUInt32BE(18);
  t.note(`custom psd: ${customPath} ${psdBuf.length}B magic=${magic} header ${psdW}x${psdH}`);
  t.assert(magic === '8BPS', `custom input is real PSD (8BPS magic, got "${magic}")`);
  t.assert(psdBuf.length === 908, `custom PSD is the 908-byte fixture copy (got ${psdBuf.length})`);
  t.assert(psdW === 48 && psdH === 24, `PSD header dimensions 48x24 (got ${psdW}x${psdH})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 24; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert psd to webp/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnPresent: !!btn, btnDisabled: btn ? btn.disabled : null };
    }, customName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom PSD filename is shown/recognized');

  // Custom parameter change distinct from defaults: resize 48x24 -> fit 24x12, quality 80
  await t.fill('width', '24');
  await t.fill('height', '12');
  await t.fill('quality', '80');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.note(`custom options: width=${wVal} height=${hVal} quality=${qVal}`);
  t.assert(wVal === '24' && hVal === '12' && qVal === '80', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert psd to webp/i);
  t.note('clicked Convert PSD to WebP');

  // Poll until output reflects OUR custom input (custom .webp name + download link), not placeholder
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 120), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsCustomWebp: /custom-psd-webp-qa9182\.webp/i.test(txt),
        ready: /ready to download/i.test(txt),
        snippet: txt.slice(Math.max(0, txt.indexOf('Your result')), Math.max(0, txt.indexOf('Your result')) + 400),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, info }; break; }
    if (info && info.mentionsCustomWebp && info.dl) { settled = { kind: 'output', info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom PSD (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  if (!settled || settled.kind !== 'output') {
    const errNow = await t.errorText().catch(() => '');
    t.assert(false, `no WebP output after poll; err="${errNow}"`);
    return;
  }

  const bodyAfter = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const idxRes = bodyAfter.indexOf('custom-psd-webp-qa9182.webp');
  t.note(`result around custom webp: ${bodyAfter.slice(Math.max(0, idxRes - 20), idxRes + 220)}`);
  t.assert(idxRes >= 0, 'result row shows custom-psd-webp-qa9182.webp derived from uploaded file');
  t.assert(/24\s*[×x]\s*12/.test(bodyAfter.slice(idxRes >= 0 ? idxRes : 0, (idxRes >= 0 ? idxRes : 0) + 200)), 'result caption shows 24x12 dimensions');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'a download was captured via clickDownloadLink()+saveDownloads()');
  t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(dl.length > 0 && dl.some((d) => /\.webp$/i.test(d.name || '')), `download filename ends .webp (got ${dl.map((d) => d.name).join(',')})`);
  t.assert(dl.length > 0 && dl.some((d) => d.magic === 'webp'), `download harness magic is webp (got ${dl.map((d) => d.magic).join(',')})`);

  const entry = dl.find((d) => /\.webp$/i.test(d.name || '')) || dl[0];
  if (entry) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'psd-to-webp', entry.name);
    t.assert(fs.existsSync(p), `downloaded WebP exists on disk: ${p}`);
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      const info = webpInfo(buf);
      t.note(`webp header: ${JSON.stringify(info)} bytes=${buf.length} hex=${buf.subarray(0, 20).toString('hex')}`);
      t.assert(info && info.riff === 'RIFF' && info.webp === 'WEBP', `RIFF/WEBP magic present (riff=${info && info.riff}, webp=${info && info.webp}, chunk=${info && info.chunk})`);
      t.assert(buf.length > 50, `WebP download >50 bytes (got ${buf.length})`);
      t.assert(info && info.dims && info.dims.w === 24 && info.dims.h === 12, `WebP dimensions match custom 24x12 (got ${info && info.dims ? info.dims.w + 'x' + info.dims.h : 'none'})`);
    }
  }
}
