import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/DNG/i.test(h) && /AVIF/i.test(h), `page heading is DNG to AVIF: ${h}`);

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    const fields = [...document.querySelectorAll('input[name="width"],input[name="height"],input[name="quality"]')].map((el) => el.getAttribute('name'));
    return {
      fileAccept: file ? (file.getAttribute('accept') || '') : '',
      hasFile: !!file,
      btns,
      fields,
      bodyHasDng: /DNG/i.test(document.body.innerText || ''),
    };
  }).catch(() => ({ fileAccept: '', hasFile: false, btns: [], fields: [], bodyHasDng: false }));
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.hasFile, 'file input present');
  t.assert(/\.dng|dng/i.test(controls.fileAccept), `file input accepts DNG: ${controls.fileAccept}`);
  t.assert(controls.btns.some((b) => /Convert DNG to AVIF/i.test(b)), `primary Convert DNG to AVIF button present: ${controls.btns.join('|')}`);

  const dngPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/bayer.dng';
  const dngExists = fs.existsSync(dngPath);
  t.assert(dngExists, `real Bayer DNG fixture exists: ${dngPath}`);
  if (!dngExists) { t.blocked('repo DNG fixture missing'); return; }
  const dngBytes = fs.statSync(dngPath).size;
  t.note(`dng bytes: ${dngBytes}`);

  // Custom realistic use case: upload own DNG, resize to 48x32, quality 60 (not defaults / not Try sample)
  await t.uploadFirst(dngPath);
  await t.page.waitForTimeout(900);
  const afterUpload = await t.page.evaluate(() => {
    const label = document.querySelector('[data-wb-file-label]');
    return {
      label: label ? (label.textContent || '').trim() : '',
      textHasBayer: /bayer\.dng/i.test(document.body.innerText || ''),
    };
  }).catch(() => ({ label: '', textHasBayer: false }));
  t.note(`after upload: ${JSON.stringify(afterUpload)}`);
  t.assert(afterUpload.textHasBayer || /bayer/i.test(afterUpload.label), 'uploaded bayer.dng reflected in page');

  let expectedW = 96, expectedH = 64, resized = false;
  if (controls.fields.includes('width') && controls.fields.includes('height')) {
    try {
      await t.fill('width', '48');
      await t.fill('height', '32');
      if (controls.fields.includes('quality')) await t.fill('quality', '60');
      resized = true; expectedW = 48; expectedH = 32;
      t.note('filled custom width=48 height=32 quality=60');
    } catch (e) {
      t.note(`fill custom fields failed: ${String(e).slice(0, 200)}`);
    }
  } else {
    t.note('no width/height fields found; will expect original 96x64');
  }
  t.assert(resized, 'custom resize fields used (width/height present and filled)');

  await t.clickButton(/Convert DNG to AVIF/i);

  // Poll until real result (not placeholder in [data-wb-output])
  let pollInfo = null, errText = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    errText = await t.errorText().catch(() => '');
    if (errText) break;
    pollInfo = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? (out.textContent || '').trim() : '';
      const links = [...document.querySelectorAll('a')].filter((a) => /download/i.test(a.textContent || ''));
      const dl = links.find((a) => a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'));
      const statusEl = document.querySelector('[data-wb-status]');
      return {
        outText: outText.slice(0, 400),
        isPlaceholder: /Enter input or click Try sample/i.test(outText),
        hasDownload: !!dl,
        downloadName: dl ? (dl.getAttribute('download') || dl.textContent || '').trim() : '',
        downloadHrefStartsBlob: dl ? (dl.getAttribute('href') || '').startsWith('blob:') : false,
        status: statusEl ? (statusEl.textContent || '').trim() : '',
      };
    }).catch(() => null);
    if (pollInfo && pollInfo.hasDownload && !pollInfo.isPlaceholder) break;
    await t.page.waitForTimeout(600);
  }
  t.note(`poll: ${JSON.stringify(pollInfo)} err=${errText}`);
  t.assert(!errText, `no tool error after convert${errText ? ': ' + errText : ''}`);
  t.assert(!!pollInfo && pollInfo.hasDownload && !pollInfo.isPlaceholder, 'real download result appeared (not placeholder)');
  t.assert(!!pollInfo && /bayer.*\.avif/i.test(pollInfo.downloadName), `download is bayer.avif: ${pollInfo && pollInfo.downloadName}`);

  // Semantic verify via decoded blob dimensions in-page (proves custom 48x32 applied)
  const decoded = await t.page.evaluate(async () => {
    const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.getAttribute('href') || '').startsWith('blob:'));
    if (!a) return { ok: false, reason: 'no blob download link' };
    try {
      const blob = await (await fetch(a.href)).blob();
      const header = new Uint8Array(await blob.slice(4, 12).arrayBuffer());
      const headerStr = [...header].map((c) => String.fromCharCode(c)).join('');
      let w = 0, h = 0, decodeErr = '';
      try {
        const bmp = await createImageBitmap(blob);
        w = bmp.width; h = bmp.height; bmp.close && bmp.close();
      } catch (e) { decodeErr = String(e).slice(0, 200); }
      if (!w) {
        // fallback via Image decode
        await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => { w = img.naturalWidth; h = img.naturalHeight; resolve(); };
          img.onerror = () => reject(new Error('img decode failed'));
          img.src = a.href;
        });
      }
      return { ok: true, size: blob.size, type: blob.type, headerStr, width: w, height: h, decodeErr };
    } catch (e) { return { ok: false, reason: String(e).slice(0, 300) }; }
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`decoded: ${JSON.stringify(decoded)}`);
  t.assert(decoded.ok && decoded.size > 0, `AVIF blob non-empty: ${JSON.stringify(decoded)}`);
  t.assert(/ftyp/.test(decoded.headerStr || '') && /(avif|avis|mif1|miaf)/i.test(decoded.headerStr || ''), `AVIF ftyp magic: ${(decoded.headerStr || '')}`);
  t.assert(decoded.width === expectedW && decoded.height === expectedH, `decoded dimensions ${decoded.width}x${decoded.height} === expected ${expectedW}x${expectedH} (custom resize from 96x64)`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved.some((d) => d.bytes > 0 && /\.avif$/i.test(d.name)), `downloaded .avif non-empty: ${JSON.stringify(saved)}`);
  if (saved.length) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'dng-to-avif', saved[0].name);
    if (fs.existsSync(dest)) {
      const buf = fs.readFileSync(dest);
      const brand = buf.subarray(4, 12).toString('latin1');
      t.note(`file magic brand bytes 4-12: ${brand} size=${buf.length}`);
      t.assert(buf.length > 0 && brand.includes('ftyp') && /(avif|avis|mif1|miaf)/i.test(brand), `saved file AVIF magic: ${brand} bytes=${buf.length}`);
    } else {
      t.assert(false, `saved download file not found at ${dest}`);
    }
  }
}
