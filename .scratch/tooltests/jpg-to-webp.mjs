import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // ---------- Generate a REAL custom JPG (own input, distinct dims/colours) in-browser ----------
  // 342x214, blue gradient + white band + amber circle labelled QAJPG7741.
  // Canvas is created on the blank harness page before navigating to the tool.
  const W = 342, H = 214;
  let jpgB64 = null;
  try {
    jpgB64 = await t.page.evaluate(async ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#2251ff'; ctx.fillRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#2251ff'); grad.addColorStop(1, '#00a9f4');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(20, 88, 200, 34); // white band
      ctx.fillStyle = '#102040'; ctx.font = '700 26px sans-serif';
      ctx.fillText('QAJPG7741', 28, 104);
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(292, 162, 28, 0, Math.PI * 2); ctx.fill();
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
      if (!blob) return null;
      return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    }, [W, H]);
  } catch (e) {
    t.note(`custom JPG generation failed: ${String(e).slice(0, 300)}`);
  }

  const customName = 'custom-jpg-to-webp-qa7741.jpg';
  const customPath = path.join(t.fixtures, customName);
  let usePath = customPath;
  if (jpgB64) {
    fs.writeFileSync(customPath, Buffer.from(jpgB64, 'base64'));
    const buf = fs.readFileSync(customPath);
    t.note(`custom JPG bytes=${buf.length} magic=${buf[0].toString(16)}${buf[1].toString(16)}`);
    t.assert(buf.length > 2000 && buf[0] === 0xff && buf[1] === 0xd8, `generated real custom JPG ${W}x${H}, ${buf.length} bytes, JPEG magic`);
  } else {
    usePath = 'photo.jpg';
    t.note('falling back to photo.jpg fixture (320x200)');
  }

  // ---------- (1) Open page, verify heading/controls ----------
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/convert jpg to webp/i.test(heading), `heading is "Convert JPG to WebP" (got: ${heading.trim()})`);

  const ctrl = await t.page.evaluate(() => ({
    fileAccept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    btnText: (document.querySelector('button[data-run]')?.textContent || [...document.querySelectorAll('button')].find((b) => /convert jpg to webp/i.test(b.textContent || ''))?.textContent || '').trim(),
    hasW: !!document.querySelector('input[name="width"]'),
    hasH: !!document.querySelector('input[name="height"]'),
    hasQ: !!document.querySelector('input[name="quality"]'),
    inputs: [...document.querySelectorAll('input')].map((i) => `${i.type}:${i.getAttribute('name') || ''}:${i.id || ''}`),
  })).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(ctrl)}`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'JPG/WebP file picker present');
  t.assert(/jpg|jpeg|image\/jpeg/i.test(ctrl.fileAccept || ''), `file picker accepts JPG (accept=${ctrl.fileAccept})`);
  t.assert(/convert jpg to webp/i.test(ctrl.btnText || ''), `primary "Convert JPG to WebP" button present (got: ${ctrl.btnText})`);
  t.assert(ctrl.hasW && ctrl.hasH, `width/height fields present (w=${ctrl.hasW} h=${ctrl.hasH})`);
  // quality is expected for sibling converters; record but only assert-fill if present
  t.note(`quality field present: ${ctrl.hasQ}`);

  // ---------- (2) PRIMARY custom use case: upload MY JPG, custom resize 171x107 (=half of 342x214), quality 82 if present ----------
  const targetW = jpgB64 ? 171 : 160;
  const targetH = jpgB64 ? 107 : 100;
  await t.uploadFirst([usePath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  const expectedName = jpgB64 ? customName : 'photo.jpg';
  for (let i = 0; i < 20; i++) {
    const has = await t.page.evaluate((n) => new RegExp(n.replace(/\./g, '\\.').replace(/\[/g, '\\['), 'i').test(document.body.innerText || '') || (document.body.innerText || '').includes(n), expectedName).catch(() => false);
    // simpler substring check as fallback
    const has2 = await t.page.evaluate((n) => (document.body.innerText || '').includes(n.split('.')[0]), expectedName).catch(() => false);
    if (has || has2) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, `uploaded ${expectedName} filename shown/recognized`);

  try { await t.fill('width', String(targetW)); } catch (e) { t.note(`fill width failed: ${String(e).slice(0,200)}`); }
  try { await t.fill('height', String(targetH)); } catch (e) { t.note(`fill height failed: ${String(e).slice(0,200)}`); }
  if (ctrl.hasQ) {
    try { await t.fill('quality', '82'); } catch (e) { t.note(`fill quality failed: ${String(e).slice(0,200)}`); }
  }
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const qVal = ctrl.hasQ ? await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '') : '(no quality field)';
  t.note(`custom options: width=${wVal} height=${hVal} quality=${qVal}`);
  t.assert(wVal === String(targetW) && hVal === String(targetH), `custom resize entered ${targetW}x${targetH} (got ${wVal}x${hVal})`);
  if (ctrl.hasQ) t.assert(qVal === '82', `custom quality 82 entered (got ${qVal})`);

  // ---------- (3) Run tool like a customer ----------
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert jpg to webp/i }).first();
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click via getByRole failed: ${String(e).slice(0, 300)}`);
    try { await t.clickButton(/Convert JPG to WebP/i); clicked = true; } catch (e2) { t.note(`clickButton fallback failed: ${String(e2).slice(0,200)}`); }
  }
  t.assert(clicked, 'clicked primary Convert JPG to WebP button');

  // Poll until output reflects OUR custom conversion, not placeholder / waitSettled false-positive
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 180), download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 80) } : null,
        mentionsWebp: /\.webp/i.test(txt),
        mentionsCustom: /custom-jpg-to-webp-qa7741|photo\.jpg/i.test(txt),
        mentionsDims: /171|160/.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, info }; break; }
    if (info && info.dl && (info.dl.href.startsWith('blob:') || info.dl.download) && (info.mentionsWebp || /\.webp/i.test(info.dl.download || ''))) { settled = { kind: 'output', out: await t.outputText().catch(() => ''), info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled).slice(0, 700)}`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  t.assert(settled && settled.kind === 'output', 'conversion produced WebP output/download reflecting custom input');

  // ---------- (4) Download + semantic verification ----------
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  const webpEntries = saved.filter((d) => /\.webp$/i.test(d.name || ''));
  t.assert(webpEntries.length > 0, `WebP download captured (got ${saved.map((d) => d.name).join(',')})`);
  if (!webpEntries.length) return;

  const d = webpEntries[webpEntries.length - 1];
  t.assert(d.bytes > 500, `WebP download non-empty >500 bytes (${d.bytes} bytes, name=${d.name})`);
  t.assert(d.magic === 'webp', `download magic is webp/RIFF (got ${d.magic})`);
  if (jpgB64) t.assert(/custom-jpg-to-webp-qa7741/i.test(d.name || '') || /webp/i.test(d.name || ''), `download filename derived from custom input (got ${d.name})`);

  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'jpg-to-webp');
  const fpath = path.join(dlDir, d.name);
  t.assert(fs.existsSync(fpath), `downloaded WebP readable at ${fpath}`);
  if (!fs.existsSync(fpath)) return;
  const buf = fs.readFileSync(fpath);
  const riff = buf.length >= 12 ? buf.subarray(0, 4).toString() : '';
  const webpTag = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
  t.note(`webp header RIFF=${riff} tag=${webpTag} bytes=${buf.length}`);
  t.assert(riff === 'RIFF' && webpTag === 'WEBP', `direct header check RIFF/WEBP (got ${riff}/${webpTag})`);
  t.assert(buf.length > 500, `WebP bytes >500 (got ${buf.length})`);

  // Decode in-browser: verify custom resized dims + our colours (blue TL, amber circle at half-scale)
  const decoded = await t.page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/webp' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0);
    const px = (x, y) => { const d = ctx.getImageData(Math.min(x, bmp.width - 1), Math.min(y, bmp.height - 1), 1, 1).data; return [d[0], d[1], d[2]]; };
    return { w: bmp.width, h: bmp.height, tl: px(6, 6), circ: px(Math.round(bmp.width * 292 / 342), Math.round(bmp.height * 162 / 214)), band: px(Math.round(bmp.width * 40 / 342), Math.round(bmp.height * 105 / 214)) };
  }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`decoded WebP: ${JSON.stringify(decoded)}`);
  t.assert(decoded && decoded.w === targetW && decoded.h === targetH, `output resized to custom ${targetW}x${targetH} (got ${decoded?.w}x${decoded?.h})`);
  if (decoded && decoded.tl) {
    const [r, g, b] = decoded.tl;
    t.assert(b > r + 40 && b > 120, `top-left pixel blue-ish from custom JPG r=${r} g=${g} b=${b}`);
  }
  if (decoded && decoded.circ && jpgB64) {
    const [r, g, b] = decoded.circ;
    t.assert(r > 150 && g > 70 && g < 220 && b < 110, `amber circle pixel preserved r=${r} g=${g} b=${b}`);
  }
  await t.screenshot().catch(() => {});
}
