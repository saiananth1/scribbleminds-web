import fs from 'node:fs';
import path from 'node:path';

function writeCustomWav(filePath, seconds = 2.5, freq = 880, sr = 22050) {
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, i / 800, (len - i) / 800);
    // Sweep second half to 1320 Hz so spectrogram has a visible pitch change; pure envelope keeps 880 dominant first half.
    const f = t < seconds / 2 ? freq : freq * 1.5;
    const v = Math.sin(2 * Math.PI * f * t) * 0.5 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
  return buf.length;
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Audio Spectrogram/i.test(heading), `heading is Audio Spectrogram: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(/frequency|frequencies|pitch/i.test(bodyText), 'page copy mentions frequencies/pitch');
  t.assert(/Audio Spectrogram/i.test(bodyText), 'Audio Spectrogram action/copy present');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `at least 1 file input present (found ${fileCount})`);

  // PRIMARY real use case (custom upload, not Try sample alone):
  // Generate OUR OWN realistic WAV: 2.5s 880Hz(+1320Hz second half) tone.
  // Distinct from harness fixture (1.2s 440Hz) and Try-sample (1.2s 440/660Hz),
  // so meta "first 2.5s" and download stem prove our file was processed.
  const customName = 'custom-spectrogram-880.wav';
  const customPath = path.join(t.fixtures, customName);
  const customBytes = writeCustomWav(customPath, 2.5, 880, 22050);
  t.note(`custom wav written: ${customPath} bytes=${customBytes}`);
  t.assert(customBytes > 100000, `custom wav fixture plausible size >100k (${customBytes})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(700);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(new RegExp(customName.replace(/\./g, '\\.'), 'i').test(afterUpload), 'uploaded filename custom-spectrogram-880.wav shown in workspace');

  // Run the way a customer would: click primary action button.
  let clicked = false;
  try {
    await t.clickButton(/Audio Spectrogram/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Audio Spectrogram failed: ${String(e.message || e).slice(0, 200)}`);
    try {
      await t.page.getByRole('button', { name: /Audio Spectrogram/i }).first().click();
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked Audio Spectrogram primary button');

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder).
  let output = '';
  let meta = '';
  let fullText = '';
  let hasDownloadLink = false;
  let hasImgPreview = false;
  for (let i = 0; i < 60; i++) {
    const snap = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const anchors = [...document.querySelectorAll('a')];
      return {
        output: out ? (out.textContent || '').trim() : '',
        meta: m ? (m.textContent || '').trim() : '',
        hasDownloadLink: anchors.some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        hasImgPreview: !!document.querySelector('[data-wb-output] img'),
      };
    }).catch(() => ({ output: '', meta: '', hasDownloadLink: false, hasImgPreview: false }));
    output = snap.output;
    meta = snap.meta;
    hasDownloadLink = snap.hasDownloadLink;
    hasImgPreview = snap.hasImgPreview;
    fullText = await t.page.locator('body').innerText().catch(() => '');
    const placeholderGone = !/Enter input or click Try sample/i.test(output);
    // Require our semantic marker before breaking, so we don't race default/placeholder output
    if (/Spectrogram of the first 2\.5s/i.test(`${meta} ${output} ${fullText}`)) break;
    if (placeholderGone && (meta || hasDownloadLink) && i > 20) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`poll done: hasDownloadLink=${hasDownloadLink} hasImgPreview=${hasImgPreview}`);
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 800)}`);

  const err = await t.errorText().catch(() => '');
  const hay = `${output}\n${meta}\n${fullText}`;

  t.assert(!err, `no tool error shown (${err || 'none'})`);
  t.assert(/Spectrogram of the first 2\.5s/i.test(hay), `meta/output reflects OUR 2.5s custom wav (meta: ${meta})`);
  t.assert(/2048-point FFT/i.test(hay), `meta mentions 2048-point FFT (meta: ${meta})`);
  t.assert(/log frequency/i.test(hay), `meta mentions log frequency (meta: ${meta})`);
  t.assert(hasDownloadLink, 'download link for spectrogram PNG present');
  t.assert(hasImgPreview, 'image preview rendered for spectrogram PNG');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');

  // Download verification
  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${hadLink}`);
  await t.page.waitForTimeout(1000);
  let dl = await t.saveDownloads();
  t.note(`downloads after click: ${JSON.stringify(dl)}`);

  if (!dl.length) {
    const clicked2 = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /download/i.test(x.textContent || '') && (x.hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      if (a) { a.click(); return true; }
      return false;
    }).catch(() => false);
    t.note(`fallback anchor click: ${clicked2}`);
    await t.page.waitForTimeout(1000);
    dl = await t.saveDownloads();
    t.note(`downloads after fallback: ${JSON.stringify(dl)}`);
  }

  t.assert(dl.length > 0, `at least one download captured (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => /custom-spectrogram-880-spectrogram\.png/i.test(d.name || '')), `download filename is custom-spectrogram-880-spectrogram.png (got ${dl.map((d) => d.name).join(', ')})`);
    t.assert(dl.some((d) => d.magic === 'png'), `download magic is png (got ${dl.map((d) => d.magic).join(', ')})`);
    t.assert(dl.some((d) => d.bytes > 500), `png size plausible >500 bytes (got ${dl.map((d) => d.bytes).join(', ')})`);

    // Semantic PNG check: IHDR height must be 128 rows (tool renders rows=128)
    const first = dl.find((d) => /spectrogram/i.test(d.name || '')) || dl[0];
    const savedPath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-spectrogram', first.name);
    try {
      const buf = fs.readFileSync(savedPath);
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      t.assert(isPng, 'downloaded file has PNG signature bytes');
      if (isPng && buf.length >= 24) {
        const width = buf.readUInt32BE(16);
        const height = buf.readUInt32BE(20);
        t.note(`PNG IHDR width=${width} height=${height}`);
        t.assert(height === 128, `PNG height is 128 rows per spectrogram tool (got ${height})`);
        t.assert(width >= 20 && width <= 1024, `PNG width plausible 20..1024 (got ${width})`);
      }
    } catch (e) {
      t.note(`PNG header check failed to read ${savedPath}: ${String(e)}`);
      t.assert(false, `could read downloaded PNG at ${savedPath}`);
    }
  }
}
