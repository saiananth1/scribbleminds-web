import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note('heading=' + h);
  t.assert(h && /audio speed/i.test(h), 'heading is Audio Speed: ' + h);

  const hasControls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const factor = document.querySelector('input[name="factor"], #wb-audio-speed-factor');
    const buttons = [...document.querySelectorAll('button')].map(b => b.textContent.trim());
    return { hasFile: !!file, factorValue: factor ? factor.value : null, buttons };
  });
  t.note('controls=' + JSON.stringify(hasControls));
  t.assert(hasControls.hasFile, 'file input present');
  t.assert(hasControls.factorValue === '1.25', 'factor defaults to 1.25: ' + hasControls.factorValue);
  t.assert(hasControls.buttons.some(b => b === 'Audio Speed'), 'primary Audio Speed button present');

  // Custom primary use case: own fixture (1.2s, 440Hz WAV from harness fixtures), not Try sample
  await t.uploadFirst(['sample.wav']);
  const fileCount = await t.page.evaluate(() => document.querySelector('input[type="file"]')?.files?.length || 0);
  t.note('filesSelected=' + fileCount);
  t.assert(fileCount >= 1, 'fixture sample.wav selected in file input');

  // Custom parameter change: 2x speed (distinct from 1.25 default)
  await t.fill('factor', '2');
  const factorAfter = await t.page.evaluate(() => document.querySelector('input[name="factor"]')?.value || '');
  t.note('factorAfter=' + factorAfter);
  t.assert(factorAfter === '2', 'factor set to custom 2: ' + factorAfter);

  // Run as a customer would
  await t.clickButton(/^Audio Speed$/);

  // Poll until output reflects OUR custom 2x input (avoid placeholder false-positive)
  // Meta may render outside [data-wb-output], so poll full body text too.
  let out = '';
  let bodyText = '';
  let err = '';
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    err = await t.errorText();
    if (err) break;
    out = await t.outputText();
    bodyText = await t.page.evaluate(() => document.body.innerText);
    if (/Played at 2/.test(out) || /Played at 2/.test(bodyText)) break;
    await t.page.waitForTimeout(500);
  }
  const combined = out + '\n' + bodyText;
  const snippetIdx = combined.indexOf('Played at');
  t.note('outputText=' + out.slice(0, 500));
  t.note('metaSnippet=' + (snippetIdx >= 0 ? combined.slice(snippetIdx, snippetIdx + 200) : 'NOT FOUND'));
  t.note('errorText=' + err.slice(0, 300));
  t.assert(!err, 'no tool error after run' + (err ? ': ' + err : ''));
  t.assert(/Played at 2/.test(combined), 'output meta reports Played at 2x speed');
  t.assert(/pitch shifts with speed/i.test(combined), 'output meta mentions pitch shifts with speed');

  const hasDl = await t.page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find(x => /download/i.test(x.textContent || ''));
    return a ? { text: a.textContent.trim(), href: (a.getAttribute('href') || '').slice(0, 80), download: a.getAttribute('download') } : null;
  });
  t.note('downloadLink=' + JSON.stringify(hasDl));
  t.assert(hasDl !== null, 'download link present in output');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note('saved=' + JSON.stringify(saved));
  t.assert(saved.length >= 1, 'at least one download captured');
  t.assert(saved.every(d => d.bytes > 0), 'download(s) non-empty');
  const dl = saved.find(d => /sped/i.test(d.name)) || saved[0];
  t.assert(dl && /sped/i.test(dl.name), 'download filename indicates sped: ' + (dl?.name || 'none'));
  t.assert(dl && /wave|wav/i.test(dl.magic || ''), 'download magic is wave/wav: ' + (dl?.magic || 'none'));
  t.assert(dl && dl.name.endsWith('.wav'), 'download ends .wav: ' + (dl?.name || ''));

  // Semantic duration check: sample.wav is 1.2s; at 2x expect ~0.6s WAV.
  // Read the saved file header directly.
  try {
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'audio-speed');
    const filePath = path.join(dlDir, dl.name);
    const buf = fs.readFileSync(filePath);
    const origPath = path.join(process.cwd(), '.scratch', 'fixtures', 'sample.wav');
    const orig = fs.statSync(origPath);
    t.note(`downloadBytes=${buf.length} origBytes=${orig.size} path=${filePath}`);
    t.assert(buf.length > 1000, 'download wav has substantial bytes: ' + buf.length);
    // NOTE: output WAV is resampled (observed 48kHz vs fixture 22050Hz), so byte size vs
    // original is not comparable — duration (below) is the semantic check.
    t.note(`origBytes=${orig.size} downloadBytes=${buf.length} (sample-rate may differ; duration is authoritative)`);
    // Parse WAV fmt + data chunk for duration
    const riff = buf.toString('ascii', 0, 4);
    const wave = buf.toString('ascii', 8, 12);
    const sampleRate = buf.readUInt32LE(24);
    const channels = buf.readUInt16LE(22);
    const bits = buf.readUInt16LE(34);
    let dataBytes = 0;
    for (let off = 12; off + 8 <= buf.length;) {
      const id = buf.toString('ascii', off, off + 4);
      const sz = buf.readUInt32LE(off + 4);
      if (id === 'data') { dataBytes = sz; break; }
      off += 8 + sz + (sz % 2);
    }
    const bytesPerSec = sampleRate * channels * (bits / 8);
    const duration = bytesPerSec ? dataBytes / bytesPerSec : 0;
    t.note(`wav riff=${riff} wave=${wave} sr=${sampleRate} ch=${channels} bits=${bits} dataBytes=${dataBytes} duration=${duration.toFixed(3)}s`);
    t.assert(riff === 'RIFF' && wave === 'WAVE', 'file is RIFF/WAVE');
    t.assert(duration > 0.4 && duration < 0.9, `duration ~0.6s at 2x (half of 1.2s): ${duration.toFixed(3)}s`);
  } catch (e) {
    t.note('wav parse error: ' + String(e));
    t.assert(false, 'wav semantic check failed: ' + String(e).slice(0, 200));
  }
}
