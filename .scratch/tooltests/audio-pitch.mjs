import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/audio pitch/i.test(heading), `heading is Audio Pitch (got: ${heading.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const numberInfo = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((el) => ({
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      id: el.id || '',
      value: el.value || '',
    }));
    return inputs;
  }).catch(() => []);
  t.note(`inputs: ${JSON.stringify(numberInfo)}`);
  const hasSemitones = numberInfo.some((i) => i.name === 'semitones' || i.id === 'semitones' || i.type === 'number');
  t.assert(hasSemitones, 'semitones number control present');

  // PRIMARY real use case with my OWN input: upload fixture 440Hz tone and shift DOWN 3 semitones
  // (distinct from default +2). Expected: 440 * 2^(-3/12) ~= 370 Hz, meta "-3 semitone(s) (-300 cents)".
  await t.uploadFirst(['sample.wav']);
  await t.page.waitForTimeout(600);

  let filled = false;
  try {
    await t.fill('semitones', '-3');
    filled = true;
  } catch (e) {
    t.note(`t.fill(semitones) failed, falling back: ${String(e).slice(0, 200)}`);
  }
  if (!filled) {
    await t.page.locator('input[type="number"]').first().fill('-3');
  }
  await t.page.waitForTimeout(300);
  const semiVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="semitones"]') || document.querySelector('input[type="number"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`semitones value after fill: ${semiVal}`);
  t.assert(semiVal === '-3', `semitones set to custom -3 (got: ${semiVal})`);

  // Run the way a customer would: primary action button
  await t.clickButton(/Audio Pitch/i);
  t.note('clicked Audio Pitch primary button');

  // Poll until output reflects MY custom input (-3), not placeholder/default (+2)
  let out = '';
  let err = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    err = await t.errorText().catch(() => '');
    if (err) break;
    // Meta may not be in [data-wb-output] (first run: that selector stayed empty
    // while download succeeded) — poll full page text for my custom -3 marker.
    out = await t.page.evaluate(() => {
      const wb = document.querySelector('[data-wb-output]');
      const wbText = wb ? (wb.textContent || '') : '';
      const bodyText = document.body ? (document.body.innerText || document.body.textContent || '') : '';
      const idx = bodyText.search(/Pitch shifted/i);
      const snippet = idx >= 0 ? bodyText.slice(Math.max(0, idx - 50), idx + 300) : '';
      return `${wbText}\n${snippet}`;
    }).catch(() => '');
    if (out && out.includes('-3') && /semitone/i.test(out)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${out.slice(0, 500)}`);
  t.note(`error text: ${err}`);

  t.assert(!err, `no tool error (err=${err || 'none'})`);
  t.assert(/-3\s*semitone/i.test(out), `output reports custom -3 semitones: ${out.slice(0, 200)}`);
  t.assert(out.includes('-300') && /cents/i.test(out), `output reports -300 cents: ${out.slice(0, 200)}`);
  t.assert(/duration unchanged/i.test(out), `output says duration unchanged: ${out.slice(0, 200)}`);

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink (count=${saved.length})`);
  if (saved.length > 0) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(['wav', 'wave'].includes(String(d.magic).toLowerCase()), `download magic is wav/wave (got: ${d.magic})`);
    t.assert(/pitch/i.test(d.name) && /\.wav$/i.test(d.name), `download name is pitched wav (got: ${d.name})`);

    // Semantic audio check: parse downloaded WAV, estimate dominant freq by upward zero crossings
    // in a middle segment. Input sample.wav is a 440Hz sine (harness fixture). -3 semitones => ~370Hz.
    try {
      const fpath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-pitch', d.name);
      const buf = fs.readFileSync(fpath);
      const isRiff = buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WAVE';
      t.assert(isRiff, 'downloaded file has RIFF/WAVE header');
      const sampleRate = buf.readUInt32LE(24);
      const numChannels = buf.readUInt16LE(22);
      const dataBytes = buf.length - 44;
      const frames = Math.floor(dataBytes / (2 * numChannels));
      const duration = frames / sampleRate;
      t.note(`wav sampleRate=${sampleRate} channels=${numChannels} frames=${frames} duration=${duration.toFixed(3)}s`);
      t.assert(duration > 1.0 && duration < 1.45, `output duration ~1.2s unchanged (got ${duration.toFixed(3)}s)`);

      const startSec = 0.35;
      const endSec = 0.85;
      const startFrame = Math.floor(startSec * sampleRate);
      const endFrame = Math.min(frames, Math.floor(endSec * sampleRate));
      let crossings = 0;
      let prev = 0;
      let startedMid = false;
      for (let i = startFrame; i < endFrame; i++) {
        const v = buf.readInt16LE(44 + i * 2 * numChannels);
        if (!startedMid) { prev = v; startedMid = true; continue; }
        if (prev < 0 && v >= 0) crossings++;
        prev = v;
      }
      const segDur = (endFrame - startFrame) / sampleRate;
      const freq = crossings / segDur;
      t.note(`estimated freq: ${freq.toFixed(1)} Hz (crossings=${crossings} seg=${segDur.toFixed(3)}s, expected ~370Hz from 440Hz -3 semis)`);
      t.assert(freq > 330 && freq < 415, `dominant freq shifted down to ~370Hz (got ${freq.toFixed(1)}Hz, input 440Hz)`);
    } catch (e) {
      t.note(`wav parse error: ${String(e).slice(0, 300)}`);
      t.assert(false, `could parse downloaded wav for freq check: ${String(e).slice(0, 200)}`);
    }
  }
}
