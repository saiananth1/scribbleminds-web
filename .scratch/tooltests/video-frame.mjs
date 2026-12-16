import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/video frame/i.test(h), `heading is Video Frame Screenshot: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);

  const hasCapture = (await t.page.getByRole('button', { name: /Capture Frame/i }).count()) > 0;
  t.assert(hasCapture, 'Capture Frame button present');

  const timeCount = await t.page.locator('input[name="time"]').count();
  t.assert(timeCount > 0, `timestamp (time) input present (count=${timeCount})`);

  // Generate our OWN realistic video (not Try sample): 480x270, ~2.2s WebM
  // with a gradient, title text and a moving circle, via canvas captureStream.
  let b64 = '';
  try {
    b64 = await t.page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 480; canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
      if (!mime || typeof MediaRecorder === 'undefined') return '';
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1200000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });
      const started = performance.now();
      const draw = () => {
        const el = (performance.now() - started) / 1000;
        const grad = ctx.createLinearGradient(0, 0, 480, 270);
        grad.addColorStop(0, '#2251ff'); grad.addColorStop(1, '#00a9f4');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 30px sans-serif';
        ctx.fillText('Customer QA Video', 36, 90);
        ctx.font = '400 20px monospace';
        ctx.fillText(`t = ${el.toFixed(1)}s`, 36, 130);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 120, 210, 18, 0, Math.PI * 2); ctx.fill();
        if (el < 2.2) requestAnimationFrame(draw); else rec.stop();
      };
      rec.start(100);
      draw();
      await stopped;
      const blob = new Blob(chunks, { type: mime });
      return await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.readAsDataURL(blob);
      });
    });
  } catch (e) {
    t.note(`video generation evaluate failed: ${String(e).slice(0, 200)}`);
  }
  if (!b64 || b64.length < 1000) {
    t.blocked(`browser cannot record a WebM sample video (MediaRecorder/canvas capture unavailable, b64 len=${b64 ? b64.length : 0})`);
    return;
  }
  const videoPath = path.join(t.fixtures, 'custom-customer-qa.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);

  // Customer primary use case: upload own video, seek to custom timestamp 0.8s, capture.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(600);
  await t.fill('time', '0.8');
  const timeVal = await t.page.locator('input[name="time"]').first().inputValue().catch(() => '');
  t.assert(timeVal === '0.8', `timestamp field set to custom 0.8 (got "${timeVal}")`);

  await t.clickButton(/Capture Frame/i);
  // NOTE: harness waitSettled() returns instantly on the placeholder text inside
  // [data-wb-output] ("Enter input or click Try sample..."), so poll ourselves
  // for the real Captured meta / error / download link.
  let outText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    errText = await t.errorText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (/Captured \d+.*frame at/i.test(outText) || /Captured \d+.*frame at/i.test(body)) { produced = true; break; }
    if (errText) break;
    if (t.downloads.length) { produced = true; break; }
  }
  // Some workbenches render meta outside [data-wb-output]; fall back to body text.
  if (!/Captured/i.test(outText)) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    const m = body.match(/Captured[^\n]*/i);
    if (m) outText = m[0];
    t.note(`body excerpt around Captured search: ${body.slice(0, 800)}`);
  }
  t.note(`polled produced=${produced} err=${errText} out=${outText.slice(0, 300)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced || /Captured/i.test(outText), `tool produced captured-frame output (produced=${produced})`);
  t.note(`output text: ${outText.slice(0, 300)}`);
  t.assert(/Captured 480\s*×\s*270 frame at 0\.80s/i.test(outText), `output meta says Captured 480 × 270 frame at 0.80s: ${outText.slice(0, 200)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved[0].bytes > 1000, `download non-empty (bytes=${saved[0].bytes})`);
    t.assert(saved[0].magic === 'png', `download magic is png (magic=${saved[0].magic}, name=${saved[0].name})`);
    t.assert(/frame-0\.80s\.png/i.test(saved[0].name), `download filename frame-0.80s.png (name=${saved[0].name})`);
  }
}
