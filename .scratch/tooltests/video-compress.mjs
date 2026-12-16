import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/video compress/i.test(h), `heading is Video Compress: "${h}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);

  // Registry defaults: width 854, quality medium
  const widthLoc = t.page.locator('input[name="width"]').first();
  const widthCnt = await widthLoc.count();
  t.assert(widthCnt > 0, `width input present (count=${widthCnt})`);
  if (widthCnt) {
    const v = await widthLoc.inputValue().catch(() => '');
    t.note(`width initial=${v}`);
    t.assert(v === '854', `width defaults to 854 (got "${v}")`);
  }
  const qualityLoc = t.page.locator('select[name="quality"]').first();
  const qualityCnt = await qualityLoc.count();
  t.assert(qualityCnt > 0, `quality select present (count=${qualityCnt})`);
  if (qualityCnt) {
    const v = await qualityLoc.inputValue().catch(() => '');
    t.note(`quality initial=${v}`);
    t.assert(v === 'medium', `quality defaults to medium (got "${v}")`);
    const opts = await qualityLoc.evaluate((el) => [...el.options].map((o) => o.value).join(',')).catch(() => '');
    t.note(`quality options: ${opts}`);
    t.assert(/low/.test(opts) && /medium/.test(opts) && /high/.test(opts), `quality options low/medium/high (${opts})`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Video Compress/i }).count();
  t.assert(btnCount > 0, `primary "Video Compress" button present (count=${btnCount})`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/width/i.test(body0), 'width label visible');
  t.assert(/quality/i.test(body0), 'quality label visible');

  // Generate OWN realistic high-bitrate video (not Try sample):
  // 640x360, ~3s WebM, noisy moving pattern so low-bitrate 320px output should be smaller.
  let b64 = '';
  try {
    b64 = await t.page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
      if (!mime || typeof MediaRecorder === 'undefined') return '';
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5000000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });
      let seed = 12345;
      const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const started = performance.now();
      const draw = () => {
        const el = (performance.now() - started) / 1000;
        const grad = ctx.createLinearGradient(0, 0, 640, 360);
        grad.addColorStop(0, '#2251ff'); grad.addColorStop(1, '#00a9f4');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 640, 360);
        // Incompressible-ish moving noise blocks (fresh positions each frame)
        for (let i = 0; i < 90; i++) {
          const r = Math.floor(rand() * 255), g = Math.floor(rand() * 255), b = Math.floor(rand() * 255);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(Math.floor(rand() * 620), Math.floor(rand() * 340), 8 + Math.floor(rand() * 22), 6 + Math.floor(rand() * 16));
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 34px sans-serif';
        ctx.fillText('CUSTOM COMPRESS TEST', 36, 80);
        ctx.font = '400 22px monospace';
        ctx.fillText(`t = ${el.toFixed(1)}s compress-me`, 36, 120);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 160, 300, 20, 0, Math.PI * 2); ctx.fill();
        if (el < 3) requestAnimationFrame(draw); else rec.stop();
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
  const videoPath = path.join(t.fixtures, 'custom-video-compress-source.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  const head = fs.readFileSync(videoPath).subarray(0, 4).toString('hex');
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes} head=${head}`);
  t.assert(videoBytes > 20000, `custom generated WebM non-trivial (bytes=${videoBytes})`);
  t.assert(head === '1a45dfa3', `custom WebM EBML magic (head=${head})`);

  // Primary customer use case: upload own video, set CUSTOM width=320 quality=low
  // (defaults are 854/medium), then click Video Compress.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(800);
  await t.fill('width', '320');
  await t.fill('quality', 'low');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const qVal = await t.page.locator('select[name="quality"]').first().inputValue().catch(() => '');
  t.assert(wVal === '320', `width set to custom 320 (got "${wVal}")`);
  t.assert(qVal === 'low', `quality set to custom low (got "${qVal}")`);

  await t.clickButton(/Video Compress/i);

  // Poll ourselves: waitSettled() can false-positive on placeholder output.
  // Real success meta: "Compressed (low, ~0.6 Mbps) at 320×180 (re-recorded in real time)."
  let outText = '';
  let errText = '';
  let combined = '';
  let produced = false;
  for (let i = 0; i < 180; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    errText = await t.errorText().catch(() => '');
    combined = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return ((out ? out.textContent || '' : '') + '\n' + (document.body.innerText || ''));
    }).catch(() => '');
    if (/Compressed\s*\(low/i.test(combined)) { produced = true; break; }
    if (errText) break;
  }
  t.note(`polled produced=${produced} err=${errText} out=${outText.slice(0, 400)}`);
  if (errText && !produced) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    t.note(`body excerpt: ${body.slice(0, 1200)}`);
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced, 'tool produced Compressed (low...) output for custom input');
  t.assert(!errText, `no blocking error (err="${errText}")`);

  const m = combined.match(/Compressed\s*\((\w+),\s*~([\d.]+)\s*Mbps\)\s*at\s*(\d+)\s*[×x]\s*(\d+)/i);
  t.assert(!!m, `meta parses Compressed (low, ~0.6 Mbps) at WxH (match=${m ? m[0] : 'none'})`);
  if (m) {
    t.note(`meta quality=${m[1]} mbps=${m[2]} dims=${m[3]}x${m[4]}`);
    t.assert(m[1] === 'low', `meta quality is custom low (got ${m[1]})`);
    t.assert(parseFloat(m[2]) > 0.4 && parseFloat(m[2]) < 0.9, `meta bitrate ~0.6 Mbps for low (got ${m[2]})`);
    t.assert(m[3] === '320' && m[4] === '180', `meta dimensions are custom 320x180 (got ${m[3]}x${m[4]})`);
  }

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link present and clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)} inputBytes=${videoBytes}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 5000, `download non-empty substantial (bytes=${d.bytes})`);
    t.assert(/compress/i.test(d.name), `download filename contains compress (name=${d.name})`);
    t.assert(d.bytes < videoBytes, `compressed download smaller than custom input (${d.bytes} < ${videoBytes})`);

    const dlAbs = path.join(path.dirname(t.fixtures), 'downloads', 'video-compress', d.name);
    t.note(`downloadPath=${dlAbs} exists=${fs.existsSync(dlAbs)}`);
    t.assert(fs.existsSync(dlAbs), 'downloaded file readable on disk');
    if (fs.existsSync(dlAbs)) {
      const buf = fs.readFileSync(dlAbs);
      const dlHead = buf.subarray(0, 12).toString('hex');
      const isWebm = dlHead.startsWith('1a45dfa3');
      const isMp4 = dlHead.length >= 16 && Buffer.from(dlHead.slice(8, 16), 'hex').toString() === 'ftyp';
      t.note(`download head hex=${dlHead} harnessMagic=${d.magic}`);
      t.assert(isWebm || isMp4, `download magic is webm EBML or mp4 ftyp (head=${dlHead})`);

      // Semantic probe: decode downloaded file in-page and check real dimensions/duration.
      const dlB64 = buf.toString('base64');
      const probe = await t.page.evaluate(async (b64s) => {
        const bin = atob(b64s);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const v = document.createElement('video');
        v.preload = 'metadata'; v.muted = true;
        const loaded = new Promise((resolve) => { v.onloadedmetadata = () => resolve(true); v.onerror = () => resolve(false); });
        v.src = url;
        const ok = await Promise.race([loaded, new Promise((r) => setTimeout(() => r(false), 8000))]);
        // MediaRecorder WebMs often report Infinity duration until seeking past end.
        if (ok && !isFinite(v.duration)) {
          await new Promise((resolve) => {
            const to = setTimeout(() => resolve(), 5000);
            v.addEventListener('durationchange', () => { if (isFinite(v.duration)) { clearTimeout(to); resolve(); } });
            try { v.currentTime = 1e7; } catch { clearTimeout(to); resolve(); }
          });
        }
        const res = { ok, w: v.videoWidth || 0, h: v.videoHeight || 0, dur: isFinite(v.duration) ? v.duration : -1 };
        URL.revokeObjectURL(url);
        return res;
      }, dlB64).catch((e) => ({ ok: false, w: 0, h: 0, dur: 0, err: String(e).slice(0, 200) }));
      t.note(`decoded probe: ${JSON.stringify(probe)}`);
      t.assert(probe.ok === true, `downloaded video decodes in browser (probe=${JSON.stringify(probe)})`);
      t.assert(probe.w === 320 && probe.h === 180, `decoded dimensions are custom 320x180 (got ${probe.w}x${probe.h})`);
      t.assert(probe.dur > 1.5 && probe.dur < 6, `decoded duration approx 3s input (got ${probe.dur})`);
    }
  }
  await t.screenshot().catch(() => {});
}
