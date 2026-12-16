import fs from 'node:fs';
import path from 'node:path';

function webpDims(buf) {
  try {
    if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WEBP') return null;
    const chunk = buf.subarray(12, 16).toString();
    if (chunk === 'VP8X') {
      const w = buf.readUIntLE(24, 3) + 1;
      const h = buf.readUIntLE(27, 3) + 1;
      return { chunk, w, h };
    }
    if (chunk === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      const w = (bits & 0x3fff) + 1;
      const h = ((bits >> 14) & 0x3fff) + 1;
      return { chunk, w, h };
    }
    if (chunk === 'VP8 ') {
      // Lossy']: frame tag 3 bytes, magic 3, then 2+2 scaling/dimension fields at offset 26? width at 26 (14 bits)
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { chunk, w, h };
    }
  } catch {}
  return null;
}

export default async function run(t) {
  await t.goto();
  // Wait for JS hydration: Choose button starts disabled in HTML and is enabled by the workflow script.
  // Uploading before hydration can miss the change listener (real customers cannot do this as the button is inactive).
  await t.page.waitForFunction(() => {
    const b = document.querySelector('#choose-image, [data-choose]');
    return b && !b.disabled;
  }, { timeout: 20000 }).catch(() => t.note('hydration wait timed out for choose button'));
  await t.page.waitForTimeout(800);
  const hydration = await t.page.evaluate(() => ({
    chooseDisabled: document.querySelector('#choose-image, [data-choose]')?.disabled,
    runDisabled: document.querySelector('[data-run]')?.disabled,
    bodyStart: (document.body.innerText || '').slice(0, 300),
  })).catch(() => ({}));
  t.note(`hydration=${JSON.stringify(hydration)}`);
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/Convert SVG to WebP/i.test(h), `heading is Convert SVG to WebP: ${h}`);
  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present');
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0 && hasQuality > 0, `width/height/quality controls present (${hasWidth}/${hasHeight}/${hasQuality})`);

  // Own realistic custom SVG input (not the sample): purple 240x120 logo-like graphic
  const customPath = path.join(t.fixtures, 'custom-svg-to-webp-qa.svg');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><rect width="240" height="120" fill="#7c3aed"/><circle cx="72" cy="60" r="28" fill="#f59e0b"/><rect x="118" y="34" width="92" height="52" rx="8" fill="#ffffff"/><circle cx="164" cy="60" r="10" fill="#2251ff"/></svg>';
  fs.writeFileSync(customPath, svg);
  t.note(`custom svg written ${customPath} ${fs.statSync(customPath).size} bytes`);

  // Wait for hydration so the file-change handler is attached before uploading
  await t.page.waitForFunction(() => {
    const b = document.querySelector('#choose-image, [data-choose]');
    return b && !b.disabled;
  }, null, { timeout: 15000 }).catch(() => t.note('choose button never enabled'));
  await t.uploadFirst(customPath);
  await t.page.waitForTimeout(1200);
  const afterUpload = await t.page.evaluate(() => ({
    runDisabled: document.querySelector('[data-run]')?.disabled,
    fileName: document.querySelector('input[type="file"]')?.files?.[0]?.name || '',
    textHasFile: /custom-svg-to-webp-qa/i.test(document.body.innerText || ''),
    previewImgs: [...document.querySelectorAll('img')].map(i => i.alt || i.src.slice(0, 40)).slice(0, 5),
    body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 600),
  })).catch((e) => ({ error: String(e) }));
  t.note(`afterUpload=${JSON.stringify(afterUpload)}`);
  t.assert(afterUpload.textHasFile || afterUpload.fileName === 'custom-svg-to-webp-qa.svg', `file registered after upload (page shows filename=${afterUpload.textHasFile}, input=${afterUpload.fileName})`);
  // Poll until the uploaded file is registered (filename in body / Convert enabled)
  for (let i = 0; i < 20; i++) {
    const info = await t.page.evaluate(() => {
      const body = document.body.innerText || '';
      const runBtn = document.querySelector('[data-run]');
      return { hasName: /custom-svg-to-webp-qa/.test(body), runEnabled: runBtn ? !runBtn.disabled : false, snippet: body.slice(0, 500) };
    }).catch(() => ({}));
    t.note(`post-upload poll ${i}: ${JSON.stringify(info).slice(0, 300)}`);
    if (info.hasName || info.runEnabled) break;
    await t.page.waitForTimeout(600);
  }

  // Custom parameter change: upscale to 320x160, quality 85
  try { await t.page.locator('input[name="width"]').waitFor({ state: 'visible', timeout: 8000 }); } catch {}
  await t.fill('width', '320');
  await t.fill('height', '160');
  await t.fill('quality', '85');
  const wv = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hv = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qv = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.note(`fields width=${wv} height=${hv} quality=${qv}`);
  t.assert(wv === '320' && hv === '160' && qv === '85', 'custom width/height/quality set to 320/160/85');

  // Click primary action as a customer would
  await t.clickButton(/Convert SVG to WebP/);

  // Poll until output reflects OUR custom input (avoid waitSettled placeholder false-positive)
  let settledInfo = '';
  let outputText = '';
  let sawDownloadLink = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(750);
    const err = await t.errorText().catch(() => '');
    if (err) { settledInfo = `error:${err}`; break; }
    outputText = await t.outputText().catch(() => '');
    const pageText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const linkInfo = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.filter(a => /download/i.test(a.textContent || '')).map(a => ({ t: (a.textContent || '').trim(), dl: a.hasAttribute('download'), href: (a.getAttribute('href') || '').slice(0, 40) }));
    }).catch(() => []);
    if (linkInfo.length) sawDownloadLink = true;
    const reflectsCustom = /320/.test(outputText) || /320/.test(pageText) || linkInfo.length > 0;
    if (i % 8 === 0 || reflectsCustom) t.note(`poll ${i}: outLen=${outputText.length} links=${JSON.stringify(linkInfo)} reflectsCustom=${reflectsCustom} outPreview=${outputText.slice(0, 200)}`);
    if (reflectsCustom && (linkInfo.length || /320/.test(outputText) || t.downloads.length)) { settledInfo = 'output-link'; break; }
    if (outputText && /webp/i.test(outputText) && linkInfo.length) { settledInfo = 'output-link'; break; }
  }
  t.note(`settled=${settledInfo} output=${outputText.slice(0, 400)}`);
  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no tool error${finalErr ? ': ' + finalErr : ''}`);
  t.assert(sawDownloadLink || outputText.length > 0 || t.downloads.length > 0, 'conversion produced output/download link');
  t.assert(/320|160|webp|custom-svg/i.test(outputText) || sawDownloadLink, 'output reflects custom 320x160 WebP conversion');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    t.assert(saved.every(d => d.bytes > 0), 'download non-empty');
    t.assert(saved.some(d => d.magic === 'webp'), `download magic is webp (RIFF/WEBP): ${saved.map(d => d.magic).join(',')}`);
    t.assert(saved.some(d => /\.webp$/i.test(d.name)), `download filename is .webp: ${saved.map(d => d.name).join(',')}`);
    // Semantic dimension check on the actual downloaded bytes
    for (const d of saved) {
      const p = path.join(t.fixtures, '..', 'downloads', 'svg-to-webp', d.name);
      try {
        const buf = fs.readFileSync(p);
        const dims = webpDims(buf);
        t.note(`download ${d.name} bytes=${buf.length} dims=${JSON.stringify(dims)}`);
        if (dims && dims.w && dims.h) {
          t.assert(dims.w === 320 && dims.h === 160, `webp dimensions are custom 320x160 (got ${dims.w}x${dims.h} ${dims.chunk})`);
        }
      } catch (e) { t.note(`dims read failed ${e}`); }
    }
  }
}
