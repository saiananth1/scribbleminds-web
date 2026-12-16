import fs from 'node:fs';
import path from 'node:path';

function writeCustomerWav(filePath, seconds = 2.0, freq = 660) {
  const sr = 22050;
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 1200, (len - i) / 1200);
    const v = Math.sin(2 * Math.PI * freq * (i / sr)) * 0.5 * env;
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
  t.assert(/audio trimmer/i.test(h), `heading mentions Audio Trimmer (got: ${h.trim()})`);

  const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body snippet: ${body.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/choose audio file/i.test(body), 'page shows "Choose audio file" control');
  t.assert(/start \(seconds\)/i.test(body), 'page shows Start (seconds) field');
  t.assert(/end \(seconds\)/i.test(body), 'page shows End (seconds) field');
  t.assert(/Trim Audio/i.test(body), 'page shows "Trim Audio" primary action');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'audio file input present');
  const trimBtnCount = await t.page.getByRole('button', { name: /trim audio/i }).count();
  t.assert(trimBtnCount > 0, `primary "Trim Audio" button present by role (count=${trimBtnCount})`);

  const fieldInfo = await t.page.evaluate(() => {
    const v = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? { value: el.value, type: el.type || el.tagName } : null;
    };
    return { start: v('start'), end: v('end') };
  }).catch(() => ({}));
  t.note(`field info: ${JSON.stringify(fieldInfo)}`);
  t.assert(!!fieldInfo.start, 'field "start" present');
  t.assert(!!fieldInfo.end, 'field "end" present');

  // PRIMARY real use case with OUR OWN input (not Try sample alone):
  // build a 2.0s 660Hz WAV, upload it, trim middle 0.5s-1.5s => exactly 1.00s out.
  const wavPath = path.join(t.fixtures, 'customer-trim.wav');
  const src = writeCustomerWav(wavPath, 2.0, 660);
  t.note(`built custom wav ${wavPath} sr=${src.sr} samples=${src.len} bytes=${src.bytes}`);
  t.assert(src.bytes === 44 + src.len * 2 && src.len === 44100, 'custom WAV fixture is 2.00s at 22050 Hz');

  await t.uploadFirst([wavPath]);
  await t.page.waitForTimeout(600);
  const chosenName = await t.page.evaluate(() => {
    const inp = document.querySelector('input[type="file"]');
    return inp && inp.files && inp.files[0] ? inp.files[0].name : '';
  }).catch(() => '');
  t.note(`uploaded file name in input: ${chosenName}`);
  t.assert(chosenName === 'customer-trim.wav', `uploaded customer-trim.wav recognised (got: ${chosenName})`);

  // Custom trim range: 0.5 -> 1.5 seconds
  if (fieldInfo.start && fieldInfo.end) {
    await t.fill('start', '0.5');
    await t.fill('end', '1.5');
  } else {
    await t.page.getByLabel(/start/i).first().fill('0.5');
    await t.page.getByLabel(/end/i).first().fill('1.5');
  }

  const readback = await t.page.evaluate(() => {
    const v = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? el.value : ''; };
    return { start: v('start'), end: v('end') };
  }).catch(() => ({}));
  t.note(`field readback: ${JSON.stringify(readback)}`);
  t.assert(readback.start === '0.5' && readback.end === '1.5',
    `custom trim range entered start=0.5 end=1.5 (got start=${readback.start} end=${readback.end})`);

  // Wait until primary button enabled, as a customer would see it activate
  let enabled = false;
  for (let i = 0; i < 16 && !enabled; i++) {
    // This workbench variant has no button[data-run]; check the Trim Audio button by role.
    enabled = await t.page.getByRole('button', { name: /trim audio/i }).first().isEnabled().catch(() => false);
    if (!enabled) await t.page.waitForTimeout(500);
  }
  t.note(`Trim Audio button enabled after upload: ${enabled}`);
  t.assert(enabled, '"Trim Audio" button enabled after choosing audio');

  // Run the tool the way a customer would
  await t.clickButton(/trim audio/i);

  // Poll explicitly (harness waitSettled can return early on placeholder output)
  let ready = false;
  let lastMeta = '';
  for (let i = 0; i < 60; i++) {
    const probe = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
      const status = document.querySelector('[data-wb-status]')?.textContent || '';
      const out = document.querySelector('[data-wb-output]')?.textContent || '';
      const links = [...document.querySelectorAll('a')].map((a) => a.textContent || '').filter((x) => /download/i.test(x));
      return { meta, status, out, links };
    }).catch(() => ({ meta: '', status: '', out: '', links: [] }));
    lastMeta = probe.meta || probe.out || '';
    if (i % 10 === 0) t.note(`poll${i}: status="${probe.status}" meta="${probe.meta}" out="${(probe.out || '').slice(0, 200)}" links=${JSON.stringify(probe.links)}`);
    if (/Trimmed to 1\.00s WAV/.test(lastMeta)) { ready = true; break; }
    const pollErr = await t.errorText().catch(() => '');
    if (pollErr) { t.note(`poll error: ${pollErr}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final meta/out: ${lastMeta.slice(0, 400)}`);
  t.assert(ready, 'trim produced meta "Trimmed to 1.00s WAV" for 0.5-1.5s range');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  // Download and verify semantically: RIFF/WAVE, 16-bit PCM, duration ~1.00s, non-silent
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'wav' || d.magic === 'wave', `download magic is wav/wave (got ${d.magic}, name=${d.name})`);
    t.assert(/customer-trim-trimmed\.wav$/i.test(d.name || ''), `download filename is customer-trim-trimmed.wav (got ${d.name})`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-trim', d.name);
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
      t.assert(channels >= 1, `output has >=1 channel (got ${channels})`);
      t.assert(sampleRate > 0, `output sampleRate positive (got ${sampleRate})`);
      t.assert(dataBytes === buf.length - 44, `data chunk size matches file size-44 (${dataBytes} vs ${buf.length - 44})`);
      t.assert(Math.abs(duration - 1.0) < 0.02, `output duration ~1.00s from 0.5-1.5 trim (got ${duration.toFixed(4)}s)`);
      t.assert(duration < 2.0, 'output is shorter than 2.00s source (actually trimmed)');

      // Non-silent semantic check: PCM samples should contain the tone, not silence
      let nonZero = 0; let maxAbs = 0;
      const nSamples = Math.floor(dataBytes / 2);
      for (let i = 0; i < nSamples; i++) {
        const v = buf.readInt16LE(44 + i * 2);
        if (v !== 0) nonZero++;
        const a = Math.abs(v);
        if (a > maxAbs) maxAbs = a;
      }
      t.note(`pcm: samples=${nSamples} nonZero=${nonZero} maxAbs=${maxAbs}`);
      t.assert(nonZero > nSamples * 0.5, `trimmed audio is non-silent (${nonZero}/${nSamples} samples non-zero)`);
      t.assert(maxAbs > 3000, `trimmed audio has real level (maxAbs=${maxAbs})`);
    } catch (e) {
      t.note(`download semantic check read failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not verify downloaded WAV (${String(e).slice(0, 200)})`);
    }
  }
}
