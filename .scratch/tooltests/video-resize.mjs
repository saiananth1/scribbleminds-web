import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/video resize/i.test(h), `heading is Video Resize: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/\.webm|\.mp4|video/i.test(accept || ''), `file accept covers video (.mp4/.webm): ${accept}`);

  const widthCount = await t.page.locator('input[name="width"]').count();
  t.note(`input[name=width] count=${widthCount}`);
  t.assert(widthCount > 0, `width input present (count=${widthCount})`);
  if (!widthCount) {
    const inputs = await t.page.evaluate(() => [...document.querySelectorAll('input')].map((el) => `${el.type}:${el.name}:${el.id}`).join(', ')).catch(() => '');
    t.note(`inputs seen: ${inputs}`);
  }

  const hasAction = (await t.page.getByRole('button', { name: /Video Resize/i }).count()) > 0;
  t.assert(hasAction, 'primary Video Resize button present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/width/i.test(body0), 'page labels a width control');
  t.note(`initial page mentions real-time re-record: ${/re-?record|real time/i.test(body0)}`);

  // Generate our OWN realistic video (not Try sample): 480x270, ~2s WebM with distinctive text.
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
        grad.addColorStop(0, '#0f766e'); grad.addColorStop(1, '#2251ff');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 30px sans-serif';
        ctx.fillText('CUSTOM RESIZE CLIP', 36, 90);
        ctx.font = '400 20px monospace';
        ctx.fillText(`resize t=${el.toFixed(1)}s`, 36, 130);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 120, 210, 18, 0, Math.PI * 2); ctx.fill();
        if (el < 2.0) requestAnimationFrame(draw); else rec.stop();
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
  const videoPath = path.join(t.fixtures, 'customer-resize-clip.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  const head = fs.readFileSync(videoPath).subarray(0, 4);
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes} head=${[...head].join(',')}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);
  t.assert(head[0] === 0x1a && head[1] === 0x45, `custom WebM has EBML magic (${[...head].join(',')})`);

  // Semantic probe of SOURCE dimensions in-page (480x270 expected).
  let srcDims = null;
  try {
    srcDims = await t.page.evaluate(async (b64src) => {
      const bin = atob(b64src);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true;
      const loaded = new Promise((resolve, reject) => {
        v.onloadedmetadata = () => resolve(true);
        v.onerror = () => reject(new Error('video load error'));
        setTimeout(() => reject(new Error('metadata timeout')), 8000);
      });
      v.src = url;
      try { await loaded; return { w: v.videoWidth, h: v.videoHeight, d: v.duration }; }
      finally { URL.revokeObjectURL(url); }
    }, b64);
  } catch (e) {
    t.note(`source dims probe failed: ${String(e).slice(0, 200)}`);
  }
  t.note(`source dims: ${JSON.stringify(srcDims)}`);
  if (srcDims) {
    t.assert(srcDims.w === 480 && srcDims.h === 270, `source custom video is 480x270 (got ${srcDims.w}x${srcDims.h})`);
  }

  // Primary customer use case: upload own video, set width to custom 160 (default 1280), click Video Resize.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(600);

  let widthVal = '';
  try {
    await t.fill('width', '160');
    widthVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill width via name failed: ${String(e).slice(0, 200)}`);
  }
  if (widthVal !== '160') {
    try {
      const num = t.page.locator('input[type="number"]').first();
      await num.fill('160');
      widthVal = await num.inputValue().catch(() => '');
      t.note(`fallback number fill widthVal=${widthVal}`);
    } catch (e) {
      t.note(`fallback number fill failed: ${String(e).slice(0, 200)}`);
    }
  }
  t.assert(widthVal === '160', `width field set to custom 160 (got "${widthVal}")`);

  await t.clickButton(/Video Resize/i);

  // Poll until output reflects OUR custom width (160x90 from 480x270), not default/placeholder.
  // Realtime tool replays ~2s clip; allow generous 90s.
  let outText = '';
  let metaText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 180; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    try { metaText = `${metaText || ''} ${(await t.page.evaluate(() => document.querySelector('[data-wb-output-meta]')?.textContent || '').catch(() => ''))}`; } catch {}
    errText = await t.errorText().catch(() => '');
    const combined = `${outText} ${metaText || ''}`;
    if (/Resized to 160\s*[×x]s*90/i.test(combined)) { produced = true; break; }
    if (errText) break;
    if (i % 10 === 9) {
      const body = await t.page.locator('body').innerText().catch(() => '');
      if (/Resized to 160\s*[×x]s*90/i.test(body)) { produced = true; outText = body; break; }
    }
  }
  if (!produced && !errText) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (/Resized to 160/i.test(body)) { produced = true; if (!outText) outText = body; }
    t.note(`body excerpt: ${body.slice(0, 1200).replace(/\s+/g, ' ')}`);
  }
  const fullOut = `${outText} ${metaText || ''}`;
  t.note(`polled produced=${produced} err=${errText} out=${fullOut.slice(0, 500)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced, 'tool produced Resized to 160x90 output for custom video/width');
  t.assert(/Resized to 160\s*[×x]s*90/i.test(fullOut), `output meta says Resized to 160x90: ${fullOut.slice(0, 300)}`);

  const linkInfo = await t.page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a')];
    return anchors.map((a) => ({
      text: (a.textContent || '').trim().slice(0, 120),
      download: a.getAttribute('download') || '',
      hrefPrefix: (a.getAttribute('href') || '').slice(0, 30),
    })).filter((x) => x.download || /download/i.test(x.text) || x.hrefPrefix.startsWith('blob:'));
  }).catch(() => []);
  t.note(`download links: ${JSON.stringify(linkInfo)}`);
  t.assert(linkInfo.length > 0, `download link(s) present (count=${linkInfo.length})`);
  if (linkInfo.length) {
    t.assert(linkInfo.some((x) => /resize/i.test(x.download || x.text)), `download link filename/text contains resize: ${JSON.stringify(linkInfo)}`);
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved[0].bytes > 1000, `download non-empty substantial (bytes=${saved[0].bytes})`);
    t.assert(/resize/i.test(saved[0].name), `download filename contains resize (name=${saved[0].name})`);
    t.assert(/customer-resize-clip/i.test(saved[0].name), `download filename derives from custom upload stem (name=${saved[0].name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-resize', saved[0].name);
    let dlHead = '';
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); dlHead = dlBuf.subarray(0, 12).toString('hex'); } catch (e) { t.note(`read dl failed ${dlPath}: ${e}`); }
    t.note(`download head hex=${dlHead} path=${dlPath}`);
    const isWebm = dlHead.startsWith('1a45dfa3');
    const isMp4 = dlHead.length >= 16 && Buffer.from(dlHead.slice(8, 16), 'hex').toString() === 'ftyp';
    t.assert(isWebm || isMp4, `download magic is webm EBML or mp4 ftyp (head=${dlHead}, harness magic=${saved[0].magic})`);

    // Semantic: probe downloaded clip dimensions in-page; must actually be 160x90.
    if (dlBuf) {
      const dlB64 = dlBuf.toString('base64');
      let dlDims = null;
      try {
        dlDims = await t.page.evaluate(async (b64dl) => {
          const bin = atob(b64dl);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
          const v = document.createElement('video');
          v.preload = 'metadata'; v.muted = true;
          const loaded = new Promise((resolve, reject) => {
            v.onloadedmetadata = () => resolve(true);
            v.onerror = () => reject(new Error('video load error'));
            setTimeout(() => reject(new Error('metadata timeout')), 10000);
          });
          v.src = url;
          try { await loaded; return { w: v.videoWidth, h: v.videoHeight, d: v.duration }; }
          finally { URL.revokeObjectURL(url); }
        }, dlB64);
      } catch (e) {
        t.note(`download dims probe failed: ${String(e).slice(0, 200)}`);
      }
      t.note(`download dims: ${JSON.stringify(dlDims)}`);
      t.assert(!!dlDims, 'downloaded clip metadata probed in-page');
      if (dlDims) {
        t.assert(dlDims.w === 160 && dlDims.h === 90, `downloaded clip is actually 160x90 (got ${dlDims.w}x${dlDims.h})`);
        t.assert(dlDims.d > 0.5, `downloaded clip has positive duration >0.5s (got ${dlDims.d})`);
      }
    }
  }
}
