import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/video to gif/i.test(h), `heading is Video to GIF: "${h}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);

  // Defaults from registry: fps 8, width 420, seconds 6
  for (const [name, exp] of [['fps', '8'], ['width', '420'], ['seconds', '6']]) {
    const loc = t.page.locator(`input[name="${name}"]`).first();
    const cnt = await loc.count();
    t.assert(cnt > 0, `${name} number input present (name=${name}, count=${cnt})`);
    if (cnt) {
      const v = await loc.inputValue().catch(() => '');
      t.note(`${name} initial=${v}`);
      t.assert(v === exp, `${name} defaults to ${exp} (got "${v}")`);
    }
  }
  const btnCount = await t.page.getByRole('button', { name: /Video to GIF/i }).count();
  t.assert(btnCount > 0, `primary "Video to GIF" button present (count=${btnCount})`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/fps|frames per second/i.test(body0), 'fps control label visible');
  t.assert(/width/i.test(body0), 'width label visible');
  t.assert(/seconds|duration/i.test(body0), 'seconds/duration label visible');

  // Generate OWN realistic video (not Try sample): 480x270, ~2.2s WebM
  // with gradient, title text and moving circle, via canvas captureStream.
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
  const videoPath = path.join(t.fixtures, 'custom-video-to-gif.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);

  // Customer primary use case: upload own video, set CUSTOM fps=6 width=240 seconds=2
  // (all different from defaults 8 / 420 / 6), then run.
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(800);
  await t.fill('fps', '6');
  await t.fill('width', '240');
  await t.fill('seconds', '2');
  for (const [name, exp] of [['fps', '6'], ['width', '240'], ['seconds', '2']]) {
    const v = await t.page.locator(`input[name="${name}"]`).first().inputValue().catch(() => '');
    t.assert(v === exp, `${name} set to custom ${exp} (got "${v}")`);
  }

  await t.clickButton(/Video to GIF/i);

  // Poll ourselves: waitSettled() false-positives on placeholder text in [data-wb-output].
  // Real success meta: "Encoded N frame(s) at 6 fps (240×135) as animated GIF."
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
    if (/Encoded\s+\d+\s+frame\(s\)\s+at\s+6\s+fps/i.test(combined)) { produced = true; break; }
    if (errText) break;
  }
  t.note(`polled produced=${produced} err=${errText} out=${outText.slice(0, 400)}`);
  if (errText && !produced) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced, 'tool produced Encoded ... at 6 fps output for custom input');
  t.assert(!errText, `no blocking error (err="${errText}")`);

  const m = combined.match(/Encoded\s+(\d+)\s+frame\(s\)\s+at\s+6\s+fps\s*\(\s*(\d+)\s*[×x]\s*(\d+)\s*\)\s+as animated GIF/i);
  t.assert(!!m, `meta parses "Encoded N frame(s) at 6 fps (240×135) as animated GIF" (match=${m ? m[0] : 'none'})`);
  let metaFrames = 0;
  if (m) {
    metaFrames = parseInt(m[1], 10);
    t.note(`meta frames=${m[1]} dims=${m[2]}x${m[3]}`);
    t.assert(m[2] === '240' && m[3] === '135', `meta dimensions are custom 240×135 (got ${m[2]}×${m[3]})`);
    // 2s * 6fps = 12 frames expected (ceil, capped by duration ~2.2s so min=2)
    t.assert(metaFrames >= 10 && metaFrames <= 14, `meta frame count approx 2s*6fps=12 (got ${metaFrames})`);
  }

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link present and clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty substantial (bytes=${d.bytes})`);
    t.assert(d.magic === 'gif', `download magic is gif (magic=${d.magic}, name=${d.name})`);
    t.assert(/custom-video-to-gif\.gif$/i.test(d.name || ''), `download filename custom-video-to-gif.gif derived from upload stem (name=${d.name})`);

    const dlAbs = path.join(path.dirname(t.fixtures), 'downloads', 'video-to-gif', d.name);
    t.note(`downloadPath=${dlAbs} exists=${fs.existsSync(dlAbs)}`);
    t.assert(fs.existsSync(dlAbs), 'downloaded file readable on disk');
    if (fs.existsSync(dlAbs)) {
      const buf = fs.readFileSync(dlAbs);
      t.assert(buf.subarray(0, 6).toString() === 'GIF89a', `download header GIF89a (got "${buf.subarray(0, 6).toString()}")`);
      const outW = buf.readUInt16LE(6);
      const outH = buf.readUInt16LE(8);
      t.note(`GIF logical screen ${outW}x${outH}, ${buf.length} bytes`);
      t.assert(outW === 240 && outH === 135, `GIF dimensions custom 240x135 (got ${outW}x${outH})`);
      t.assert(buf[buf.length - 1] === 0x3b, 'GIF trailer byte 0x3B present at end');
      // fps 6 => delay round(100/6)=17cs (0x11 0x00); GCE: 21 F9 04 00 11 00 00 00
      let gceCount = 0;
      const needle = Buffer.from([0x21, 0xf9, 0x04, 0x00, 17, 0x00, 0x00, 0x00]);
      let idx = 0;
      while (true) {
        const found = buf.indexOf(needle, idx);
        if (found < 0) break;
        gceCount++;
        idx = found + 1;
      }
      t.note(`GCE delay=17cs count=${gceCount} metaFrames=${metaFrames}`);
      t.assert(gceCount >= 8, `GIF has >=8 frames at custom 17cs (6fps) delay (count=${gceCount})`);
      if (metaFrames) {
        t.assert(gceCount === metaFrames, `GIF frame (GCE) count matches meta (${gceCount} vs ${metaFrames})`);
      }
      t.assert(buf.length > 5000, `GIF is substantial (${buf.length} bytes, >5KB for animated frames)`);
    }
  }
  await t.screenshot().catch(() => {});
}
