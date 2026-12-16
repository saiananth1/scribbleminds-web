import fs from 'node:fs';
import path from 'node:path';

// Parse a PCM16 WAV buffer: find data chunk, return { sr, nch, samples }.
// For multi-channel input samples are de-interleaved per-channel arrays are
// not needed here; for our mono output samples is the single channel.
function parseWav(buf) {
  if (!buf || buf.length < 44) return null;
  if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WAVE') return null;
  const sr = buf.readUInt32LE(24);
  const nch = buf.readUInt16LE(22);
  let off = 12;
  let dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.subarray(off, off + 4).toString();
    const size = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = size; break; }
    off += 8 + size + (size % 2);
  }
  if (dataOff < 0 || nch < 1) return null;
  const frames = Math.floor(dataLen / (2 * nch));
  const channels = Array.from({ length: nch }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < nch; c++) {
      channels[c][i] = buf.readInt16LE(dataOff + (i * nch + c) * 2) / 32768;
    }
  }
  return { sr, nch, frames, channels };
}

// Single-frequency amplitude estimate via direct DFT (Goertzel equivalent).
// For a pure sine of amplitude A at exactly f, returns ~A.
function toneAmp(samples, sr, freqHz) {
  const N = samples.length;
  let re = 0, im = 0;
  const w = (2 * Math.PI * freqHz) / sr;
  const cw = Math.cos(w), sw = Math.sin(w);
  // Direct summation (N ~ 48k, trivial cost)
  for (let i = 0; i < N; i++) {
    const v = samples[i];
    re += v * Math.cos(w * i);
    im -= v * Math.sin(w * i);
  }
  return (2 * Math.sqrt(re * re + im * im)) / N;
}

