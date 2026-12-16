import fs from 'node:fs';
import path from 'node:path';

function writeCustomerWav(filePath) {
  // 4.00s at 22050 Hz mono 16-bit:
  // 0-1s silence, 1-2s loud 660Hz (amp 0.5), 2-3s silence, 3-4s loud 440Hz (amp 0.5)
  const sr = 22050;
  const totalSec = 4.0;
  const len = Math.floor(sr * totalSec);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const tsec = i / sr;
    let v = 0;
    if (tsec >= 1.0 && tsec < 2.0) v = Math.sin(2 * Math.PI * 660 * tsec) * 0.5;
    else if (tsec >= 3.0 && tsec < 4.0) v = Math.sin(2 * Math.PI * 440 * tsec) * 0.5;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
  return { sr, len, bytes: buf.length };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(!!h.trim(), 'page heading present');
  t.assert(/remove silence/i.test(h), `heading mentions Remove Silence (got: ${h.trim()})`);

  const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body snippet: ${body.slice(0, 800).replace(/\s+/g, ' ')}`);
  t.assert(/choose.*audio|audio file|choose.*file/i.test(body), 'page shows file chooser control');
  t.assert(/threshold/i.test(body), 'page shows Threshold field');
  t.assert(/remove silence/i.test(body), 'page shows "Remove Silence" primary action');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'audio file input present');
  const btnCount = await t.page.getByRole('button', { name: /remove silence/i }).count();
  t.assert(btnCount > 0, `primary "Remove Silence" button present by role (count=${btnCount})`);

  const fieldInfo = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, select, textarea')].map((el) => ({
      name: el.getAttribute('name') || '', id: el.id || '', type: el.type || el.tagName, value: el.value,
      label: (el.closest('label')?.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 80),
    }));
    return els;
  }).catch(() => []);
  t.note(`fields: ${JSON.stringify(fieldInfo)}`);
  const threshField = fieldInfo.find((f) => f.name === 'threshold' || f.id === 'threshold' || /threshold/i.test(f.label));
  t.assert(!!threshField, 'field "threshold" present');
  if (threshField) t.note(`threshold field initial: ${JSON.stringify(threshField)}`);

  // PRIMARY real use case with OUR OWN input (not Try sample alone):
  // 4s WAV with two 1s tones separated/preceded by silence, threshold -30 dB (custom, not default -45).
  // Expected kept: 2s tones + edge windows (0.02s each side) ~= 2.06s, meta "4.00s -> 2.06s" approx.
  const wavPath = path.join(t.fixtures, 'customer-silence.wav');
  const src = writeCustomerWav(wavPath);
  t.note(`built custom wav ${wavPath} sr=${src.sr} samples=${src.len} bytes=${src.bytes}`);
  t.assert(src.len === 88200 && src.bytes === 44 + 88200 * 2, 'custom WAV fixture is 4.00s at 22050 Hz');

  await t.uploadFirst([wavPath]);
  await t.page.waitForTimeout(600);
  const chosenName = await t.page.evaluate(() => {
    const inp = document.querySelector('input[type="file"]');
    return inp && inp.files && inp.files[0] ? inp.files[0].name : '';
  }).catch(() => '');
  t.note(`uploaded file name in input: ${chosenName}`);
  t.assert(chosenName === 'customer-silence.wav', `uploaded customer-silence.wav recognised (got: ${chosenName})`);

  // Custom threshold -30
  let filled = false;
  try {
    if (threshField && threshField.name) { await t.fill(threshField.name, '-30'); filled = true; }
    else if (threshField && threshField.id) {
      await t.page.locator(`#${threshField.id}`).fill('-30'); filled = true;
    }
  } catch (e) { t.note(`fill by name failed: ${String(e).slice(0, 200)}`); }
  if (!filled) {
    try { await t.page.getByLabel(/threshold/i).first().fill('-30'); filled = true; } catch (e) { t.note(`fill by label failed: ${String(e).slice(0, 200)}`); }
  }
  t.assert(filled, 'filled threshold field with -30');

  const readback = await t.page.evaluate((tf) => {
    let el = null;
    if (tf && tf.name) el = document.querySelector(`[name="${tf.name}"]`);
    if (!el && tf && tf.id) el = document.getElementById(tf.id);
    if (!el) el = document.querySelector('input[name="threshold"], input[id="threshold"]');
    return el ? el.value : '';
  }, threshField || null).catch(() => '');
  t.note(`threshold readback: ${readback}`);
  t.assert(String(readback) === '-30', `custom threshold entered -30 (got: ${readback})`);

  let enabled = false;
  for (let i = 0; i < 16 && !enabled; i++) {
    enabled = await t.page.getByRole('button', { name: /remove silence/i }).first().isEnabled().catch(() => false);
    if (!enabled) await t.page.waitForTimeout(500);
  }
  t.note(`Remove Silence button enabled after upload: ${enabled}`);
  t.assert(enabled, '"Remove Silence" button enabled after choosing audio');

  await t.clickButton(/remove silence/i);

  // Poll explicitly for OUR custom meta (avoid waitSettled placeholder false-positive)
  let ready = false;
  let lastText = '';
  let lastMeta = '';
  for (let i = 0; i < 120; i++) {
    const probe = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
      const status = document.querySelector('[data-wb-status]')?.textContent || '';
      const out = document.querySelector('[data-wb-output]')?.textContent || '';
      const links = [...document.querySelectorAll('a')].map((a) => a.textContent || '').filter((x) => /download/i.test(x));
      return { meta, status, out, links };
    }).catch(() => ({ meta: '', status: '', out: '', links: [] }));
    lastMeta = probe.meta || '';
    lastText = [probe.meta, probe.status, probe.out].join(' | ');
    if (i % 10 === 0) t.note(`poll${i}: status="${probe.status}" meta="${probe.meta}" out="${(probe.out || '').slice(0, 250)}" links=${JSON.stringify(probe.links)}`);
    if (/Removed silence below -30 dB:\s*4\.00s/.test(lastText)) { ready = true; break; }
    const pollErr = await t.errorText().catch(() => '');
    if (pollErr && /remove|choose|error/i.test(pollErr) && i > 5) { t.note(`poll error: ${pollErr}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final meta/out: ${lastText.slice(0, 500)}`);
  t.assert(ready, 'output meta "Removed silence below -30 dB: 4.00s -> ..." reflects custom input+threshold');

  // Semantic duration check from meta if present
  const m = lastText.match(/4\.00s\s*(?:->|→)\s*([0-9.]+)s/);
  t.note(`meta duration match: ${JSON.stringify(m)}`);
  t.assert(!!m, 'meta parses source 4.00s and kept duration');
  if (m) {
    const kept = parseFloat(m[1]);
    t.assert(kept > 1.8 && kept < 2.4, `kept duration ~2.06s (kept=${kept}) - silence removed, tones kept`);
    t.assert(kept < 3.5, `kept duration well below 4.00s source (kept=${kept})`);
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'wav' || d.magic === 'wave', `download magic is wav/wave (got ${d.magic}, name=${d.name})`);
    t.assert(/customer-silence-trimmed-silence\.wav$/i.test(d.name || ''), `download filename is customer-silence-trimmed-silence.wav (got ${d.name})`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'remove-silence', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 4).toString() === 'RIFF', 'WAV header RIFF present');
      t.assert(buf.subarray(8, 12).toString() === 'WAVE', 'WAV header WAVE present');
      const channels = buf.readUInt16LE(22);
      const sampleRate = buf.readUInt32LE(24);
      const bits = buf.readUInt16LE(34);
      const dataBytes = buf.readUInt32LE(40);
      const duration = dataBytes / (sampleRate * channels * 2);
      t.note(`wav header: channels=${channels} sampleRate=${sampleRate} bits=${bits} dataBytes=${dataBytes} duration=${duration.toFixed(4)}s fileBytes=${buf.length}`);
      t.assert(bits === 16, `output is 16-bit PCM (got ${bits})`);
      t.assert(sampleRate > 0, `output sampleRate positive (decoded/resampled by AudioContext, got ${sampleRate}; duration is the semantic check)`);
      t.assert(duration > 1.8 && duration < 2.4, `output duration ~2.06s (got ${duration.toFixed(4)}s)`);
      t.assert(duration < 3.0, 'output much shorter than 4.00s source (silence actually removed)');
      if (m) t.assert(Math.abs(duration - parseFloat(m[1])) < 0.05, `output WAV duration matches meta keptSeconds (${duration.toFixed(3)} vs ${m[1]})`);

      let nonZero = 0; let maxAbs = 0;
      const nSamples = Math.floor(dataBytes / (2 * channels));
      for (let i = 0; i < nSamples; i++) {
        const v = buf.readInt16LE(44 + i * 2);
        if (v !== 0) nonZero++;
        const a = Math.abs(v);
        if (a > maxAbs) maxAbs = a;
      }
      t.note(`pcm: samples=${nSamples} nonZero=${nonZero} maxAbs=${maxAbs} nonZeroFrac=${(nonZero / Math.max(1, nSamples)).toFixed(3)}`);
      t.assert(nonZero > nSamples * 0.85, `silence-trimmed audio is mostly tone, not silence (${nonZero}/${nSamples} non-zero)`);
      t.assert(maxAbs > 3000, `trimmed audio has real level (maxAbs=${maxAbs})`);
    } catch (e) {
      t.note(`download semantic check read failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not verify downloaded WAV (${String(e).slice(0, 200)})`);
    }
  }
}
