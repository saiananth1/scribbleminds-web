import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/video rotate/i.test(h), `heading is Video Rotate: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/\.webm|\.mp4|video/i.test(accept || ''), `file accept covers video (.mp4/.webm): ${accept}`);

  const inputsInfo = await t.page.evaluate(() => [...document.querySelectorAll('input, select')].map((el) => `${el.tagName}:${el.type || ''}:${el.name}:${el.id}:val=${el.value}`).join(' | ')).catch(() => '');
  t.note(`inputs: ${inputsInfo}`);
  const degreesCount = await t.page.locator('[name="degrees"]').count();
  t.assert(degreesCount > 0, `degrees control present by name (count=${degreesCount})`);

  const hasAction = (await t.page.getByRole('button', { name: /Video Rotate/i }).count()) > 0;
  t.assert(hasAction, 'primary Video Rotate button present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/degrees|rotate/i.test(body0), 'page labels degrees/rotate control');
  t.note(`initial page mentions real-time re-record: ${/re-?record|real time/i.test(body0)}`);

  // Generate our OWN realistic video (not Try sample): 480x270, ~1.4s WebM.
  let gen = null;
  try {
    gen = await t.page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 480; canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
      if (!mime || typeof MediaRecorder === 'undefined') return null;
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1200000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((resolve) => {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: mime });
          const reader = new FileReader();
          reader.onload = () => resolve({ b64: String(reader.result).split(',')[1] || '', mime, size: blob.size });
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        };
      });
      const started = performance.now();
      const draw = () => {
        const el = (performance.now() - started) / 1000;
        const grad = ctx.createLinearGradient(0, 0, 480, 270);
        grad.addColorStop(0, '#dc2626'); grad.addColorStop(1, '#2251ff');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 30px sans-serif';
        ctx.fillText('CUSTOM ROTATE CLIP', 36, 90);
        ctx.font = '400 20px monospace';
        ctx.fillText(`rotate270 t=${el.toFixed(1)}s`, 36, 130);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 160, 210, 18, 0, Math.PI * 2); ctx.fill();
        if (el < 1.4) requestAnimationFrame(draw); else rec.stop();
      };
      rec.start(100);
      draw();
      return await stopped;
    });
  } catch (e) {
    t.note(`video generation evaluate failed: ${String(e).slice(0, 200)}`);
  }
  if (!gen || !gen.b64 || gen.b64.length < 1000) {
    t.blocked(`browser cannot record a WebM custom video (MediaRecorder/canvas capture unavailable, gen=${JSON.stringify(gen && { size: gen.size, mime: gen.mime })} )`);
    return;
  }
  const videoPath = path.join(t.fixtures, 'customer-rotate-clip.webm');
  fs.writeFileSync(videoPath, Buffer.from(gen.b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  const head = fs.readFileSync(videoPath).subarray(0, 4);
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes} mime=${gen.mime}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);
  t.assert(head[0] === 0x1a && head[1] === 0x45, `custom WebM has EBML magic (${[...head].join(',')})`);

  // Probe source dims in-page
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
    }, gen.b64);
  } catch (e) {
    t.note(`source dims probe failed: ${String(e).slice(0, 200)}`);
  }
  t.note(`source dims: ${JSON.stringify(srcDims)}`);
  if (srcDims) {
    t.assert(srcDims.w === 480 && srcDims.h === 270, `source custom video is 480x270 landscape (got ${srcDims.w}x${srcDims.h})`);
  }

  // Primary customer use case: upload own video, set degrees to custom 270 (default 90), click Video Rotate.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(700);

  let degreesVal = '';
  try {
    await t.fill('degrees', '270');
    degreesVal = await t.page.locator('[name="degrees"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill degrees via name failed: ${String(e).slice(0, 200)}`);
  }
  if (degreesVal !== '270') {
    try {
      const num = t.page.locator('input[type="number"]').first();
      if (await num.count()) { await num.fill('270'); degreesVal = await num.inputValue().catch(() => ''); }
      t.note(`fallback number fill degreesVal=${degreesVal}`);
    } catch (e) { t.note(`fallback number fill failed: ${String(e).slice(0, 200)}`); }
  }
  if (degreesVal !== '270') {
    try {
      const sel = t.page.locator('select[name="degrees"], select').first();
      if (await sel.count()) { await sel.selectOption('270'); degreesVal = await sel.inputValue().catch(() => ''); }
      t.note(`fallback select degreesVal=${degreesVal}`);
    } catch (e) { t.note(`fallback select failed: ${String(e).slice(0, 200)}`); }
  }
  t.assert(degreesVal === '270', `degrees field set to custom 270 (got "${degreesVal}")`);

  await t.clickButton(/Video Rotate/i);

  // Poll until output reflects OUR 270 rotation (270x480 from 480x270), allow 90s realtime.
  let outText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 180; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    errText = await t.errorText().catch(() => '');
    if (/Rotated\s*270/.test(outText)) { produced = true; break; }
    if (errText && /rotat|video|record|choose/i.test(errText)) break;
    if (i % 10 === 9) {
      const body = await t.page.locator('body').innerText().catch(() => '');
      if (/Rotated\s*270/.test(body)) { produced = true; outText = body; break; }
    }
  }
  if (!produced && !errText) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (/Rotated\s*270/.test(body)) { produced = true; if (!outText || outText.length < body.length) outText = body; }
    t.note(`body excerpt: ${body.slice(0, 1500).replace(/\s+/g, ' ')}`);
  }
  t.note(`polled produced=${produced} err=${errText} out=${(outText || '').slice(0, 500)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced, 'tool produced Rotated 270 output for custom video/degrees');
  t.assert(/Rotated\s*270[°]?\s*\(\s*270\s*[×x]\s*480/i.test(outText || ''), `output meta says Rotated 270 (270x480): ${(outText || '').slice(0, 300)}`);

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
    t.assert(linkInfo.some((x) => /rotated-270/i.test(x.download || x.text)), `download link filename/text contains rotated-270: ${JSON.stringify(linkInfo)}`);
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(900);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved[0].bytes > 1000, `download non-empty substantial (bytes=${saved[0].bytes})`);
    t.assert(/rotated-270/i.test(saved[0].name), `download filename contains rotated-270 (name=${saved[0].name})`);
    t.assert(/customer-rotate-clip/i.test(saved[0].name), `download filename derives from custom upload stem (name=${saved[0].name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-rotate', saved[0].name);
    let dlHead = '';
    let dlBuf = null;
    try { dlBuf = fs.readFileSync(dlPath); dlHead = dlBuf.subarray(0, 12).toString('hex'); } catch (e) { t.note(`read dl failed ${dlPath}: ${e}`); }
    t.note(`download head hex=${dlHead} path=${dlPath}`);
    const isWebm = dlHead.startsWith('1a45dfa3');
    const isMp4 = dlHead.length >= 16 && Buffer.from(dlHead.slice(8, 16), 'hex').toString() === 'ftyp';
    t.assert(isWebm || isMp4, `download magic is webm EBML or mp4 ftyp (head=${dlHead}, harness magic=${saved[0].magic})`);

    // Semantic: downloaded clip must actually be portrait 270x480 (swapped from 480x270).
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
        t.assert(dlDims.w === 270 && dlDims.h === 480, `downloaded clip is actually 270x480 portrait after 270 rotation (got ${dlDims.w}x${dlDims.h})`);
        t.assert(dlDims.d > 0.5, `downloaded clip has positive duration >0.5s (got ${dlDims.d})`);
      }
    }
  }
}
