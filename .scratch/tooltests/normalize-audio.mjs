import fs from 'node:fs';
import path from 'node:path';

function parseWav(buf) {
  if (!buf || buf.length < 44) return null;
  const sr = buf.readUInt32LE(24);
  const nch = buf.readUInt16LE(22);
  let off = 12, dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.subarray(off, off + 4).toString();
    const size = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = size; break; }
    off += 8 + size + (size % 2);
  }
  if (dataOff < 0) return null;
  const samples = [];
  for (let i = dataOff; i + 1 < dataOff + dataLen && i + 1 < buf.length; i += 2) samples.push(buf.readInt16LE(i));
  return { sr, nch, samples };
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Normalize Audio/i.test(heading), `heading is Normalize Audio: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 800).replace(/\n+/g, ' | ')}`);
  t.assert(/Choose audio file/i.test(body0), 'Choose audio file label present');
  t.assert(/Normalize Audio/i.test(body0), 'Normalize Audio primary action text present');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `at least 1 file input present (found ${fileCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Normalize Audio/i }).count();
  t.assert(btnCount > 0, `Normalize Audio button present (count ${btnCount})`);

  // PRIMARY real use case (custom upload, not Try sample alone):
  // Generate our OWN quiet wav: 2s, 22050 Hz mono 440Hz, constant amplitude 0.25
  // with 200-sample fades. A customer with a quiet recording expects peak
  // boosted to 0.95 (target in media-suite.ts). Gain should be ~3.80x.
  const sr0 = 22050, dur0 = 2, n0 = sr0 * dur0;
  const amp = 0.25;
  const customBuf = Buffer.alloc(44 + n0 * 2);
  customBuf.write('RIFF', 0); customBuf.writeUInt32LE(36 + n0 * 2, 4); customBuf.write('WAVE', 8);
  customBuf.write('fmt ', 12); customBuf.writeUInt32LE(16, 16); customBuf.writeUInt16LE(1, 20); customBuf.writeUInt16LE(1, 22);
  customBuf.writeUInt32LE(sr0, 24); customBuf.writeUInt32LE(sr0 * 2, 28); customBuf.writeUInt16LE(2, 32); customBuf.writeUInt16LE(16, 34);
  customBuf.write('data', 36); customBuf.writeUInt32LE(n0 * 2, 40);
  for (let i = 0; i < n0; i++) {
    const fade = Math.min(1, i / 200, (n0 - i) / 200);
    const v = Math.sin(2 * Math.PI * 440 * (i / sr0)) * amp * Math.max(0, fade);
    customBuf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2);
  }
  const customPath = path.join(t.fixtures, 'custom-normalize.wav');
  fs.writeFileSync(customPath, customBuf);
  const orig = parseWav(customBuf);
  const origPeak = orig ? Math.max(...orig.samples.map(Math.abs)) : 0;
  t.note(`custom sr=${orig?.sr} n=${orig?.samples.length} origPeakInt16=${origPeak} origPeakFloat=${(origPeak/32767).toFixed(4)}`);
  t.assert(orig && orig.sr === 22050, 'custom wav fixture generated (sr 22050)');
  t.assert(origPeak > 7000 && origPeak < 9000, `custom wav peak ~0.25*32767=8192 (got ${origPeak})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.slice(0, 700).replace(/\n+/g, ' | ')}`);
  t.assert(/custom-normalize\.wav/i.test(afterUpload), 'uploaded filename custom-normalize.wav shown');

  // Run the way a customer would
  let clicked = false;
  try { await t.clickButton(/Normalize Audio/i); clicked = true; }
  catch (e) {
    t.note(`clickButton failed: ${String(e.message || e).slice(0,200)}`);
    try { await t.page.getByRole('button', { name: /Normalize Audio/i }).first().click(); clicked = true; } catch (e2) { t.note(`fallback failed ${e2.message}`); }
  }
  t.assert(clicked, 'clicked Normalize Audio primary button');

  // Poll for real result (output placeholder makes waitSettled unreliable)
  let meta = '', output = '', hasDownloadLink = false, hasAudioPreview = false;
  for (let i = 0; i < 60; i++) {
    const snap = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const anchors = [...document.querySelectorAll('a')];
      return {
        output: out ? (out.textContent || '').trim() : '',
        meta: m ? (m.textContent || '').trim() : '',
        hasDownloadLink: anchors.some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        hasAudioPreview: !!document.querySelector('[data-wb-output] audio'),
      };
    }).catch(() => ({ output: '', meta: '', hasDownloadLink: false, hasAudioPreview: false }));
    output = snap.output; meta = snap.meta; hasDownloadLink = snap.hasDownloadLink; hasAudioPreview = snap.hasAudioPreview;
    const placeholderGone = !/Enter input or click Try sample/i.test(output);
    if (placeholderGone && (meta || hasDownloadLink)) break;
    await t.page.waitForTimeout(500);
  }
  const fullText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0,800)}`);
  t.note(`hasDownloadLink=${hasDownloadLink} hasAudioPreview=${hasAudioPreview}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown (${err || 'none'})`);
  t.assert(/Normalized peak/i.test(meta), `meta says Normalized peak (meta: ${meta})`);
  // meta format: Normalized peak (0.250 → 0.95, 3.80× gain).
  const metaPeakMatch = meta.match(/Normalized peak\s*\(\s*([\d.]+)\s*(?:→|->)\s*([\d.]+)\s*,\s*([\d.]+)/i);
  t.assert(!!metaPeakMatch, `meta parses peak->target,gain (meta: ${meta})`);
  if (metaPeakMatch) {
    const p0 = parseFloat(metaPeakMatch[1]), p1 = parseFloat(metaPeakMatch[2]), g = parseFloat(metaPeakMatch[3]);
    t.note(`meta peak ${p0} -> ${p1} gain ${g}`);
    t.assert(Math.abs(p0 - 0.25) < 0.02, `meta original peak ~0.25 (got ${p0})`);
    t.assert(Math.abs(p1 - 0.95) < 0.001, `meta target peak 0.95 (got ${p1})`);
    t.assert(Math.abs(g - 3.8) < 0.15, `meta gain ~3.80x (got ${g})`);
  }
  t.assert(hasDownloadLink, 'download link for normalized .wav present');
  t.assert(hasAudioPreview, 'audio preview element rendered for normalized WAV');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');

  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${hadLink}`);
  await t.page.waitForTimeout(1000);
  let dl = await t.saveDownloads();
  if (!dl.length) {
    const clicked2 = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      if (a) { a.click(); return true; } return false;
    }).catch(() => false);
    t.note(`fallback anchor click: ${clicked2}`);
    await t.page.waitForTimeout(1000);
    dl = await t.saveDownloads();
  }
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured (got ${dl.length})`);
  t.assert(hadLink || dl.length > 0, 'download link was clickable / download captured');
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => /normalized\.wav$/i.test(d.name || '')), `download named *-normalized.wav (${dl.map(d=>d.name).join(', ')})`);
    t.assert(dl.some((d) => /custom-normalize-normalized\.wav$/i.test(d.name || '')), `download derived from custom input name (${dl.map(d=>d.name).join(', ')})`);
    t.assert(dl.some((d) => d.magic === 'wave'), `download magic is wave/RIFF (got ${dl.map(d=>d.magic).join(', ')})`);
    t.assert(dl.some((d) => d.bytes > 10000), `download size plausible for 2s WAV >10000 (got ${dl.map(d=>d.bytes).join(', ')})`);

    // Semantic PCM verification: peak normalized to ~0.95, much louder than quiet original, duration preserved
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'normalize-audio', dl[0].name);
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed ${e.message}`); }
    t.assert(!!dlBuf, 'download file readable');
    if (dlBuf) {
      t.assert(dlBuf.subarray(0,4).toString() === 'RIFF' && dlBuf.subarray(8,12).toString() === 'WAVE', 'RIFF/WAVE header');
      const parsed = parseWav(dlBuf);
      t.assert(!!parsed, 'download WAV data chunk parsed');
      if (parsed) {
        // peak via all samples (2s @48k = 96k samples, fine) but Math.max spread could overflow? loop safe
        let peak = 0; for (const s of parsed.samples) peak = Math.max(peak, Math.abs(s));
        const peakFloat = peak / 32767;
        const durDl = parsed.samples.length / parsed.sr;
        const durOrig = orig.samples.length / orig.sr;
        t.note(`dl sr=${parsed.sr} n=${parsed.samples.length} peak=${peak} peakFloat=${peakFloat.toFixed(4)} dur=${durDl.toFixed(3)}s`);
        t.assert(peakFloat > 0.88 && peakFloat < 0.99, `download peak normalized near 0.95 (got ${peakFloat.toFixed(4)})`);
        t.assert(peak > origPeak * 3.2, `download peak >> quiet original peak (dl ${peak} vs orig ${origPeak}, ratio ${(peak/origPeak).toFixed(2)}x)`);
        t.assert(Math.abs(durDl - durOrig) < 0.05, `duration preserved ${durOrig.toFixed(2)}s -> ${durDl.toFixed(3)}s`);
      }
    }
  }
}