function rmsOf(samples) {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
  return Math.sqrt(s / Math.max(1, samples.length));
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/Stereo to Mono/i.test(h), `heading is Stereo to Mono Audio: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `audio file input present (found ${fileCount})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose stereo audio file/i.test(bodyText0), 'Choose stereo audio file label shown');
  t.assert(/Mix to Mono/i.test(bodyText0), 'Mix to Mono primary action present');

  const btnCount = await t.page.getByRole('button', { name: /Mix to Mono/i }).count();
  t.assert(btnCount > 0, 'Mix to Mono button present');
  const sampleCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(sampleCount > 0, 'Try sample button present (control check only; primary path is custom upload)');

  // ---- CUSTOM real use case: our OWN stereo WAV (not the mono fixture/sample) ----
  // Left = 440 Hz sine @ 0.6, Right = 880 Hz sine @ 0.6, 1.0s, 22050 Hz stereo.
  // Correct mono mix = (L+R)/2 => both tones present at ~0.3 amplitude in ONE channel.
  // If only one channel were copied, the other tone would be absent.
  const sr0 = 22050, dur0 = 1.0, n0 = Math.round(sr0 * dur0);
  const buf = Buffer.alloc(44 + n0 * 4); // 2ch * 2 bytes
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n0 * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr0, 24); buf.writeUInt32LE(sr0 * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n0 * 4, 40);
  for (let i = 0; i < n0; i++) {
    const fade = Math.min(1, i / 200, (n0 - i) / 200);
    const tt = i / sr0;
    const L = Math.sin(2 * Math.PI * 440 * tt) * 0.6 * fade;
    const R = Math.sin(2 * Math.PI * 880 * tt) * 0.6 * fade;
    buf.writeInt16LE(Math.round(L * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(R * 32767), 44 + i * 4 + 2);
  }
  const customPath = path.join(t.fixtures, 'custom-stereo.wav');
  fs.writeFileSync(customPath, buf);
  const orig = parseWav(buf);
  t.assert(!!orig && orig.nch === 2 && orig.frames === n0, `custom stereo WAV written: nch=${orig?.nch} frames=${orig?.frames} sr=${orig?.sr}`);
  if (orig) {
    const aL = toneAmp(orig.channels[0], orig.sr, 440);
    const aR = toneAmp(orig.channels[1], orig.sr, 880);
    t.note(`input amps: L440=${aL.toFixed(3)} R880=${aR.toFixed(3)}`);
    t.assert(aL > 0.5 && aL < 0.65, `input left channel is ~0.6 amp 440Hz (got ${aL.toFixed(3)})`);
    t.assert(aR > 0.5 && aR < 0.65, `input right channel is ~0.6 amp 880Hz (got ${aR.toFixed(3)})`);
  }

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/custom-stereo\.wav/i.test(afterUpload), 'uploaded filename custom-stereo.wav shown after upload');

  // Run the tool the way a customer would.
  let clicked = false;
  try {
    await t.clickButton(/Mix to Mono/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Mix to Mono failed: ${String(e.message || e).slice(0, 200)}`);
    try {
      await t.page.getByRole('button', { name: /Mix to Mono/i }).first().click();
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked Mix to Mono primary button');

  // Poll for the REAL result (harness waitSettled returns early on placeholder text).
  let meta = '', output = '', hasDownloadLink = false;
  for (let i = 0; i < 60; i++) {
    const snap = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const anchors = [...document.querySelectorAll('a')];
      return {
        output: out ? (out.textContent || '').trim() : '',
        meta: m ? (m.textContent || '').trim() : '',
        hasDownloadLink: anchors.some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
      };
    }).catch(() => ({ output: '', meta: '', hasDownloadLink: false }));
    meta = snap.meta; output = snap.output; hasDownloadLink = snap.hasDownloadLink;
    const placeholderGone = !/Enter input or click Try sample/i.test(output);
    if (placeholderGone && (meta || hasDownloadLink)) break;
    // Bail early on a real tool error
    const errNow = await t.errorText().catch(() => '');
    if (errNow && /could not|choose|error/i.test(errNow)) { t.note(`early error: ${errNow}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${meta} hasDownloadLink=${hasDownloadLink} output=${output.slice(0, 300)}`);

  const err = await t.errorText().catch(() => '');
  const fullText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(!err, `no tool error shown (${err || 'none'})`);
  t.assert(/Mixed 2 channel\(s\) down to mono WAV/i.test(meta) || /Mixed 2 channel\(s\) down to mono WAV/i.test(fullText),
    `meta says Mixed 2 channel(s) down to mono WAV (meta: ${meta})`);
  t.assert(hasDownloadLink, 'download link for mono WAV present');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');

  if (err) {
    t.assert(false, `tool failed with error: ${err}`);
    return;
  }

  // Download verification.
  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${hadLink}`);
  await t.page.waitForTimeout(1000);
  let saved = await t.saveDownloads();
  if (!saved.length) {
    const clicked2 = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /download/i.test(x.textContent || '') && (x.hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      if (a) { a.click(); return true; }
      return false;
    }).catch(() => false);
    t.note(`fallback anchor click=${clicked2}`);
    await t.page.waitForTimeout(1000);
    saved = await t.saveDownloads();
  }
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `at least one download captured (got ${saved.length})`);
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => /custom-stereo-mono\.wav$/i.test(d.name || '')), `download named custom-stereo-mono.wav: ${saved.map((d) => d.name).join(', ')}`);
  t.assert(saved.some((d) => d.magic === 'wave' || d.magic === 'wav'), `download magic is wave/RIFF: ${saved.map((d) => d.magic).join(', ')}`);

  // Semantic verification on the downloaded WAV bytes.
  if (saved.length) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'stereo-to-mono', saved[0].name);
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed ${dlPath}: ${e.message}`); }
    t.assert(!!dlBuf, `download file readable: ${saved[0].name}`);
    if (dlBuf) {
      t.assert(dlBuf.subarray(0, 4).toString() === 'RIFF' && dlBuf.subarray(8, 12).toString() === 'WAVE', 'download has RIFF/WAVE header');
      const dl = parseWav(dlBuf);
      t.assert(!!dl, 'download WAV data chunk parsed');
      if (dl) {
        t.note(`dl: sr=${dl.sr} nch=${dl.nch} frames=${dl.frames} dur=${(dl.frames / dl.sr).toFixed(3)}s`);
        t.assert(dl.nch === 1, `download is MONO single-channel (got nch=${dl.nch})`);
        const durDl = dl.frames / dl.sr;
        t.assert(Math.abs(durDl - dur0) < 0.05, `duration preserved ~1.00s (got ${durDl.toFixed(3)}s sr=${dl.sr})`);
        t.assert(dl.frames > 10000, `download has plausible frame count (got ${dl.frames})`);

        // Analyze middle section (skip 100ms edges / fades) for tone content.
        const ch = dl.channels[0];
        const skip = Math.floor(dl.sr * 0.1);
        const mid = ch.slice(skip, ch.length - skip);
        const amp440 = toneAmp(mid, dl.sr, 440);
        const amp880 = toneAmp(mid, dl.sr, 880);
        const ampCtrl = toneAmp(mid, dl.sr, 300); // control freq: should be ~absent
        const rms = rmsOf(mid);
        t.note(`out amps: 440=${amp440.toFixed(3)} 880=${amp880.toFixed(3)} ctrl300=${ampCtrl.toFixed(4)} rms=${rms.toFixed(3)}`);
        // Expected (L+R)/2 in mono: each tone at ~0.30 amplitude.
        t.assert(amp440 > 0.15 && amp440 < 0.45, `mono output contains LEFT 440Hz tone at ~0.3 amp (got ${amp440.toFixed(3)})`);
        t.assert(amp880 > 0.15 && amp880 < 0.45, `mono output contains RIGHT 880Hz tone at ~0.3 amp (got ${amp880.toFixed(3)})`);
        const ratio = amp440 / Math.max(1e-9, amp880);
        t.assert(ratio > 0.6 && ratio < 1.6, `both channel tones balanced in mix (440/880=${ratio.toFixed(2)})`);
        t.assert(amp440 > 4 * Math.max(ampCtrl, 0.001) && amp880 > 4 * Math.max(ampCtrl, 0.001),
          `tones stand out vs control freq (ctrl=${ampCtrl.toFixed(4)})`);
        t.assert(rms > 0.15 && rms < 0.45, `mono RMS plausible for averaged 0.6-amp tones (~0.30, got ${rms.toFixed(3)})`);
      }
    }
  }
}
