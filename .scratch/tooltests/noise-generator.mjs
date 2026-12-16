import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/White, Pink & Brown Noise Generator/i.test(h), `heading is White, Pink & Brown Noise Generator: ${h}`);

  // Controls present
  const kindCount = await t.page.locator('select[name="kind"]').count();
  t.assert(kindCount > 0, `Noise color (kind) select present (count=${kindCount})`);
  const durCount = await t.page.locator('input[name="duration"]').count();
  t.assert(durCount > 0, `Duration (duration) input present (count=${durCount})`);
  const genCount = (await t.page.getByRole('button', { name: /Generate Noise/i }).count()) > 0;
  t.assert(genCount, 'Generate Noise button present');

  if (kindCount > 0) {
    const opts = await t.page.locator('select[name="kind"] option').evaluateAll((els) => els.map((e) => e.value).join(',')).catch(() => '');
    t.note(`kind options: ${opts}`);
    t.assert(/white/.test(opts) && /pink/.test(opts) && /brown/.test(opts), `kind options include white/pink/brown: ${opts}`);
  }

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // a customer wanting a short brown-noise clip for focus/sleep masking.
  // Default is pink / 4s, so brown / 3s is a distinct custom choice.
  await t.fill('kind', 'brown');
  await t.fill('duration', '3');
  await t.page.waitForTimeout(300);

  const kindVal = await t.page.locator('select[name="kind"]').first().inputValue().catch(() => '');
  const durVal = await t.page.locator('input[name="duration"]').first().inputValue().catch(() => '');
  t.note(`after fill: kind=${kindVal} duration=${durVal}`);
  t.assert(kindVal === 'brown', `kind set to custom brown (got "${kindVal}")`);
  t.assert(durVal === '3', `duration set to custom 3 (got "${durVal}")`);

  await t.clickButton(/Generate Noise/i);

  // Poll ourselves: harness waitSettled() can return instantly on placeholder
  // text inside [data-wb-output].
  let outText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    errText = await t.errorText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (/Generated 3s of brown noise/i.test(outText) || /Generated 3s of brown noise/i.test(body)) { produced = true; break; }
    if (errText) break;
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (hasDl && /brown-noise\.wav/i.test(body)) { produced = true; break; }
  }
  if (!/Generated/i.test(outText)) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    const m = body.match(/Generated[^\n]*/i);
    if (m) outText = m[0];
    t.note(`body excerpt: ${body.slice(0, 900)}`);
  }
  t.note(`polled produced=${produced} err=${errText} out=${outText.slice(0, 300)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced || /Generated 3s of brown noise/i.test(outText), `tool produced brown-noise output meta (produced=${produced})`);
  t.assert(/Generated 3s of brown noise \(WAV\)/i.test(outText), `output meta correctly says Generated 3s of brown noise (WAV): ${outText.slice(0, 200)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (bytes=${d.bytes})`);
    t.assert(d.magic === 'wav' || d.magic === 'riff' || d.magic === 'wave', `download magic is wav/riff/wave (magic=${d.magic}, name=${d.name})`);
    t.assert(/brown-noise\.wav/i.test(d.name), `download filename is brown-noise.wav (name=${d.name})`);
    // Expected size for 3s mono 22050 Hz 16-bit WAV: 44 + 22050*3*2 = 132344
    const expected = 44 + 22050 * 3 * 2;
    t.assert(Math.abs(d.bytes - expected) <= 4, `WAV size matches 3s @22050Hz 16-bit (${d.bytes} vs expected ${expected})`);

    // Semantic audio check: RIFF/WAVE header and non-silent PCM samples
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', t.slug, d.name);
      const buf = fs.readFileSync(dest);
      const headerOk = buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WAVE' && buf.subarray(36, 40).toString() === 'data';
      t.assert(headerOk, `WAV header RIFF/WAVE/data present (got ${buf.subarray(0, 4).toString()}/${buf.subarray(8, 12).toString()}/${buf.subarray(36, 40).toString()})`);
      const sr = buf.readUInt32LE(24);
      t.assert(sr === 22050, `sample rate is 22050 (got ${sr})`);
      let sumSq = 0;
      let maxAbs = 0;
      let nonZero = 0;
      const n = Math.floor((buf.length - 44) / 2);
      for (let i = 0; i < n; i++) {
        const v = buf.readInt16LE(44 + i * 2);
        const a = Math.abs(v);
        if (a > maxAbs) maxAbs = a;
        if (v !== 0) nonZero++;
        sumSq += (v / 32768) ** 2;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, n));
      t.note(`wav samples=${n} nonzero=${nonZero} maxAbs=${maxAbs} rms=${rms.toFixed(4)}`);
      t.assert(n === 22050 * 3, `sample count matches 3 seconds (samples=${n})`);
      t.assert(nonZero > n * 0.9, `audio is not silent (nonZero=${nonZero}/${n})`);
      t.assert(maxAbs > 1000, `audio has meaningful amplitude (maxAbs=${maxAbs})`);
      t.assert(rms > 0.01, `audio RMS above silence (rms=${rms.toFixed(4)})`);
    } catch (e) {
      t.note(`wav semantic check failed to read file: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not read downloaded WAV for semantic check: ${String(e).slice(0, 200)}`);
    }
  }
}
