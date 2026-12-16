import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/video thumbnails/i.test(heading), `heading is Video Thumbnails (got: ${heading})`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount >= 1, `video file input present (count=${fileInputCount})`);

  const countInput = t.page.locator('input[name="count"]').first();
  t.assert((await countInput.count()) >= 1, 'count number field present');

  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(sampleCount >= 1, 'Try sample button present');

  const primaryCount = await t.page.getByRole('button', { name: /video thumbnails/i }).count();
  t.assert(primaryCount >= 1, `primary Video Thumbnails action button present (count=${primaryCount})`);

  // --- Generate OUR OWN short custom video in-page (distinct from site sample) ---
  // 320x180, purple->orange gradient, "QA CUSTOM CLIP" text, ~2s.
  // Prefer MP4: MediaRecorder WebM has no duration header (duration=Infinity in
  // Chromium, which breaks seeking); MP4 from this browser has finite duration,
  // like a real customer clip. Probe each candidate's duration before accepting.
  let gen;
  try {
    gen = await t.page.evaluate(async () => {
      const recordOne = (mime) => new Promise((resolve, reject) => {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 180;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('no 2d context')); return; }
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1200000 });
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onerror = (e) => reject(new Error('MediaRecorder error for ' + mime + ': ' + String((e && e.error) || e)));
        rec.onstop = async () => {
          try {
            const blob = new Blob(chunks, { type: mime });
            // Probe duration like a consumer would (loadedmetadata).
            const url = URL.createObjectURL(blob);
            const v = document.createElement('video');
            v.muted = true; v.playsInline = true;
            const info = await new Promise((res) => {
              let done = false;
              v.onloadedmetadata = () => { if (!done) { done = true; res({ duration: v.duration, width: v.videoWidth, height: v.videoHeight }); } };
              v.onerror = () => { if (!done) { done = true; res({ duration: NaN, width: 0, height: 0 }); } };
              setTimeout(() => { if (!done) { done = true; res({ duration: v.duration, width: v.videoWidth, height: v.videoHeight }); } }, 5000);
              v.src = url;
            });
            URL.revokeObjectURL(url);
            const buf = new Uint8Array(await blob.arrayBuffer());
            let bin = '';
            const CH = 0x8000;
            for (let i = 0; i < buf.length; i += CH) {
              bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
            }
            resolve({ b64: btoa(bin), size: blob.size, mime, duration: info.duration, width: info.width, height: info.height });
          } catch (err) { reject(err); }
        };
        const started = performance.now();
        const draw = () => {
          const sec = (performance.now() - started) / 1000;
          const grad = ctx.createLinearGradient(0, 0, 320, 180);
          grad.addColorStop(0, '#7c3aed');
          grad.addColorStop(1, '#f97316');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 320, 180);
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 28px sans-serif';
          ctx.fillText('QA CUSTOM CLIP', 16, 64);
          ctx.font = '400 18px monospace';
          ctx.fillText('thumb test ' + sec.toFixed(1) + 's', 16, 96);
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(30 + sec * 100, 140, 16, 0, Math.PI * 2);
          ctx.fill();
          if (sec < 2.0) requestAnimationFrame(draw);
          else rec.stop();
        };
        rec.start(100);
        draw();
      });
      if (typeof MediaRecorder === 'undefined') throw new Error('MediaRecorder unavailable');
      const candidates = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
        .filter((c) => MediaRecorder.isTypeSupported(c));
      const attempts = [];
      for (const mime of candidates) {
        try {
          const g = await recordOne(mime);
          attempts.push({ mime, size: g.size, duration: String(g.duration) });
          if (Number.isFinite(g.duration) && g.duration > 0.5 && g.width === 320 && g.height === 180) {
            return { ...g, attempts };
          }
        } catch (e) {
          attempts.push({ mime, error: String(e).slice(0, 160) });
        }
      }
      throw new Error('no candidate with finite duration; attempts=' + JSON.stringify(attempts));
    });
  } catch (e) {
    t.blocked(`could not generate a finite-duration custom video in-page (codec/MediaRecorder unavailable): ${String(e).slice(0, 300)}`);
    return;
  }

  t.note(`generated custom video: size=${gen.size} mime=${gen.mime} duration=${gen.duration} attempts=${JSON.stringify(gen.attempts)}`);
  t.assert(gen.size > 2000, `custom generated video non-trivial size (got ${gen.size})`);
  t.assert(Number.isFinite(gen.duration) && gen.duration > 0.5, `custom video has finite duration (got ${gen.duration})`);

  const ext = /mp4/i.test(gen.mime) ? 'mp4' : 'webm';
  const customPath = path.join(process.cwd(), '.scratch', 'fixtures', `qa-custom-clip.${ext}`);
  t.note(`custom video path: ${customPath}`);
  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  fs.writeFileSync(customPath, Buffer.from(gen.b64, 'base64'));
  const onDisk = fs.statSync(customPath).size;
  t.assert(onDisk > 2000, `custom video written to disk for upload (${onDisk} bytes)`);

  // --- Upload custom file + set a non-default count (4, default is 3) ---
  await t.uploadFirst([customPath]);
  await t.fill('count', '4');

  const countVal = await countInput.inputValue().catch(() => '');
  t.assert(countVal === '4', `count field set to custom value 4 (got "${countVal}")`);

  // File label should reflect our file (poll briefly)
  let label = '';
  for (let i = 0; i < 20; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label]');
      return el ? (el.textContent || '').trim() : document.body.innerText.slice(0, 500);
    }).catch(() => '');
    if (/qa-custom-clip\.(mp4|webm)/.test(label)) break;
    await t.page.waitForTimeout(250);
  }
  t.note(`file label: ${label}`);
  t.assert(/qa-custom-clip\.(mp4|webm)/.test(label), `uploaded custom file shown in file label (got: ${label})`);

  // --- Run the tool the way a customer would ---
  await t.clickButton(/video thumbnails/i);
  t.note('clicked primary Video Thumbnails button');

  // Poll until output reflects OUR custom input (4 thumbs), not placeholder/default.
  let state = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    state = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]')?.textContent?.trim() || '';
      const errEl = document.querySelector('[data-wb-error]');
      const err = errEl ? (errEl.textContent || '').trim() : '';
      const links = [...document.querySelectorAll('a[download]')].map((a) => a.getAttribute('download') || (a.textContent || '').trim());
      const imgs = [...document.querySelectorAll('[data-wb-output] img')].map((i) => i.alt || '');
      const status = document.querySelector('[data-wb-status]')?.textContent?.trim() || '';
      return { meta, err, links, imgs, status };
    }).catch(() => null);
    if (!state) break;
    if (state.meta.includes('Extracted 4 thumbnail')) break;
    if (state.err) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`poll state: ${JSON.stringify(state)}`);

  t.assert(!!state, 'page state readable after run');
  if (!state) return;
  t.assert(!state.err, `no tool error (got: ${state.err || 'none'})`);
  t.assert(/Extracted 4 thumbnail\(s\)/.test(state.meta), `meta says Extracted 4 thumbnail(s) for custom count=4 (got: ${state.meta})`);
  t.assert(/across \d+\.\d\ds/.test(state.meta), `meta includes duration across which thumbs were taken (got: ${state.meta})`);
  t.assert(state.links.length === 4, `exactly 4 download links produced (got ${state.links.length}: ${state.links.join(', ')})`);
  t.assert(
    state.links.every((n) => /^qa-custom-clip-thumb-[1-4]\.png$/.test(n)),
    `download filenames are qa-custom-clip-thumb-1..4.png (got: ${state.links.join(', ')})`
  );
  t.assert(state.imgs.length === 4, `4 thumbnail preview images shown (got ${state.imgs.length}: ${state.imgs.join(', ')})`);

  if (state.err || !/Extracted 4/.test(state.meta)) {
    // Still try settled for diagnostics, but assertions above already fail appropriately.
    const settled = await t.waitSettled(5000).catch(() => null);
    t.note(`waitSettled fallback: ${JSON.stringify(settled)}`);
    return;
  }

  // --- Download each thumbnail and verify PNG magic + dimensions ---
  for (let i = 1; i <= 4; i++) {
    const clicked = await t.clickDownloadLink(new RegExp(`qa-custom-clip-thumb-${i}\\.png`));
    t.note(`clickDownloadLink thumb-${i}: ${clicked}`);
    await t.page.waitForTimeout(700);
  }

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length === 4, `captured 4 downloads via clickDownloadLink (got ${saved.length})`);
  t.assert(
    saved.every((d) => d.bytes > 100 && d.magic === 'png'),
    `all downloads non-empty PNGs (got: ${saved.map((d) => `${d.name}:${d.bytes}:${d.magic}`).join(', ')})`
  );
  t.assert(
    saved.every((d) => /^qa-custom-clip-thumb-[1-4]\.png$/.test(d.name)),
    `saved filenames match custom stem thumb pattern (got: ${saved.map((d) => d.name).join(', ')})`
  );

  // Semantic dimension check: our clip is 320x180, tool renders canvases at video size.
  let dimsOk = false;
  let dimDetail = 'no file checked';
  try {
    const first = saved.find((d) => /thumb-1\.png$/.test(d.name)) || saved[0];
    if (first) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'video-thumbnails', first.name);
      const buf = fs.readFileSync(p);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      dimDetail = `${first.name} IHDR ${w}x${h}, bytes=${buf.length}`;
      dimsOk = w === 320 && h === 180;
    }
  } catch (e) {
    dimDetail = `error reading downloaded PNG: ${String(e).slice(0, 200)}`;
  }
  t.note(`dimension check: ${dimDetail}`);
  t.assert(dimsOk, `thumbnail PNG dimensions match custom 320x180 clip (${dimDetail})`);
}
