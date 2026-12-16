import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/audio waveform/i.test(h), `heading is Audio Waveform: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/\.wav/i.test(accept || '') && /\.mp3/i.test(accept || ''), `file accept covers .wav/.mp3: ${accept}`);

  const btnCount = await t.page.getByRole('button', { name: /Audio Waveform/i }).count();
  t.assert(btnCount > 0, `primary Audio Waveform button present (count=${btnCount})`);
  t.assert((await t.page.getByRole('button', { name: /Try sample/i }).count()) > 0, 'Try sample button present');

  // Custom realistic input: our OWN 2.30s voice-note style WAV (distinct from the 1.20s
  // built-in sample) — 440Hz then 660Hz, 22050Hz mono, amplitude 0.55 with fade envelope.
  const sr = 22050;
  const seconds = 2.3;
  const len = Math.round(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const time = i / sr;
    const env = Math.min(1, i / 800, (len - i) / 800);
    const freq = time < 1.15 ? 440 : 660;
    const v = Math.sin(2 * Math.PI * freq * time) * 0.55 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  const customName = 'voicenote-waveform.wav';
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, buf);
  t.note(`custom ${customName} bytes=${buf.length} sr=${sr} duration=${seconds}s samples=${len}`);
  t.assert(buf.length === 44 + len * 2, `custom wav size correct (${buf.length})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(500);
  const labelAfter = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`file label after upload=${labelAfter}`);
  t.assert(new RegExp(customName.replace('.', '\\.')).test(labelAfter || '') || bodyAfterUpload.includes(customName),
    `uploaded custom filename shown after upload: ${labelAfter || '(body check)'}`);

  // Run the tool as a customer would
  await t.clickButton(/Audio Waveform/i);

  // Poll until output reflects OUR custom input (2.30s), not placeholder/sample (1.20s).
  // [data-wb-output] may hold placeholder text, so do not rely on waitSettled alone.
  let settled = 'timeout';
  try {
    await t.page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      const hasMeta = /Waveform of 2\.30s audio rendered to PNG/i.test(txt);
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const errEl = document.querySelector('#tool-form-error,[data-wb-error],[role="alert"]');
      const hasErr = errEl && errEl.textContent.trim() ? errEl.textContent.trim() : '';
      return hasMeta || (hasDl && /2\.30s/.test(txt)) || hasErr;
    }, null, { timeout: 30000 });
    const errNow = await t.errorText();
    settled = errNow ? 'error' : 'output';
    if (errNow) t.note(`errorNow=${errNow}`);
  } catch (e) {
    t.note(`waitForFunction timeout: ${String(e.message || e).slice(0, 200)}`);
  }
  t.note(`settled=${settled}`);
  if (settled === 'error') {
    t.assert(false, 'tool error after Audio Waveform click');
    return;
  }
  t.assert(settled === 'output', 'tool produced output after Audio Waveform click (poll for custom 2.30s meta)');

  const outText = await t.outputText().catch(() => '');
  const metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  const pageText = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${outText} ${metaText} ${pageText}`;
  t.note(`outputText=${(outText || '').slice(0, 300)}`);
  t.note(`metaText=${metaText}`);
  t.assert(/Waveform of 2\.30s audio rendered to PNG/i.test(combined), 'meta says "Waveform of 2.30s audio rendered to PNG" (custom duration, not sample 1.20s)');
  t.assert(!/Waveform of 1\.20s/i.test(combined), 'output is not the built-in 1.20s sample result');
  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error after run (err="${errFinal}")`);

  // Preview image should be present in the workbench output
  const imgCount = await t.page.locator('[data-wb-output] img, img').count().catch(() => 0);
  t.note(`img elements on page=${imgCount}`);
  // (preview presence is informational; the downloaded PNG below is the hard semantic check)

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => d.magic === 'png'), `download magic is png: ${saved.map((d) => `${d.name}:${d.magic}:${d.bytes}`).join(',')}`);
  t.assert(saved.some((d) => /voicenote-waveform-waveform\.png$/i.test(d.name)), `download named from custom input *-waveform.png: ${saved.map((d) => d.name).join(',')}`);
  const pngRec = saved.find((d) => /voicenote-waveform-waveform\.png$/i.test(d.name)) || saved[0];
  t.assert(pngRec && pngRec.bytes > 1000, `waveform PNG is substantial (>1KB): ${pngRec ? pngRec.bytes : 'none'}`);

  // Semantic PNG verification: IHDR dimensions must be 1200x240, signature intact,
  // and the image must actually contain blue waveform strokes on the dark background
  // (background #051c2c, stroke #2251ff per the tool renderer) — not a blank image.
  if (pngRec) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'audio-waveform', pngRec.name);
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed ${dlPath}: ${e.message}`); }
    t.assert(!!dlBuf, `download file readable at ${pngRec.name}`);
    if (dlBuf) {
      t.assert(dlBuf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'PNG signature intact');
      const w = dlBuf.readUInt32BE(16);
      const hgt = dlBuf.readUInt32BE(20);
      t.note(`PNG dimensions ${w}x${hgt}`);
      t.assert(w === 1200 && hgt === 240, `PNG dimensions are 1200x240 (got ${w}x${hgt})`);

      const b64 = dlBuf.toString('base64');
      const pix = await t.page.evaluate(async (b64data) => {
        const img = new Image();
        const url = 'data:image/png;base64,' + b64data;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let blueStroke = 0, darkBg = 0, other = 0;
        // sample every 3rd pixel for speed; count stroke-blue (#2251ff-ish: b high, r low)
        for (let i = 0; i < d.length; i += 4 * 3) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (b > 180 && r < 120 && g > 40 && g < 160) blueStroke++;
          else if (r < 20 && g < 50 && b < 70) darkBg++;
          else other++;
        }
        return { blueStroke, darkBg, other, w: c.width, h: c.height };
      }, b64).catch((e) => { t.note(`pixel eval failed: ${e.message}`); return null; });
      t.note(`pixels=${JSON.stringify(pix)}`);
      t.assert(!!pix, 'downloaded PNG decodes in browser canvas');
      if (pix) {
        t.assert(pix.w === 1200 && pix.h === 240, `decoded PNG size 1200x240 (got ${pix.w}x${pix.h})`);
        t.assert(pix.blueStroke > 200, `waveform strokes present (blue-stroke sampled pixels=${pix.blueStroke} > 200)`);
        t.assert(pix.darkBg > 1000, `dark background present (sampled dark pixels=${pix.darkBg} > 1000)`);
      }
    }
  }
}
