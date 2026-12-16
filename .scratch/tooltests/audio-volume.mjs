import fs from 'node:fs';
import path from 'node:path';

function writeCustomWav(filePath, seconds = 2.0, freq = 660, sr = 22050, amp = 0.25) {
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * freq * (i / sr)) * amp * env;
    const s = Math.round(v * 32767);
    if (Math.abs(s) > peak) peak = Math.abs(s);
    buf.writeInt16LE(s, 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
  return { bytes: buf.length, peak, sr, len };
}

function parseWav(buf) {
  // Find data chunk (our WAVs are canonical 44-byte header, but honored robustly)
  let off = 12;
  let sr = 0, ch = 0, bits = 0, dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.subarray(off, off + 4).toString('ascii');
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      ch = buf.readUInt16LE(off + 10);
      sr = buf.readUInt32LE(off + 12);
      bits = buf.readUInt16LE(off + 22);
    } else if (id === 'data') {
      dataOff = off + 8; dataLen = size; break;
    }
    off += 8 + size + (size % 2);
  }
  let peak = 0, samples = 0;
  if (dataOff > 0 && bits === 16) {
    samples = Math.floor(dataLen / 2 / Math.max(1, ch));
    for (let i = 0; i + 1 < dataLen && dataOff + i + 1 < buf.length; i += 2) {
      const v = Math.abs(buf.readInt16LE(dataOff + i));
      if (v > peak) peak = v;
    }
  }
  return { sr, ch, bits, dataOff, dataLen, peak, samples };
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Audio Volume/i.test(heading), `heading is Audio Volume: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(/decibel|louder|quieter|volume/i.test(bodyText), 'page copy mentions volume/decibels');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `at least 1 file input present (found ${fileCount})`);

  const dbLoc = t.page.locator('input[name="decibels"], textarea[name="decibels"], select[name="decibels"]').first();
  const dbCount = await dbLoc.count();
  t.assert(dbCount >= 1, `decibels field present (found ${dbCount})`);
  let defaultDb = '';
  if (dbCount >= 1) {
    defaultDb = await dbLoc.inputValue().catch(() => '');
    t.note(`default decibels value: ${defaultDb}`);
    t.assert(defaultDb === '-6', `default decibels is -6 (got "${defaultDb}")`);
  }

  // PRIMARY real use case with OWN input: 2.0s 660Hz tone at amp 0.25 (peak ~8192),
  // distinct from harness fixture sample.wav (1.2s 440Hz amp 0.5, peak 16383) and Try-sample.
  const customName = 'custom-volume-qa.wav';
  const customPath = path.join(t.fixtures, customName);
  const info = writeCustomWav(customPath, 2.0, 660, 22050, 0.25);
  t.note(`custom wav: ${customPath} bytes=${info.bytes} peak=${info.peak} sr=${info.sr} len=${info.len}`);
  t.assert(info.bytes > 80000, `custom wav plausible size (${info.bytes})`);
  t.assert(info.peak > 7500 && info.peak < 9000, `custom wav input peak ~8192 (got ${info.peak})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(700);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(new RegExp(customName.replace(/\./g, '\\.'), 'i').test(afterUpload), 'uploaded filename custom-volume-qa.wav shown in workspace');

  // Custom parameter: +6 dB instead of default -6 dB. Expected gain 10^(6/20)=1.995 -> x2.00
  await t.fill('decibels', '6');
  await t.page.waitForTimeout(300);
  let dbNow = '';
  try { dbNow = await t.page.locator('input[name="decibels"]').first().inputValue(); } catch {}
  t.note(`decibels after fill: ${dbNow}`);
  t.assert(dbNow === '6', `decibels field set to custom +6 (got "${dbNow}")`);

  // Run the way a customer would: click primary action button.
  let clicked = false;
  try {
    await t.clickButton(/Audio Volume/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Audio Volume failed: ${String(e.message || e).slice(0, 200)}`);
    try {
      await t.page.getByRole('button', { name: /Audio Volume/i }).first().click({ timeout: 8000 });
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked Audio Volume primary button');

  // Poll until output reflects OUR custom +6dB input (waitSettled can false-positive on placeholder).
  let output = '';
  let fullText = '';
  let hasDownload = false;
  for (let i = 0; i < 120; i++) {
    const snap = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const links = [...document.querySelectorAll('a')];
      return {
        out: out ? (out.textContent || '').trim() : '',
        body: document.body ? document.body.innerText : '',
        hasDl: links.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        err: (() => { const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]'); return e ? (e.textContent || '').trim() : ''; })(),
      };
    }).catch(() => ({ out: '', body: '', hasDl: false, err: '' }));
    output = snap.out || '';
    fullText = snap.body || '';
    hasDownload = !!snap.hasDl;
    const combined = `${output}\n${fullText}`;
    if (/\+6\s*dB/.test(combined) && /2\.00/.test(combined)) { if (!output) output = fullText; break; }
    if (snap.err && i > 4) { t.note(`error seen while polling: ${snap.err.slice(0, 200)}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${output.slice(0, 500)}`);
  t.note(`fullText after run snippet around meta: ${(fullText.match(/.{0,80}\+6\s*dB.{0,80}/)?.[0] || fullText.slice(0, 500))}`);
  t.note(`hasDownloadLink=${hasDownload}`);
  if (!output) output = fullText;
  t.assert(/Volume\s*\+6\s*dB/i.test(output), `output meta says Volume +6 dB (output: "${output.slice(0, 200)}")`);
  t.assert(/2\.00/.test(output), `output meta says x2.00 gain for +6dB (output: "${output.slice(0, 200)}")`);
  // Ensure it did not silently use default -6
  t.assert(!/Volume\s*-6\s*dB/i.test(output), 'output is not default -6 dB');
  t.assert(hasDownload, 'download link present after run');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error displayed (got: "${errText.slice(0, 200)}")`);

  // Download and verify semantically
  const clickedDl = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${clickedDl}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured via harness (${saved.length} file(s))`);
  if (saved.length >= 1) {
    const first = saved[0];
    t.assert(first.bytes > 1000, `download non-empty bytes=${first.bytes}`);
    t.assert(first.magic === 'wave', `download magic is wave/WAV (got ${first.magic})`);
    t.assert(/volume/i.test(first.name), `download filename mentions volume: ${first.name}`);
    t.assert(/custom-volume-qa/i.test(first.name), `download filename derived from custom upload stem: ${first.name}`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, first.name);
    t.assert(fs.existsSync(dlPath), `download file exists on disk: ${dlPath}`);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WAVE', 'download is RIFF/WAVE');
      const parsed = parseWav(buf);
      t.note(`parsed download: sr=${parsed.sr} ch=${parsed.ch} bits=${parsed.bits} samples=${parsed.samples} peak=${parsed.peak}`);
      t.assert(parsed.sr > 0, `download has valid sampleRate (got ${parsed.sr}; browser decodeAudioData may resample 22050->48000)`);
      const durSec = parsed.sr > 0 ? parsed.samples / parsed.sr : 0;
      t.assert(Math.abs(durSec - 2.0) < 0.05, `download duration preserved ~2.0s (samples=${parsed.samples} sr=${parsed.sr} dur=${durSec.toFixed(3)}s)`);
      // Semantic audio check: +6dB => peak should ~double 8192 -> ~16300, not clipping at 32767, ratio 1.85-2.15
      const ratio = info.peak > 0 ? parsed.peak / info.peak : 0;
      t.note(`peak ratio out/in = ${ratio.toFixed(3)} (out peak ${parsed.peak} vs in ${info.peak})`);
      t.assert(parsed.peak > 14000 && parsed.peak < 19000, `output peak ~16300 for +6dB on 0.25-amp tone (got ${parsed.peak})`);
      t.assert(ratio > 1.85 && ratio < 2.15, `output/input peak ratio ~2.00 for +6dB (got ${ratio.toFixed(3)})`);
    }
  }
}
