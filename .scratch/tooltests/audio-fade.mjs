import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Audio Fade/i.test(heading), `heading is Audio Fade (got: ${heading.trim() || 'empty'})`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const fadeInCount = await t.page.locator('input[name="fadeIn"]').count();
  const fadeOutCount = await t.page.locator('input[name="fadeOut"]').count();
  t.assert(fadeInCount > 0, `fadeIn input present (count=${fadeInCount})`);
  t.assert(fadeOutCount > 0, `fadeOut input present (count=${fadeOutCount})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Fade in/i.test(bodyText) && /Fade out/i.test(bodyText), 'page labels Fade in / Fade out controls');

  // Own realistic input: a 3-second constant-amplitude 440 Hz tone (no built-in
  // envelope), so any fade in the output must come from this tool's processing.
  const sr = 22050;
  const seconds = 3;
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const v = Math.sin(2 * Math.PI * 440 * (i / sr)) * 0.5;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  const customPath = path.join(t.fixtures, 'custom-fade-tone.wav');
  fs.writeFileSync(customPath, buf);
  t.note(`custom wav written: ${customPath} (${buf.length} bytes, ${seconds}s constant 440Hz @0.5)`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(600);

  // Custom parameter change (defaults are 2s / 2s): distinctive 0.5s in, 0.7s out.
  await t.fill('fadeIn', '0.5');
  await t.fill('fadeOut', '0.7');
  const fadeInVal = await t.page.locator('input[name="fadeIn"]').first().inputValue().catch(() => '');
  const fadeOutVal = await t.page.locator('input[name="fadeOut"]').first().inputValue().catch(() => '');
  t.assert(String(fadeInVal) === '0.5', `fadeIn set to 0.5 (got: ${fadeInVal})`);
  t.assert(String(fadeOutVal) === '0.7', `fadeOut set to 0.7 (got: ${fadeOutVal})`);

  await t.clickButton(/Audio Fade/i);

  // Poll until output reflects OUR custom values (avoid placeholder false positives).
  // Meta may be shown outside [data-wb-output], so poll full body text too, and
  // stop early once a blob download link is ready.
  const expected = 'Applied 0.5s fade-in and 0.7s fade-out';
  let output = '';
  let err = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    err = await t.errorText();
    if (err) break;
    const wbOut = await t.outputText();
    const bodyNow = await t.page.locator('body').innerText().catch(() => '');
    output = wbOut || bodyNow;
    if (bodyNow.includes(expected)) { output = bodyNow; break; }
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (hasDl && bodyNow.includes('Applied')) { output = bodyNow; break; }
    if (hasDl && Date.now() - started > 15000) { output = bodyNow; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled output: ${output.slice(0, 300)}`);
  if (err) t.note(`error text: ${err}`);
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(output.includes(expected), `output contains "${expected}" (got: ${output.slice(0, 200)})`);

  const clicked = await t.clickDownloadLink();
  t.note(`download link clicked: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 1000), `download(s) non-empty >1KB: ${JSON.stringify(saved)}`);
    t.assert(saved.some((d) => d.magic === 'wave'), `download is WAV (magic wave): ${JSON.stringify(saved.map((d) => d.magic))}`);
    t.assert(saved.some((d) => /fade\.wav$/i.test(d.name)), `download filename ends -fade.wav: ${saved.map((d) => d.name).join(',')}`);

    // Semantic audio check on the downloaded WAV file itself.
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-fade', saved[0].name);
    try {
      const outBuf = fs.readFileSync(dlPath);
      t.assert(outBuf.subarray(0, 4).toString() === 'RIFF' && outBuf.subarray(8, 12).toString() === 'WAVE', 'downloaded file has RIFF/WAVE header');
      const dataBytes = outBuf.readUInt32LE(40);
      const sampleRate = outBuf.readUInt32LE(24);
      const n = Math.floor(dataBytes / 2);
      const sampleAt = (i) => outBuf.readInt16LE(44 + i * 2);
      const maxAbs = (from, to) => { let m = 0; for (let i = from; i < to && i < n; i++) m = Math.max(m, Math.abs(sampleAt(i))); return m; };
      const headMax = maxAbs(0, Math.min(100, n));
      const midStart = Math.floor(n * 0.45);
      const midMax = maxAbs(midStart, Math.min(midStart + Math.floor(sampleRate * 0.5), n));
      const tailMax = maxAbs(Math.max(0, n - 100), n);
      t.note(`wav analysis: samples=${n} sr=${sampleRate} headMax(0-100)=${headMax} midMax=${midMax} tailMax(last100)=${tailMax}`);
      t.assert(dataBytes > 0 && n > sr * 2, `output duration >2s worth of samples (n=${n}, sr=${sampleRate})`);
      t.assert(midMax > 10000, `middle of output is loud/full amplitude (midMax=${midMax})`);
      t.assert(headMax < midMax * 0.05, `start is faded near silence vs middle (headMax=${headMax} < 5% of ${midMax})`);
      t.assert(tailMax < midMax * 0.05, `end is faded near silence vs middle (tailMax=${tailMax} < 5% of ${midMax})`);
    } catch (e) {
      t.assert(false, `failed to analyse downloaded wav at ${dlPath}: ${String(e).slice(0, 200)}`);
    }
  }
}
