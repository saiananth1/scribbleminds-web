import fs from 'node:fs';
import path from 'node:path';

// Patch a Chrome MediaRecorder WebM (which omits the EBML Duration element,
// so HTMLVideoElement.duration === Infinity) by inserting a Duration element
// into the Info segment -- like ffmpeg/mkvmerge-muxed files carry.
function patchWebmDuration(buf, ms) {
  const infoIdx = buf.indexOf(Buffer.from([0x15, 0x49, 0xa9, 0x66]));
  if (infoIdx < 0) return null;
  const sizePos = infoIdx + 4;
  if (buf[sizePos] < 0x80) return null; // expect 1-byte vint size
  const sizeVal = buf[sizePos] & 0x7f;
  if (sizeVal > 100) return null;
  const insertPos = sizePos + 1 + sizeVal;
  const dur = Buffer.alloc(11);
  dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88; // Duration, 8-byte float
  dur.writeDoubleBE(ms, 3);
  const out = Buffer.concat([buf.subarray(0, insertPos), dur, buf.subarray(insertPos)]);
  out[sizePos] = 0x80 | (sizeVal + 11);
  return out;
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Video Inspector/i.test(h), `heading is Video Inspector: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);

  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/\.webm/i.test(accept || '') && /\.mp4/i.test(accept || ''), `file accept covers .webm/.mp4: ${accept}`);

  const hasPrimary = (await t.page.getByRole('button', { name: /Video Inspector/i }).count()) > 0;
  t.assert(hasPrimary, 'primary Video Inspector button present');
  const hasSample = (await t.page.getByRole('button', { name: /Try sample/i }).count()) > 0;
  t.assert(hasSample, 'Try sample button present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Video Metadata|Duration.*resolution/i.test(body0), 'page describes duration/resolution metadata');

  async function pollFor(namePart, timeoutMs = 60000) {
    const started = Date.now();
    let outText = '', metaText = '', errText = '';
    while (Date.now() - started < timeoutMs) {
      outText = await t.outputText().catch(() => '');
      metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      errText = await t.errorText().catch(() => '');
      if ((metaText || '').includes(namePart) || (outText || '').includes(namePart)) break;
      if (errText) break;
      await t.page.waitForTimeout(500);
    }
    const body = await t.page.locator('body').innerText().catch(() => '');
    return { outText, metaText, errText, body, combined: `${outText}\n${metaText}\n${body}` };
  }

  // Generate our OWN realistic video (not Try sample): 640x360 (~1.8s WebM),
  // distinct dimensions from the built-in 480x270 sample.
  const W = 640, H = 360;
  let b64 = '';
  try {
    b64 = await t.page.evaluate(async ([W, H]) => {
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
      if (!mime || typeof MediaRecorder === 'undefined') return '';
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1400000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });
      const started = performance.now();
      const draw = () => {
        const el = (performance.now() - started) / 1000;
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, '#0ea5e9'); grad.addColorStop(1, '#6366f1');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 36px sans-serif';
        ctx.fillText('Customer QA Clip 640x360', 36, 110);
        ctx.font = '400 22px monospace';
        ctx.fillText(`t = ${el.toFixed(1)}s`, 36, 160);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(60 + el * 180, 300, 20, 0, Math.PI * 2); ctx.fill();
        if (el < 1.8) requestAnimationFrame(draw); else rec.stop();
      };
      rec.start(100);
      draw();
      await stopped;
      const blob = new Blob(chunks, { type: mime });
      return await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.onerror = () => res('');
        r.readAsDataURL(blob);
      });
    }, [W, H]);
  } catch (e) {
    t.note(`video generation evaluate failed: ${String(e).slice(0, 200)}`);
  }
  if (!b64 || b64.length < 1000) {
    t.blocked(`browser cannot record a WebM custom video (MediaRecorder/canvas capture unavailable, b64 len=${b64 ? b64.length : 0})`);
    return;
  }
  const customName = 'custom-customer-qa-640.webm';
  const videoPath = path.join(t.fixtures, customName);
  const rawBuf = Buffer.from(b64, 'base64');
  fs.writeFileSync(videoPath, rawBuf);
  const videoBytes = rawBuf.length;
  const expectedMB = `${(videoBytes / 1024 / 1024).toFixed(2)} MB`;
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes} expectedFileSize=${expectedMB}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);

  // ---- Phase A: custom MediaRecorder WebM (same encoding as app's own sample) ----
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(600);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(bodyAfterUpload.includes(customName), `page shows uploaded custom filename ${customName}`);

  await t.clickButton(/Video Inspector/i);
  const A = await pollFor(customName, 60000);
  t.note(`A err=${A.errText} meta=${A.metaText}`);
  t.note(`A output: ${(A.outText || '').slice(0, 800).replace(/\s+/g, ' ')}`);
  if (A.errText) { t.assert(false, `tool error (phase A): ${A.errText}`); return; }
  t.assert(A.combined.includes(customName) && /640\s*×\s*360/i.test(A.combined), 'A: output reflects custom 640x360 upload (filename + resolution)');
  t.assert(!/Enter input or click Try sample/i.test(A.outText) || A.combined.includes(customName), 'A: output is not just placeholder');
  t.assert(/Duration/i.test(A.combined) && /\d+\.\d+\s*seconds/i.test(A.combined), `A: Duration row is a finite seconds value (meta="${A.metaText}")`);
  const durA = (A.combined.match(/(\d+\.\d+)\s*seconds/i) || [])[1];
  t.assert(durA && parseFloat(durA) >= 1.0 && parseFloat(durA) <= 3.5, `A: duration ~1.8s finite (parsed=${durA}, meta="${A.metaText}")`);
  t.assert(/Aspect ratio/i.test(A.combined) && /1\.778\s*:?\s*1/.test(A.combined), 'A: aspect ratio 1.778:1 for 640x360');
  t.assert(A.combined.includes(expectedMB), `A: file size row shows ${expectedMB}`);
  t.assert(/video\/webm/i.test(A.combined), 'A: declared type video/webm');
  t.assert(/Estimated bitrate/i.test(A.combined) && /[1-9]\d*\s*kbps/.test(A.combined), `A: estimated bitrate non-zero (output="${(A.outText || '').slice(0, 300)}")`);

  // ---- Phase B: same clip with EBML Duration patched in (ffmpeg-style mux) ----
  // Isolates whether the tool works for properly muxed files.
  const patched = patchWebmDuration(rawBuf, 1800);
  t.assert(!!patched, 'B: EBML Duration patch applied to custom WebM');
  if (patched) {
    const fixedName = 'custom-customer-qa-640-fixed.webm';
    const fixedPath = path.join(t.fixtures, fixedName);
    fs.writeFileSync(fixedPath, patched);
    const fixedMB = `${(patched.length / 1024 / 1024).toFixed(2)} MB`;
    t.note(`B patched bytes=${patched.length} fileSize=${fixedMB}`);
    await t.uploadFirst([fixedPath]);
    await t.page.waitForTimeout(600);
    await t.clickButton(/Video Inspector/i);
    const B = await pollFor(fixedName, 60000);
    t.note(`B err=${B.errText} meta=${B.metaText}`);
    t.note(`B output: ${(B.outText || '').slice(0, 800).replace(/\s+/g, ' ')}`);
    t.assert(!B.errText, `B: no tool error (err="${B.errText}")`);
    t.assert(/640\s*×\s*360/i.test(B.combined), 'B: resolution 640 × 360 for patched-duration file');
    t.assert(/1\.\d+\s*seconds/i.test(B.combined), `B: duration finite ~1.8 seconds for patched file (meta="${B.metaText}")`);
    const durB = (B.combined.match(/(\d+\.\d+)\s*seconds/i) || [])[1];
    t.assert(durB && parseFloat(durB) >= 1.0 && parseFloat(durB) <= 3.5, `B: parsed duration=${durB} within 1.0-3.5s`);
    t.assert(B.combined.includes(fixedMB), `B: file size row shows ${fixedMB}`);
  }

  // ---- Phase C: app's own Try sample (same MediaRecorder encoding) ----
  const clickedSample = await t.clickSample();
  t.note(`C clickSample=${clickedSample}`);
  if (clickedSample) {
    // Sample may auto-run; give it a moment, then click primary if meta not yet sample.
    let C = await pollFor('scribbleminds-sample.webm', 30000);
    if (!C.combined.includes('scribbleminds-sample.webm')) {
      await t.clickButton(/Video Inspector/i).catch(() => {});
      C = await pollFor('scribbleminds-sample.webm', 60000);
    }
    t.note(`C err=${C.errText} meta=${C.metaText}`);
    t.note(`C output: ${(C.outText || '').slice(0, 800).replace(/\s+/g, ' ')}`);
    t.assert(C.combined.includes('scribbleminds-sample.webm'), 'C: Try sample output shows scribbleminds-sample.webm');
    t.assert(/480\s*×\s*270/i.test(C.combined), 'C: sample resolution 480 × 270');
    t.assert(/\d+\.\d+\s*seconds/i.test(C.combined), `C: sample duration finite seconds (meta="${C.metaText}")`);
  }

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads (none expected for inspector): ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
