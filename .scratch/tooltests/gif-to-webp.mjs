import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/Convert GIF to WebP/i.test(h), `heading is Convert GIF to WebP: ${h.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (${fileCount})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Choose GIF|Source image/i.test(bodyText), 'choose GIF control visible');
  const qualityPresent = await t.page.locator('input[name="quality"]').count();
  t.assert(qualityPresent > 0, `WebP quality field present in DOM (count=${qualityPresent})`);
  t.note(`initial body snippet: ${bodyText.slice(0, 400).replace(/\n+/g, ' | ')}`);

  // Field presence (by name attr as harness fill expects, else label)
  const fieldInfo = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, select, textarea')].map((e) => ({
      tag: e.tagName, type: e.getAttribute('type'), name: e.getAttribute('name'), id: e.id,
      placeholder: e.getAttribute('placeholder'), aria: e.getAttribute('aria-label'),
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { els, btns };
  });
  t.note(`fields=${JSON.stringify(fieldInfo.els)} buttons=${JSON.stringify(fieldInfo.btns)}`);
  t.assert(fieldInfo.btns.some((b) => /Convert GIF to WebP/i.test(b)), `primary Convert button present: ${fieldInfo.btns.join(', ')}`);

  // OWN realistic input: animated 96x64 GIF (3 frames), not the 1x1 sample.gif / Try sample
  const gifPath = '/Users/sai/Documents/Scribbleminds/.scratch/fixtures/custom-anim.gif';
  t.assert(fs.existsSync(gifPath), `custom fixture exists: ${gifPath}`);
  if (fs.existsSync(gifPath)) {
    const b = fs.readFileSync(gifPath);
    t.note(`custom-anim.gif bytes=${b.length} header=${b.subarray(0, 6).toString()} dims=${b.readUInt16LE(6)}x${b.readUInt16LE(8)}`);
    t.assert(b.subarray(0, 6).toString().startsWith('GIF8'), 'custom input is a real GIF');
  }

  await t.uploadFirst([gifPath]);
  await t.page.waitForTimeout(800);

  // Custom parameter change: resize to 48x32 (half of 96x64) + quality 80, as a customer would
  async function fillByName(name, value) {
    const sel = `input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`;
    if (await t.page.locator(sel).count()) { await t.fill(name, value); return true; }
    return false;
  }
  let filled = false;
  try {
    const w = await fillByName('width', '48');
    const hh = await fillByName('height', '32');
    const q = await fillByName('quality', '80');
    const vals = await t.page.evaluate(() => [...document.querySelectorAll('input')].map((e) => `${e.name || e.id || e.type}=${e.value}`));
    t.note(`after fill w=${w} h=${hh} q=${q} inputs=${vals.join(',')}`);
    filled = w && hh;
  } catch (e) {
    t.note(`fill attempt error: ${String(e).slice(0, 300)}`);
  }
  if (!filled) {
    // Fallback via labels / number inputs in DOM order (width, height, quality)
    try {
      const nums = t.page.locator('input[type="number"]');
      const n = await nums.count();
      t.note(`number inputs count=${n}`);
      if (n >= 3) { await nums.nth(0).fill('48'); await nums.nth(1).fill('32'); await nums.nth(2).fill('80'); filled = true; }
      else if (n >= 2) { await nums.nth(0).fill('48'); await nums.nth(1).fill('32'); filled = true; }
    } catch (e) { t.note(`fallback fill error: ${String(e).slice(0, 300)}`); }
  }
  t.assert(filled, 'custom width=48 height=32 fields filled');

  await t.clickButton(/Convert GIF to WebP/i);

  // Poll until output reflects OUR custom input (48 / webp / custom-anim), not placeholder
  let settledOut = '';
  let hasDl = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    settledOut = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    const links = await t.page.evaluate(() => [...document.querySelectorAll('a[download]')].map((a) => `${(a.textContent||'').trim()} download=${a.getAttribute('download')}`));
    if (i % 6 === 0) t.note(`poll ${i}: out=${settledOut.slice(0,200)} hasDl=${hasDl} links=${links.join(' ; ')}`);
    if (hasDl && (/48/.test(settledOut) || /custom-anim/i.test(settledOut) || /\.webp/i.test(settledOut) || links.some((s) => /custom-anim\.webp/i.test(s)))) break;
    if (hasDl && i > 20) break;
  }
  t.note(`settledOut=${settledOut.slice(0, 500)} hasDl=${hasDl}`);
  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no tool error${errFinal ? ': ' + errFinal : ''}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  // wait for download event captured by harness
  await t.page.waitForTimeout(1200);
  const dl = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(dl.length > 0 && dl[0].magic === 'webp', `download magic is webp (got ${dl[0]?.magic})`);
  t.assert(dl.length > 0 && /\.webp$/i.test(dl[0].name), `download filename ends .webp (${dl[0]?.name})`);
  t.assert(dl.length > 0 && /custom-anim/i.test(dl[0].name), `download filename derived from custom input custom-anim (${dl[0]?.name})`);

  // Semantic WebP checks on the actual downloaded bytes
  if (dl.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'gif-to-webp', dl[0].name);
    if (fs.existsSync(dest)) {
      const buf = fs.readFileSync(dest);
      t.assert(buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP', 'bytes are RIFF....WEBP');
      const s = buf.toString('latin1');
      const anmf = (s.match(/ANMF/g) || []).length;
      t.note(`webp bytes=${buf.length} ANMFcount=${anmf} hasVP8X=${s.includes('VP8X')} hasANIM=${s.includes('ANIM')}`);
      t.assert(s.includes('ANMF'), 'animated WebP preserved (ANMF frame chunks present)');
      // VP8X canvas size if present: RIFF(12) + chunk hdr(8) = flags at 20, w-1 at 24, h-1 at 27
      if (s.includes('VP8X')) {
        const w = buf.readUIntLE(24, 3) + 1;
        const hgt = buf.readUIntLE(27, 3) + 1;
        t.note(`VP8X canvas ${w}x${hgt}`);
        t.assert(w === 48 && hgt === 32, `output canvas is custom 48x32 (got ${w}x${hgt})`);
      } else {
        t.note('no VP8X chunk; skipping canvas check');
      }
    } else {
      t.note(`downloaded file not found at ${dest}, listing=${fs.existsSync(path.dirname(dest)) ? fs.readdirSync(path.dirname(dest)).join(',') : 'no dir'}`);
      t.assert(false, 'downloaded file readable on disk for semantic check');
    }
  }
  t.assert(settledOut.length > 0 || hasDl, `result area reflects conversion: ${settledOut.slice(0, 120)}`);
}
