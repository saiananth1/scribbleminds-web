import fs from 'node:fs';
import path from 'node:path';

function writeCustomerWav(filePath, seconds, freq) {
  const sr = 22050;
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * freq * (i / sr)) * 0.5 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
  return { sr, len, bytes: buf.length, seconds, freq };
}

function goertzelMag(samples, sampleRate, targetFreq) {
  const coeff = 2 * Math.cos((2 * Math.PI * targetFreq) / sampleRate);
  let s0 = 0, s1 = 0, s2 = 0;
  for (const v of samples) {
    s0 = v + coeff * s1 - s2;
    s2 = s1; s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return Math.sqrt(Math.max(0, power));
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(!!h, 'page heading present');
  t.assert(/audio joiner/i.test(h), `heading mentions Audio Joiner (got: ${h})`);

  const initial = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input[type="file"]')].map((el) => ({
      multiple: !!el.multiple,
      accept: el.getAttribute('accept') || '',
      name: el.getAttribute('name') || '',
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { inputs, buttons, body: (document.body.innerText || '').slice(0, 1200) };
  }).catch(() => ({ inputs: [], buttons: [], body: '' }));
  t.note(`file inputs: ${JSON.stringify(initial.inputs)}`);
  t.note(`buttons: ${JSON.stringify(initial.buttons)}`);
  t.note(`body snippet: ${(initial.body || '').replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(initial.inputs.length >= 1, `at least 1 file input present (found ${initial.inputs.length})`);
  t.assert(initial.inputs.some((i) => i.multiple), 'a file input accepts multiple files (join needs >=2)');
  t.assert(/audio joiner|choose.*audio|add.*audio/i.test(initial.body), 'page shows audio chooser / Audio Joiner controls');
  t.assert(initial.buttons.some((b) => /audio joiner|join/i.test(b)), `primary join button present (${initial.buttons.join(' | ')})`);

  // PRIMARY real use case with OUR OWN realistic input (not Try sample alone):
  // Part 1: 1.0s 440Hz tone, Part 2: 1.5s 880Hz tone -> joined should be 2.50s,
  // 1-channel WAV, first segment ~440Hz, later segment ~880Hz (order preserved).
  const part1Path = path.join(t.fixtures, 'customer-join-part1.wav');
  const part2Path = path.join(t.fixtures, 'customer-join-part2.wav');
  const p1 = writeCustomerWav(part1Path, 1.0, 440);
  const p2 = writeCustomerWav(part2Path, 1.5, 880);
  t.note(`custom wav1: ${JSON.stringify(p1)} wav2: ${JSON.stringify(p2)}`);
  t.assert(p1.len === 22050 && p2.len === 33075, `custom fixtures are 1.00s + 1.50s at 22050Hz (got ${p1.len}, ${p2.len})`);

  await t.uploadFirst([part1Path, part2Path]);
  await t.page.waitForTimeout(800);

  const afterUpload = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input[type="file"]')];
    const files = els.flatMap((el) => [...(el.files || [])].map((f) => `${f.name}:${f.size}`));
    return { files, body: document.body.innerText || '' };
  }).catch(() => ({ files: [], body: '' }));
  t.note(`after upload files: ${JSON.stringify(afterUpload.files)}`);
  t.assert(afterUpload.files.some((s) => /customer-join-part1\.wav/.test(s)), 'part1 filename recognised after upload');
  t.assert(afterUpload.files.some((s) => /customer-join-part2\.wav/.test(s)), 'part2 filename recognised after upload');
  t.assert(afterUpload.files.length >= 2, `two files queued for joining (got ${afterUpload.files.length})`);

  // Poll until primary button enabled (customer sees it activate)
  let enabled = false;
  for (let i = 0; i < 20 && !enabled; i++) {
    enabled = await t.page.getByRole('button', { name: /audio joiner|join/i }).first().isEnabled().catch(() => false);
    if (!enabled) await t.page.waitForTimeout(500);
  }
  t.note(`join button enabled after upload: ${enabled}`);
  t.assert(enabled, '"Audio Joiner" button enabled after choosing 2 files');

  // Run the way a customer would
  let clicked = false;
  try {
    await t.clickButton(/audio joiner|join/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton failed: ${String(e.message || e).slice(0, 200)}`);
    try {
      await t.page.getByRole('button', { name: /audio joiner|join/i }).first().click();
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked Audio Joiner primary button');

  // Poll ourselves: waitSettled can false-positive on placeholder output.
  let ready = false;
  let lastMeta = '';
  let lastHasDownload = false;
  let lastOut = '';
  for (let i = 0; i < 80; i++) {
    const probe = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
      const out = document.querySelector('[data-wb-output]')?.textContent || '';
      const anchors = [...document.querySelectorAll('a')];
      return {
        meta: meta.trim(),
        out: out.trim(),
        hasDownload: anchors.some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        hasAudio: !!document.querySelector('[data-wb-output] audio'),
      };
    }).catch(() => ({ meta: '', out: '', hasDownload: false, hasAudio: false }));
    lastMeta = probe.meta;
    lastOut = probe.out;
    lastHasDownload = probe.hasDownload;
    if (i % 10 === 0) t.note(`poll${i}: meta="${probe.meta}" out="${probe.out.slice(0, 200)}" dl=${probe.hasDownload} audio=${probe.hasAudio}`);
    if (/Joined\s+2\s+file/i.test(probe.meta)) { ready = true; break; }
    const pollErr = await t.errorText().catch(() => '');
    if (pollErr && /join|choose|decode|error/i.test(pollErr)) { t.note(`poll error: ${pollErr}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final meta: ${lastMeta}`);
  t.note(`final output snippet: ${lastOut.slice(0, 400)}`);
  t.assert(ready, `join produced meta "Joined 2 file(s)..." (meta: ${lastMeta})`);
  t.assert(/Joined\s+2\s+file\(s\)\s+into\s+1-channel\s+WAV/i.test(lastMeta), `meta says joined 2 files into 1-channel WAV (meta: ${lastMeta})`);
  t.assert(/2\.5\d*s\)/.test(lastMeta), `meta duration ~2.50s for 1.0+1.5s inputs (meta: ${lastMeta})`);
  t.assert(lastHasDownload, 'download link present in output actions');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  // Download verification: non-empty RIFF/WAVE, correct duration, order preserved.
  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${hadLink}`);
  await t.page.waitForTimeout(1000);
  let dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (!dl.length) {
    const clicked2 = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      if (a) { a.click(); return true; }
      return false;
    }).catch(() => false);
    t.note(`fallback anchor click: ${clicked2}`);
    await t.page.waitForTimeout(1000);
    dl = await t.saveDownloads();
    t.note(`downloads after fallback: ${JSON.stringify(dl)}`);
  }
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 10000, `download non-empty / plausible for 2.5s WAV >10000 bytes (${d.bytes})`);
    t.assert(d.magic === 'wave' || d.magic === 'wav', `download magic is wave/RIFF (got ${d.magic}, name=${d.name})`);
    t.assert(/joined-audio\.wav$/i.test(d.name || ''), `download filename is joined-audio.wav (got ${d.name})`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-joiner', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 4).toString() === 'RIFF', 'WAV header RIFF present');
      t.assert(buf.subarray(8, 12).toString() === 'WAVE', 'WAV header WAVE present');
      const channels = buf.readUInt16LE(22);
      const sampleRate = buf.readUInt32LE(24);
      const bits = buf.readUInt16LE(34);
      const dataBytes = buf.readUInt32LE(40);
      const frames = dataBytes / (channels * 2);
      const duration = frames / sampleRate;
      t.note(`joined wav header: ch=${channels} sr=${sampleRate} bits=${bits} dataBytes=${dataBytes} duration=${duration.toFixed(4)}s fileBytes=${buf.length}`);
      t.assert(channels === 1, `joined output is 1-channel (mono inputs) (got ${channels})`);
      t.assert(bits === 16, `output is 16-bit PCM (got ${bits})`);
      t.assert(sampleRate > 0, `sampleRate positive (got ${sampleRate})`);
      t.assert(Math.abs(duration - 2.5) < 0.06, `output duration ~2.50s = 1.0s part1 + 1.5s part2 (got ${duration.toFixed(4)}s)`);
      t.assert(dataBytes === buf.length - 44, `data chunk size matches file-44 (${dataBytes} vs ${buf.length - 44})`);

      // Order/frequency semantic check: first segment should be 440Hz-dominant,
      // the tail (in part2) 880Hz-dominant, proving both clips joined in order.
      const all = [];
      for (let i = 0; i < frames; i++) all.push(buf.readInt16LE(44 + i * 2) / 32768);
      const seg = (fromSec, toSec) => {
        const a = Math.floor(fromSec * sampleRate), b = Math.floor(toSec * sampleRate);
        return all.slice(a, b);
      };
      const first = seg(0.1, 0.9);
      const tail = seg(1.7, 2.4);
      const f440First = goertzelMag(first, sampleRate, 440);
      const f880First = goertzelMag(first, sampleRate, 880);
      const f440Tail = goertzelMag(tail, sampleRate, 440);
      const f880Tail = goertzelMag(tail, sampleRate, 880);
      t.note(`goertzel first(0.1-0.9s): 440=${f440First.toFixed(1)} 880=${f880First.toFixed(1)} | tail(1.7-2.4s): 440=${f440Tail.toFixed(1)} 880=${f880Tail.toFixed(1)}`);
      t.assert(f440First > f880First * 3, `first segment dominated by 440Hz part1 (440=${f440First.toFixed(1)} vs 880=${f880First.toFixed(1)})`);
      t.assert(f880Tail > f440Tail * 3, `tail segment dominated by 880Hz part2 (880=${f880Tail.toFixed(1)} vs 440=${f440Tail.toFixed(1)})`);
      let nonZero = 0, maxAbs = 0;
      for (const v of all) { if (v !== 0) nonZero++; const a = Math.abs(v); if (a > maxAbs) maxAbs = a; }
      t.note(`pcm: frames=${frames} nonZero=${nonZero} maxAbs=${maxAbs.toFixed(3)}`);
      t.assert(nonZero > frames * 0.5, `joined audio non-silent (${nonZero}/${frames})`);
      t.assert(maxAbs > 0.1, `joined audio has real level (maxAbs=${maxAbs.toFixed(3)})`);
    } catch (e) {
      t.note(`download semantic check failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not verify downloaded WAV (${String(e).slice(0, 200)})`);
    }
  }
}
