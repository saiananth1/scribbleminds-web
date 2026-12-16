import fs from 'node:fs';
import path from 'node:path';

// Parse a PCM16 WAV (interleaved) -> { sr, nch, bits, frames, left, right }
function parseWav(buf) {
  if (!buf || buf.length < 44) return null;
  if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WAVE') return null;
  const audioFormat = buf.readUInt16LE(20);
  const nch = buf.readUInt16LE(22);
  const sr = buf.readUInt32LE(24);
  const bits = buf.readUInt16LE(34);
  let off = 12;
  let dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.subarray(off, off + 4).toString();
    const size = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = size; break; }
    off += 8 + size + (size % 2);
  }
  if (dataOff < 0) return null;
  const bytesPerFrame = nch * 2;
  const frames = Math.floor(dataLen / bytesPerFrame);
  const left = new Float64Array(frames);
  const right = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = buf.readInt16LE(dataOff + i * bytesPerFrame);
    if (nch >= 2) right[i] = buf.readInt16LE(dataOff + i * bytesPerFrame + 2);
  }
  return { audioFormat, sr, nch, bits, frames, dataLen, left, right };
}

// Goertzel power at freq f over samples[start:end]
function goertzelPower(samples, sr, f, start, end) {
  const w = 2 * Math.PI * f / sr;
  const coeff = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = start; i < end; i++) {
    s0 = samples[i] + coeff * s1 - s2;
    s2 = s1; s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

export default async function run(t) {
  await t.goto();
  // Wait for hydration: filling/clicking in the first moments can race
  // the workbench handler and silently fall back to defaults (200/10/5).
  await t.page.waitForTimeout(2500);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Binaural Beats/i.test(heading), `heading is Binaural Beats Generator: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 800).replace(/\n+/g, ' | ')}`);
  t.assert(/Base carrier \(Hz\)/i.test(bodyText), 'Base carrier (Hz) label present');
  t.assert(/Beat offset \(Hz\)/i.test(bodyText), 'Beat offset (Hz) label present');
  t.assert(/Duration \(s\)/i.test(bodyText), 'Duration (s) label present');
  t.assert(/Generate Binaural WAV/i.test(bodyText), 'Generate Binaural WAV primary action present');

  const carrierLoc = t.page.locator('input[name="carrier"]').first();
  const beatLoc = t.page.locator('input[name="beat"]').first();
  const durationLoc = t.page.locator('input[name="duration"]').first();
  t.assert(await carrierLoc.count() > 0, 'carrier input present (name=carrier)');
  t.assert(await beatLoc.count() > 0, 'beat input present (name=beat)');
  t.assert(await durationLoc.count() > 0, 'duration input present (name=duration)');
  const defaults = {
    carrier: await carrierLoc.inputValue().catch(() => ''),
    beat: await beatLoc.inputValue().catch(() => ''),
    duration: await durationLoc.inputValue().catch(() => ''),
  };
  t.note(`defaults: carrier=${defaults.carrier} beat=${defaults.beat} duration=${defaults.duration}`);

  // PRIMARY real use case (custom, not defaults 200/10/5, not Try sample alone):
  // A listener wanting a 15 Hz beta "focus" binaural beat on a 220 Hz carrier
  // for 3 s with headphones.
  //   Left = 220 Hz, Right = 220 + 15 = 235 Hz
  //   Expected meta: "Stereo binaural WAV: Left 220 Hz / Right 235 Hz (15 Hz beat)."
  //   Expected file: binaural-15hz.wav, stereo 44100 Hz PCM16, 3.00 s
  //     = 44100*3*2ch*2B + 44 header = 529244 bytes
  const carrier = 220, beat = 15, rightFreq = carrier + beat, duration = 3;
  t.assert(rightFreq === 235, `sanity right freq 235 (got ${rightFreq})`);
  t.assert(carrier !== Number(defaults.carrier) || beat !== Number(defaults.beat), 'custom values differ from defaults');

  await t.fill('carrier', String(carrier));
  await t.fill('beat', String(beat));
  await t.fill('duration', String(duration));
  await t.page.waitForTimeout(600);
  await durationLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  // Re-fill if hydration/live-run clobbered a value
  if ((await carrierLoc.inputValue().catch(() => '')) !== String(carrier)) await t.fill('carrier', String(carrier));
  if ((await beatLoc.inputValue().catch(() => '')) !== String(beat)) await t.fill('beat', String(beat));
  if ((await durationLoc.inputValue().catch(() => '')) !== String(duration)) await t.fill('duration', String(duration));
  await t.page.waitForTimeout(300);
  t.assert((await carrierLoc.inputValue().catch(() => '')) === String(carrier), `carrier set to ${carrier} (got ${await carrierLoc.inputValue().catch(() => '')})`);
  t.assert((await beatLoc.inputValue().catch(() => '')) === String(beat), `beat set to ${beat} (got ${await beatLoc.inputValue().catch(() => '')})`);
  t.assert((await durationLoc.inputValue().catch(() => '')) === String(duration), `duration set to ${duration} (got ${await durationLoc.inputValue().catch(() => '')})`);

  // Run the way a customer would: click the primary action button.
  let clicked = false;
  try {
    await t.clickButton(/Generate Binaural WAV/);
    clicked = true;
  } catch (e) {
    t.note(`clickButton failed: ${String(e.message || e).slice(0, 200)}`);
    try {
      await t.page.getByRole('button', { name: /Generate Binaural WAV/i }).first().click();
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked Generate Binaural WAV primary button');

  // NOTE: [data-wb-output] holds placeholder text initially, so harness
  // waitSettled() can return instantly. Poll for the REAL result:
  // meta text for our custom frequencies and/or a download anchor.
  let output = '', meta = '', hasDownloadLink = false, hasAudioPreview = false, fullText = '';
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
    output = snap.output; meta = snap.meta;
    hasDownloadLink = snap.hasDownloadLink; hasAudioPreview = snap.hasAudioPreview;
    fullText = await t.page.locator('body').innerText().catch(() => '');
    const placeholderGone = !/Enter input or click Try sample/i.test(output);
    const metaOk = new RegExp(`Left\\s+${carrier}\\s*Hz.*Right\\s+${rightFreq}\\s*Hz.*\\(${beat}\\s*Hz beat\\)`, 'i').test(meta);
    if (placeholderGone && (metaOk || hasDownloadLink) && (meta || hasDownloadLink)) break;
    if (placeholderGone && metaOk) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 800)}`);
  t.note(`hasDownloadLink=${hasDownloadLink} hasAudioPreview=${hasAudioPreview}`);

  const err = await t.errorText().catch(() => '');
  const hay = `${output}\n${meta}\n${fullText}`;

  t.assert(!err, `no tool error shown (${err || 'none'})`);
  t.assert(/Stereo binaural WAV/i.test(meta), `meta says Stereo binaural WAV (meta: ${meta})`);
  t.assert(new RegExp(`Left\\s+${carrier}\\s*Hz`, 'i').test(meta), `meta Left ${carrier} Hz honored (meta: ${meta})`);
  t.assert(new RegExp(`Right\\s+${rightFreq}\\s*Hz`, 'i').test(meta), `meta Right ${rightFreq} Hz = carrier+beat (meta: ${meta})`);
  t.assert(new RegExp(`\\(${beat}\\s*Hz beat\\)`, 'i').test(meta), `meta (${beat} Hz beat) honored (meta: ${meta})`);
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(hasDownloadLink, 'download link for generated WAV present in output actions');
  t.assert(hasAudioPreview, 'audio preview element rendered for generated WAV');

  // Download verification via the workbench download link.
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

  t.assert(hadLink || dl.length > 0, 'download link was clickable');
  t.assert(dl.length > 0, `at least one download captured (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => new RegExp(`binaural-${beat}hz\\.wav$`, 'i').test(d.name || '')), `download filename is binaural-${beat}hz.wav (${dl.map((d) => d.name).join(', ')})`);
    t.assert(dl.some((d) => d.magic === 'wave'), `download magic is wave/RIFF (got ${dl.map((d) => d.magic).join(', ')})`);
    const expectedBytes = 44 + 44100 * duration * 2 * 2;
    const main = dl.find((d) => /binaural/i.test(d.name || '')) || dl[0];
    t.assert(Math.abs(main.bytes - expectedBytes) < 1000, `download size ~${expectedBytes} bytes for 3s stereo 44.1k (got ${main.bytes})`);

    // Semantic audio verification: parse WAV, check stereo/format/duration
    // and that LEFT is dominated by 220 Hz while RIGHT is dominated by 235 Hz.
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'binaural-beats', main.name);
    let buf = null;
    try { buf = fs.readFileSync(dlPath); } catch (e) { t.note(`read download failed ${dlPath}: ${e.message}`); }
    t.assert(!!buf, `download file readable (${main.name})`);
    if (buf) {
      t.assert(buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WAVE', 'download has RIFF/WAVE header');
      const wav = parseWav(buf);
      t.assert(!!wav, 'WAV data chunk parsed');
      if (wav) {
        t.note(`wav sr=${wav.sr} nch=${wav.nch} bits=${wav.bits} frames=${wav.frames} fmt=${wav.audioFormat}`);
        t.assert(wav.nch === 2, `download is stereo 2 channels (got ${wav.nch})`);
        t.assert(wav.sr === 44100, `download sample rate 44100 Hz (got ${wav.sr})`);
        t.assert(wav.bits === 16, `download is 16-bit PCM (got ${wav.bits})`);
        const durSec = wav.frames / wav.sr;
        t.assert(Math.abs(durSec - duration) < 0.05, `download duration ~${duration}s (got ${durSec.toFixed(3)}s, frames=${wav.frames})`);

        // Middle 1-second window (skip 20ms fades either end): exactly 1s at
        // t=1s contains integer cycles of both 220 and 235 Hz -> near-orthogonal.
        const start = Math.floor(wav.sr * 1.0);
        const end = start + wav.sr; // 1s window
        const left220 = goertzelPower(wav.left, wav.sr, carrier, start, end);
        const left235 = goertzelPower(wav.left, wav.sr, rightFreq, start, end);
        const right220 = goertzelPower(wav.right, wav.sr, carrier, start, end);
        const right235 = goertzelPower(wav.right, wav.sr, rightFreq, start, end);
        t.note(`goertzel L220=${left220.toExponential(3)} L235=${left235.toExponential(3)} R220=${right220.toExponential(3)} R235=${right235.toExponential(3)}`);
        t.assert(left220 > left235 * 20, `LEFT channel dominated by ${carrier} Hz (ratio ${(left220 / Math.max(1, left235)).toFixed(1)}x over ${rightFreq} Hz)`);
        t.assert(right235 > right220 * 20, `RIGHT channel dominated by ${rightFreq} Hz (ratio ${(right235 / Math.max(1, right220)).toFixed(1)}x over ${carrier} Hz)`);
        t.assert(left220 > right220 * 20 && right235 > left235 * 20, 'channels are genuinely different frequencies (true binaural pair)');

        // Non-silent, amplitude ~0.35 (generator envelope) -> peak near 0.35*32767
        let peakL = 0, peakR = 0;
        for (let i = start; i < end; i += 13) {
          peakL = Math.max(peakL, Math.abs(wav.left[i]));
          peakR = Math.max(peakR, Math.abs(wav.right[i]));
        }
        t.note(`sampled peak L=${peakL} R=${peakR} (expect ~${Math.round(0.35 * 32767)})`);
        t.assert(peakL > 8000 && peakL < 16000, `LEFT peak plausible for 0.35 amplitude (got ${peakL})`);
        t.assert(peakR > 8000 && peakR < 16000, `RIGHT peak plausible for 0.35 amplitude (got ${peakR})`);
      }
    }
  }
}
