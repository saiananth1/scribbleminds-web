import fs from 'node:fs';
import path from 'node:path';

function pcm16(buf) {
  // Parse WAV: find data chunk, return Int16 samples + sampleRate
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
  if (dataOff < 0) return null;
  const samples = [];
  for (let i = dataOff; i + 1 < dataOff + dataLen && i + 1 < buf.length; i += 2) samples.push(buf.readInt16LE(i));
  // mono (or first channel stride handled for mono fixture)
  return { sr, nch, samples };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/reverse audio/i.test(h), `heading is Reverse Audio: ${h}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'audio file input present');

  const hasBtn = await t.page.getByRole('button', { name: /Reverse Audio/i }).count();
  t.assert(hasBtn > 0, 'primary Reverse Audio button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose audio file/i.test(bodyText), 'Choose audio file label shown');

  // Custom real use case: generate OUR OWN asymmetric wav (amplitude ramp 0.08->0.71 over 8 blocks,
  // 2s, 440Hz, 22050Hz mono) so a true time-reversal is unambiguous even if the browser
  // AudioContext resamples to 48000 Hz (which it does — duration, not sample count, is preserved).
  const sr0 = 22050, dur0 = 2, n0 = sr0 * dur0;
  const amps = [0.08, 0.17, 0.26, 0.35, 0.44, 0.53, 0.62, 0.71];
  const customBuf = Buffer.alloc(44 + n0 * 2);
  customBuf.write('RIFF', 0); customBuf.writeUInt32LE(36 + n0 * 2, 4); customBuf.write('WAVE', 8);
  customBuf.write('fmt ', 12); customBuf.writeUInt32LE(16, 16); customBuf.writeUInt16LE(1, 20); customBuf.writeUInt16LE(1, 22);
  customBuf.writeUInt32LE(sr0, 24); customBuf.writeUInt32LE(sr0 * 2, 28); customBuf.writeUInt16LE(2, 32); customBuf.writeUInt16LE(16, 34);
  customBuf.write('data', 36); customBuf.writeUInt32LE(n0 * 2, 40);
  for (let i = 0; i < n0; i++) {
    const blk = Math.min(7, Math.floor(i / (n0 / 8)));
    // smooth 200-sample ramps at block edges to avoid clicks
    const posInBlk = i - blk * (n0 / 8);
    const fade = Math.min(1, posInBlk / 200, (n0 / 8 - posInBlk) / 200);
    const v = Math.sin(2 * Math.PI * 440 * (i / sr0)) * amps[blk] * Math.max(0, fade);
    customBuf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  const customPath = path.join(t.fixtures, 'custom-reverse.wav');
  fs.writeFileSync(customPath, customBuf);
  const orig = pcm16(customBuf);
  t.assert(orig && orig.sr === 22050 && orig.samples.length === n0, `custom wav parsed sr=${orig?.sr} n=${orig?.samples.length}`);
  t.note(`orig sr=${orig?.sr} n=${orig?.samples.length} amps=${amps.join(',')}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload contains custom-reverse.wav: ${/custom-reverse/i.test(afterUpload)}`);
  t.assert(/custom-reverse/i.test(afterUpload), 'uploaded filename/custom-reverse.wav shown after upload');

  // Run the tool as a customer
  await t.clickButton(/Reverse Audio/i);
  // NOTE: [data-wb-output] holds placeholder text, so waitSettled returns instantly.
  // Wait explicitly for the real result: "Reversed ...s" meta or a blob download link.
  let settledKind = 'timeout';
  try {
    await t.page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      const hasMeta = /Reversed\s+[\d.]+\s*s/i.test(txt);
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (((a).hasAttribute('download')) || (a.getAttribute('href') || '').startsWith('blob:')));
      const hasErr = (() => { const e = document.querySelector('#tool-form-error,[data-wb-error],[role="alert"]'); return e && e.textContent.trim() ? e.textContent.trim() : ''; })();
      return hasMeta || hasDl || hasErr;
    }, null, { timeout: 30000 });
    const errNow = await t.page.evaluate(() => { const e = document.querySelector('#tool-form-error,[data-wb-error],[role="alert"]'); return e ? e.textContent.trim() : ''; }).catch(() => '');
    settledKind = errNow && !/Enter input/i.test(errNow) ? 'error' : 'output';
    if (settledKind === 'error') t.note(`errorNow=${errNow}`);
  } catch (e) {
    t.note(`waitForFunction timeout: ${e.message.slice(0, 200)}`);
  }
  t.note(`settled kind=${settledKind}`);
  if (settledKind === 'error') {
    t.assert(false, 'tool error after Reverse Audio click');
    return;
  }
  t.assert(settledKind === 'output', 'tool produced output/download after Reverse Audio click');

  const outText = await t.outputText().catch(() => '');
  const pageText2 = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${outText} ${pageText2}`;
  t.note(`outputText=${outText.slice(0, 300)}`);
  t.assert(/Reversed\s+[\d.]+\s*s/i.test(combined), 'meta says Reversed <duration>s');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => /reversed\.wav$/i.test(d.name)), `download named *-reversed.wav: ${saved.map((d) => d.name).join(',')}`);
  t.assert(saved.some((d) => /custom-reverse-reversed\.wav$/i.test(d.name)), `download derived from custom input name: ${saved.map((d) => d.name).join(',')}`);
  t.assert(saved.some((d) => d.magic === 'wave' || d.magic === 'wav' || d.magic === 'riff'), `download magic is wav: ${saved.map((d) => d.magic).join(',')}`);

  // Semantic verification: downloaded PCM should be the REVERSE of the original PCM (within PCM16 rounding)
  if (saved.length) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'reverse-audio', saved[0].name);
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed ${dlPath}: ${e.message}`); }
    t.assert(!!dlBuf, `download file readable at ${saved[0].name}`);
    if (dlBuf) {
      t.assert(dlBuf.subarray(0, 4).toString() === 'RIFF' && dlBuf.subarray(8, 12).toString() === 'WAVE', 'download has RIFF/WAVE header');
      const dl = pcm16(dlBuf);
      t.assert(!!dl, 'download WAV data chunk parsed');
      if (dl && orig) {
        // Browser may resample via AudioContext (22050 -> 48000): assert DURATION preserved, not sr/count.
        const durOrig = orig.samples.length / orig.sr;
        const durDl = dl.samples.length / dl.sr;
        t.note(`sr ${orig.sr}->${dl.sr} duration ${durOrig.toFixed(3)}s -> ${durDl.toFixed(3)}s n=${dl.samples.length}`);
        t.assert(Math.abs(durDl - durOrig) < 0.05, `duration preserved ${durOrig.toFixed(3)}s -> ${durDl.toFixed(3)}s (sr ${orig.sr}->${dl.sr})`);
        t.assert(Math.abs((await t.page.locator('body').innerText().catch(() => '')).match(/Reversed\s+([\d.]+)s/)?.[1] - durOrig) < 0.05 || /Reversed\s+2\.00s/i.test(await t.page.locator('body').innerText().catch(() => '')), 'meta duration matches 2.00s');
        // Per-block RMS (8 equal time blocks) — resampling-invariant, and our amp ramp makes reversal unambiguous.
        const blockRms = (samples) => {
          const B = 8, out = [];
          for (let b = 0; b < B; b++) {
            const start = Math.floor(b * samples.length / B), end = Math.floor((b + 1) * samples.length / B);
            let s = 0, c = 0;
            for (let i = start; i < end; i++) { s += samples[i] * samples[i]; c++; }
            out.push(Math.sqrt(s / Math.max(1, c)));
          }
          return out;
        };
        const oR = blockRms(orig.samples), dR = blockRms(dl.samples);
        const errVs = (arr) => arr.reduce((acc, v, i) => acc + Math.abs(v - dR[i]), 0) / arr.length;
        const errRev = errVs([...oR].reverse()), errFwd = errVs(oR);
        const scale = Math.max(...oR);
        t.note(`origBlockRMS=${oR.map((v) => v.toFixed(0)).join(',')}`);
        t.note(`dlBlockRMS=${dR.map((v) => v.toFixed(0)).join(',')}`);
        t.note(`RMS MAE reversed=${errRev.toFixed(1)} forward=${errFwd.toFixed(1)} scale=${scale.toFixed(0)}`);
        t.assert(errRev < 0.08 * scale, `download block-RMS matches REVERSED original (MAE=${errRev.toFixed(1)} < 8% of peak RMS ${scale.toFixed(0)})`);
        t.assert(errRev < errFwd * 0.5, `download is time-reversed, not forward copy (revMAE=${errRev.toFixed(1)} << fwdMAE=${errFwd.toFixed(1)})`);
        t.assert(dR[0] > dR[7] * 2, `first block much louder than last (reversed ramp): first=${dR[0].toFixed(0)} last=${dR[7].toFixed(0)}`);
        const peak = Math.max(...dl.samples.filter((_, i) => i % 97 === 0).map(Math.abs));
        t.assert(peak > 1000, `download is non-silent tone (sampled peak=${peak})`);
      }
    }
  }
}
