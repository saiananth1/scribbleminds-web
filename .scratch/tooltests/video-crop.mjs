import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/video crop/i.test(h), `heading is Video Crop: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  const numCount = await t.page.locator('input[type="number"]').count();
  t.note(`file inputs=${fileCount} number inputs=${numCount}`);
  t.assert(fileCount > 0, 'file upload control present');
  t.assert(numCount > 0, 'numeric inset control present');

  // Generate OWN custom video: 320x240, ~0.9s, distinct text/shape
  const gen = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 240;
    const ctx = canvas.getContext('2d');
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
    if (!mime) throw new Error('no MediaRecorder webm mime supported');
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1200000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve, reject) => {
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const reader = new FileReader();
        reader.onload = () => resolve({ b64: String(reader.result).split(',')[1], mime, size: blob.size });
        reader.onerror = () => reject(new Error('readback failed'));
        reader.readAsDataURL(blob);
      };
    });
    const started = performance.now();
    const draw = () => {
      const el = (performance.now() - started) / 1000;
      const grad = ctx.createLinearGradient(0, 0, 320, 240);
      grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 28px sans-serif';
      ctx.fillText('CropTest25', 24, 60);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(40 + el * 180, 180, 20, 0, Math.PI * 2); ctx.fill();
      if (el < 0.9) requestAnimationFrame(draw); else rec.stop();
    };
    rec.start(100);
    draw();
    return await stopped;
  });
  t.note(`generated custom webm mime=${gen.mime} bytes=${gen.size}`);
  t.assert(gen.size > 1000, `custom generated video non-trivial (${gen.size} bytes)`);

  const customPath = path.join(t.fixtures, 'video-crop-custom.webm');
  fs.writeFileSync(customPath, Buffer.from(gen.b64, 'base64'));

  await t.uploadFirst(customPath);
  await t.page.waitForTimeout(800);

  // Custom parameter: inset 25% (default 10) -> 320x240 => 160x120
  let insetVal = '';
  try {
    await t.fill('inset', '25');
    insetVal = await t.page.locator('input[name="inset"], textarea[name="inset"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill by name failed: ${e.message?.slice(0, 200)}`);
  }
  if (insetVal !== '25') {
    // fallback: first number input
    await t.page.locator('input[type="number"]').first().fill('25');
    insetVal = await t.page.locator('input[type="number"]').first().inputValue().catch(() => '');
  }
  t.note(`inset value now: ${insetVal}`);
  t.assert(insetVal === '25', `inset set to custom 25 (got "${insetVal}")`);

  // Run primary action like a customer
  await t.clickButton(/video crop/i);
  t.note('clicked Video Crop primary button');

  // Poll generously (realtime re-record) until output reflects OUR custom input
  let output = '';
  let lastErr = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const wb = out ? (out.textContent || '') : '';
      // meta may live outside [data-wb-output]; body text is authoritative fallback
      const body = (document.body && document.body.innerText) || '';
      return `${wb}\n${body}`;
    }).catch(() => '');
    lastErr = await t.errorText().catch(() => '');
    if (/160×120/.test(output) && /25%/.test(output)) break;
    if (lastErr && /crop|video|record/i.test(lastErr)) {
      // keep polling a bit in case transient, but break if stable error later
    }
    await t.page.waitForTimeout(1000);
  }
  t.note(`output after poll: ${output.slice(0, 300)}`);
  t.note(`err after poll: ${lastErr.slice(0, 300)}`);
  t.assert(/Center-cropped 25%/.test(output), `output shows Center-cropped 25% from custom input`);
  t.assert(/160×120/.test(output), `output shows expected cropped size 160×120 (320x240 inset 25%)`);
  t.assert(!lastErr, `no tool error displayed (err="${lastErr.slice(0, 120)}")`);

  // Download and verify semantically
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => /cropped/i.test(d.name || '')), `download filename indicates cropped (${saved.map(d=>d.name).join(',')})`);

  const firstReal = saved.find((d) => d.bytes > 0);
  if (firstReal) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-crop', firstReal.name);
    const buf = fs.readFileSync(dlPath);
    const isEbml = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    const hasWebm = buf.subarray(0, 4096).includes(Buffer.from('webm'));
    t.note(`download magic ebml=${isEbml} webmTag=${hasWebm} bytes=${buf.length} name=${firstReal.name}`);
    t.assert(isEbml || hasWebm, 'download is WebM (EBML/webm header)');

    // Load downloaded video in-page and check actual dimensions
    const b64 = buf.toString('base64');
    const dims = await t.page.evaluate(async (b64) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true;
      const loaded = new Promise((res, rej) => {
        v.onloadedmetadata = () => res(true);
        v.onerror = () => rej(new Error('video load error'));
        setTimeout(() => rej(new Error('metadata timeout')), 15000);
      });
      v.src = url;
      try {
        await loaded;
        return { w: v.videoWidth, h: v.videoHeight, dur: v.duration };
      } finally { URL.revokeObjectURL(url); }
    }, b64).catch((e) => ({ error: String(e).slice(0, 200) }));
    t.note(`downloaded video dims: ${JSON.stringify(dims)}`);
    t.assert(dims.w === 160 && dims.h === 120, `downloaded video dimensions are 160x120 (got ${dims.w}x${dims.h})`);
    t.assert(typeof dims.dur === 'number' && dims.dur > 0.2, `downloaded video duration >0.2s (got ${dims.dur})`);
  }
}
