import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/trim video/i.test(h), `heading is Trim Video: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);

  const hasTrim = (await t.page.getByRole('button', { name: /Trim Video/i }).count()) > 0;
  t.assert(hasTrim, 'Trim Video button present');

  const startCount = await t.page.locator('input[name="start"]').count();
  const endCount = await t.page.locator('input[name="end"]').count();
  t.assert(startCount > 0, `start input present (count=${startCount})`);
  t.assert(endCount > 0, `end input present (count=${endCount})`);
  if (!startCount || !endCount) {
    const inputs = await t.page.evaluate(() => [...document.querySelectorAll('input')].map((el) => `${el.type}:${el.name}:${el.id}`).join(', ')).catch(() => '');
    t.note(`inputs seen: ${inputs}`);
  }

  // Generate our OWN realistic video (not Try sample): 480x270, ~3.5s WebM with distinctive text.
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
        grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 30px sans-serif';
        ctx.fillText('CUSTOM TRIM TEST', 36, 90);
        ctx.font = '400 20px monospace';
        ctx.fillText(`t = ${el.toFixed(1)}s trim-me`, 36, 130);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 110, 210, 18, 0, Math.PI * 2); ctx.fill();
        if (el < 3.5) requestAnimationFrame(draw); else rec.stop();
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
    t.blocked(`browser cannot record a WebM custom video (MediaRecorder/canvas capture unavailable, b64 len=${b64 ? b64.length : 0})`);
    return;
  }
  const videoPath = path.join(t.fixtures, 'custom-trim-source.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  const head = fs.readFileSync(videoPath).subarray(0, 4).toString('hex');
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes} head=${head}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);
  t.assert(head === '1a45dfa3', `custom WebM EBML magic (head=${head})`);

  // Primary customer use case: upload own video, set custom trim 0.5s -> 2.0s, click Trim Video.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(600);
  await t.fill('start', '0.5');
  await t.fill('end', '2');
  const startVal = await t.page.locator('input[name="start"]').first().inputValue().catch(() => '');
  const endVal = await t.page.locator('input[name="end"]').first().inputValue().catch(() => '');
  t.assert(startVal === '0.5', `start field set to custom 0.5 (got "${startVal}")`);
  t.assert(endVal === '2', `end field set to custom 2 (got "${endVal}")`);

  await t.clickButton(/Trim Video/i);

  // Poll ourselves (waitSettled can false-positive on placeholder output). Allow up to ~90s for realtime re-record.
  let outText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 180; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    errText = await t.errorText().catch(() => '');
    if (/Trimmed\s+0\.5s/.test(outText)) { produced = true; break; }
    if (errText) break;
    // body fallback check every ~5 iterations
    if (i % 10 === 9) {
      const body = await t.page.locator('body').innerText().catch(() => '');
      if (/Trimmed\s+0\.5s/.test(body)) { produced = true; outText = body; break; }
    }
  }
  if (!produced && !errText) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    const m = body.match(/Trimmed[^\n]*/i);
    if (m) { outText = m[0]; produced = true; }
    t.note(`body excerpt: ${body.slice(0, 1000)}`);
  }
  t.note(`polled produced=${produced} err=${errText} out=${outText.slice(0, 400)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced || /Trimmed/i.test(outText), `tool produced trimmed output (produced=${produced})`);
  t.assert(/Trimmed\s+0\.5s\s*[-–—]\s*2\.0s/i.test(outText), `output meta says Trimmed 0.5s-2.0s: ${outText.slice(0, 250)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved[0].bytes > 5000, `download non-empty substantial trim (bytes=${saved[0].bytes})`);
    t.assert(/trim/i.test(saved[0].name), `download filename contains trim (name=${saved[0].name})`);
    // Verify WebM/MP4 magic manually from disk (harness magicOf returns 'data' for EBML)
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-trim', saved[0].name);
    let dlHead = '';
    try { dlHead = fs.readFileSync(dlPath).subarray(0, 12).toString('hex'); } catch (e) { t.note(`read dl failed ${dlPath}: ${e}`); }
    t.note(`download head hex=${dlHead} path=${dlPath}`);
    const isWebm = dlHead.startsWith('1a45dfa3');
    const isMp4 = dlHead.length >= 16 && Buffer.from(dlHead.slice(8, 16), 'hex').toString() === 'ftyp';
    t.assert(isWebm || isMp4, `download magic is webm EBML or mp4 ftyp (head=${dlHead}, harness magic=${saved[0].magic})`);
    // Also verify downloadable clip duration in-page if webm: load blob via file? Skip - meta + magic + size sufficient, plus try probing via page video element from downloaded file URL is complex.
  }
}
