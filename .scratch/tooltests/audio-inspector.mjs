import fs from 'node:fs';
import path from 'node:path';

// PRIMARY custom input: 2.00s stereo 550 Hz sine, peak amplitude 0.40.
// This is deliberately distinct from Try sample / harness fixture
// (1.2s mono, peak ~0.45-0.50) so a stale/placeholder result cannot pass:
//   duration 2.000s (not 1.200), Channels 2 (not 1), peak ~0.400, RMS ~0.283,
//   size 176444 bytes = 172.3 KB.
function writeCustomStereoWav(filePath) {
  const sr = 22050;
  const seconds = 2;
  const len = sr * seconds; // per channel
  const channels = 2;
  const buf = Buffer.alloc(44 + len * channels * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * channels * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * channels * 2, 28); buf.writeUInt16LE(channels * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * channels * 2, 40);
  for (let i = 0; i < len; i++) {
    const v = Math.sin(2 * Math.PI * 550 * (i / sr)) * 0.40;
    const s = Math.round(v * 32767);
    buf.writeInt16LE(s, 44 + (i * channels) * 2);
    buf.writeInt16LE(s, 44 + (i * channels + 1) * 2);
  }
  fs.writeFileSync(filePath, buf);
  return { sr, len, bytes: buf.length, kb: `${(buf.length / 1024).toFixed(1)} KB` };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(!!h.trim(), 'page heading present');
  t.assert(/audio inspector/i.test(h), `heading is Audio Inspector (got: ${h.trim()})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/choose.*(audio|file)/i.test(body0), 'page shows file chooser label');
  t.assert(/audio inspector/i.test(body0), 'page shows Audio Inspector action/controls');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);
  const btnCount = await t.page.getByRole('button', { name: /audio inspector/i }).count();
  t.assert(btnCount > 0, `primary "Audio Inspector" button present by role (count=${btnCount})`);
  const sampleCount = await t.page.getByRole('button', { name: /try sample/i }).count();
  t.note(`Try sample button count=${sampleCount}`);

  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);

  // Build and upload OUR custom stereo WAV (not Try sample alone).
  const customName = 'customer-inspector-tone.wav';
  const customPath = path.join(t.fixtures, customName);
  const src = writeCustomStereoWav(customPath);
  t.note(`custom wav bytes=${src.bytes} kb=${src.kb} sr=${src.sr} samples/ch=${src.len}`);
  t.assert(src.bytes === 176444, `custom stereo wav is 176444 bytes (got ${src.bytes})`);
  t.assert(src.kb === '172.3 KB', `expected size text is 172.3 KB (got ${src.kb})`);

  const snap = async () => t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    const inp = document.querySelector('input[type="file"]');
    return {
      output: out ? (out.textContent || '').trim() : '',
      meta: meta ? (meta.textContent || '').trim() : '',
      fileName: inp && inp.files && inp.files[0] ? inp.files[0].name : '',
    };
  }).catch(() => ({ output: '', meta: '', fileName: '' }));

  const pollFor = async (needles, label) => {
    let s = { output: '', meta: '', fileName: '' };
    for (let i = 0; i < 60; i++) {
      s = await snap();
      const hay = `${s.meta}\n${s.output}`;
      t.note(`${label} poll${i} meta="${s.meta.slice(0, 160)}" out="${s.output.slice(0, 260).replace(/\s+/g, ' ')}"`);
      const placeholderGone = !/Enter input or click Try sample/i.test(s.output);
      if (placeholderGone && needles.every((n) => hay.includes(n))) return s;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`${label} poll error: ${err}`); break; }
      await t.page.waitForTimeout(500);
    }
    return s;
  };

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(400);
  const chosen = await snap();
  t.assert(chosen.fileName === customName, `uploaded ${customName} recognised in file input (got: ${chosen.fileName})`);

  // Run the way a customer would: click primary action.
  await t.clickButton(/audio inspector/i);
  const r1 = await pollFor([customName, '2.000', 'Duration'], 'custom');
  t.note(`custom meta: ${r1.meta}`);
  t.note(`custom output: ${r1.output.slice(0, 1000)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after custom run${err1 ? ': ' + err1 : ''}`);
  t.assert(!/Enter input or click Try sample/i.test(r1.output), 'custom output is not placeholder');
  t.assert(r1.meta.includes(customName), `meta shows custom filename (got: ${r1.meta})`);
  t.assert(/2\.00s/.test(r1.meta), `meta shows 2.00s duration (got: ${r1.meta})`);
  t.assert(/peak\s*0\.(39|40|41)/i.test(r1.meta), `meta shows peak ~0.40 (got: ${r1.meta})`);

  const out1 = r1.output;
  t.assert(/Duration/i.test(out1), 'output has Duration row');
  t.assert(/2\.000 seconds/i.test(out1), 'output duration is exactly 2.000 seconds');
  t.assert(/Sample rate/i.test(out1) && /\d+\s*Hz/i.test(out1), `output has Sample rate row in Hz: ${out1.slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(/Channels\s*2(?!\d)/i.test(out1), 'output Channels is 2 (stereo custom file)');
  const peakM = out1.match(/Peak amplitude\s*(\d+(?:\.\d+)?)/i);
  const peak = peakM ? parseFloat(peakM[1]) : NaN;
  t.note(`parsed peak=${peak}`);
  t.assert(Number.isFinite(peak) && peak >= 0.38 && peak <= 0.42, `peak amplitude in [0.38,0.42] (got ${peak})`);
  const rmsM = out1.match(/RMS level\s*(\d+(?:\.\d+)?)/i);
  const rms = rmsM ? parseFloat(rmsM[1]) : NaN;
  t.note(`parsed rms=${rms}`);
  // 0.40 sine RMS = 0.40/sqrt(2) = 0.2828; allow resampler tolerance.
  t.assert(Number.isFinite(rms) && rms >= 0.27 && rms <= 0.30, `RMS level in [0.27,0.30] (got ${rms})`);
  const dbM = out1.match(/loudness[^0-9-]*(-?\d+(?:\.\d+)?)\s*dB/i);
  const db = dbM ? parseFloat(dbM[1]) : NaN;
  t.note(`parsed loudness dB=${db}`);
  t.assert(Number.isFinite(db) && db >= -12.5 && db <= -9.5, `loudness in [-12.5,-9.5] dB (got ${db})`);
  t.assert(out1.includes(src.kb), `output file size is ${src.kb} (custom stereo file)`);
  t.assert(/Declared type/i.test(out1) && (/audio/i.test(out1) || /unknown/i.test(out1)), 'output has Declared type row (audio/unknown)');

  // SECOND realistic check with shipped fixture: must reflect new input,
  // proving the first result was not stale placeholder output.
  const fixPath = path.join(t.fixtures, 'sample.wav');
  const fixBuf = fs.readFileSync(fixPath);
  const fixKB = `${(fixBuf.length / 1024).toFixed(1)} KB`;
  t.note(`fixture sample.wav bytes=${fixBuf.length} kb=${fixKB}`);
  await t.uploadFirst(['sample.wav']);
  await t.page.waitForTimeout(400);
  await t.clickButton(/audio inspector/i);
  const r2 = await pollFor(['sample.wav', '1.200', 'Duration'], 'fixture');
  t.note(`fixture meta: ${r2.meta}`);
  t.note(`fixture output: ${r2.output.slice(0, 1000)}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after fixture run${err2 ? ': ' + err2 : ''}`);
  t.assert(r2.meta.includes('sample.wav'), `meta2 shows sample.wav (got: ${r2.meta})`);
  t.assert(/1\.20s/.test(r2.meta) && /peak\s*0\.(49|50|51)/i.test(r2.meta), `meta2 shows 1.20s peak ~0.50 (got: ${r2.meta})`);
  t.assert(/1\.200 seconds/i.test(r2.output), 'fixture duration is exactly 1.200 seconds');
  t.assert(/Channels\s*1(?!\d)/i.test(r2.output), 'fixture Channels is 1 (mono)');
  t.assert(r2.output.includes(fixKB), `fixture output size is ${fixKB}`);
  const peak2M = r2.output.match(/Peak amplitude\s*(\d+(?:\.\d+)?)/i);
  const peak2 = peak2M ? parseFloat(peak2M[1]) : NaN;
  t.assert(Number.isFinite(peak2) && peak2 >= 0.48 && peak2 <= 0.52, `fixture peak in [0.48,0.52] (got ${peak2})`);

  const dl = await t.saveDownloads();
  t.note(`downloads (rows-only tool, none expected): ${JSON.stringify(dl)}`);
}
