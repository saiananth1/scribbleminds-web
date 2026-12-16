import fs from 'node:fs';
import path from 'node:path';

// PRIMARY custom input: short in-page generated WebM (320x180, ~2.0s) with
// 440Hz audio + distinctive "SpeedQA-Custom" frames, uploaded by us (not
// Try sample alone). Custom factor 2 (default is 1.5), so output meta must
// say "Played at 2x speed" and the re-recorded clip must be ~half the
// input duration. Distinct from placeholder/sample output.

function probeVideo(t, b64) {
  return t.page.evaluate(async (b64) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    const info = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ timeout: true }), 12000);
      video.onloadeddata = async () => {
        clearTimeout(timer);
        let audio = -1, vtracks = -1;
        try {
          const s = video.captureStream ? video.captureStream() : null;
          if (s) { audio = s.getAudioTracks().length; vtracks = s.getVideoTracks().length; }
        } catch (e) {}
        // MediaRecorder WebMs often report duration=Infinity until a seek
        // forces the browser to compute the real length. Seek far past the
        // end and wait for durationchange to settle to a finite value.
        if (!Number.isFinite(video.duration)) {
          await new Promise((res) => {
            const to = setTimeout(res, 3000);
            video.addEventListener('durationchange', () => {
              if (Number.isFinite(video.duration)) { clearTimeout(to); res(); }
            });
            try { video.currentTime = 1e9; } catch (e) { clearTimeout(to); res(); }
          });
        }
        resolve({
          timeout: false,
          duration: Number.isFinite(video.duration) ? video.duration : null,
          width: video.videoWidth,
          height: video.videoHeight, audioTracks: audio, videoTracks: vtracks,
        });
      };
      video.onerror = () => { clearTimeout(timer); resolve({ timeout: false, error: 'video decode error' }); };
      video.src = url;
    });
    URL.revokeObjectURL(url);
    return info;
  }, b64).catch((e) => ({ probeError: String(e).slice(0, 300) }));
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/video speed/i.test(h), `heading is Video Speed (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/speed up or slow down/i.test(body0), 'page describes speeding up / slowing down a video');
  t.assert(/choose.*(video|file)/i.test(body0), 'page shows file chooser label');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/webm/i.test(accept || '') && /mp4/i.test(accept || ''), `file input accepts mp4/webm (accept=${accept})`);

  const inputsDump = await t.page.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')].map((el) => `${el.tagName}:${el.type || ''}:name=${el.name}:id=${el.id}:val=${el.value}`).join(' | ')
  ).catch(() => '');
  t.note(`inputs: ${inputsDump}`);

  const speedBtnCount = await t.page.getByRole('button', { name: /video speed/i }).count();
  t.assert(speedBtnCount > 0, `primary "Video Speed" button present by role (count=${speedBtnCount})`);
  t.note(`Try sample count=${await t.page.getByRole('button', { name: /try sample/i }).count()}`);

  // --- Generate OUR custom video WITH audio, in-page (~2.0s, 320x180) ---
  const gen = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas ctx');
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) || 'video/webm';
    let audioTrack = null, actx = null, osc = null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      actx = new AC();
      await actx.resume().catch(() => {});
      osc = actx.createOscillator(); osc.frequency.value = 440; osc.type = 'sine';
      const gain = actx.createGain(); gain.gain.value = 0.08;
      const dest = actx.createMediaStreamDestination();
      osc.connect(gain); gain.connect(dest);
      osc.start();
      audioTrack = dest.stream.getAudioTracks()[0] || null;
    } catch (e) { audioTrack = null; }
    const vstream = canvas.captureStream(30);
    const combined = new MediaStream([...vstream.getVideoTracks(), ...(audioTrack ? [audioTrack] : [])]);
    const recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 1200000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { recorder.onstop = res; });
    const t0 = performance.now();
    const draw = () => {
      const el = (performance.now() - t0) / 1000;
      const g = ctx.createLinearGradient(0, 0, 320, 180);
      g.addColorStop(0, '#0ea5e9'); g.addColorStop(1, '#7c3aed');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 26px sans-serif';
      ctx.fillText('SpeedQA-Custom 2x', 18, 70);
      ctx.font = '400 18px monospace';
      ctx.fillText(`t=${el.toFixed(1)}s tone440`, 18, 105);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(30 + el * 120, 145, 14, 0, Math.PI * 2); ctx.fill();
      if (el < 2.0) requestAnimationFrame(draw); else recorder.stop();
    };
    recorder.start(200);
    draw();
    await stopped;
    try { osc && osc.stop(); } catch {}
    try { actx && actx.close(); } catch {}
    const blob = new Blob(chunks, { type: mime });
    const b64 = await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => { const s = String(r.result); res(s.slice(s.lastIndexOf(',') + 1)); };
      r.readAsDataURL(blob);
    });
    return { b64, mime, bytes: blob.size, audioTrackPresent: !!audioTrack };
  }).catch((e) => ({ error: String(e).slice(0, 500) }));
  t.note(`gen: bytes=${gen.bytes} mime=${gen.mime} audioTrack=${gen.audioTrackPresent} error=${gen.error || ''}`);
  t.assert(!gen.error, `custom video generation succeeded${gen.error ? ': ' + gen.error : ''}`);
  t.assert(gen.bytes > 3000, `custom generated webm non-trivial size (bytes=${gen.bytes})`);
  if (gen.error || !gen.b64) {
    t.blocked(`browser cannot record a WebM custom video (MediaRecorder/canvas unavailable, error=${gen.error || ''})`);
    return;
  }

  const customName = 'custom-speed-qa.webm';
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, Buffer.from(gen.b64, 'base64'));
  const inBuf = fs.readFileSync(customPath);
  t.note(`wrote custom input ${customPath} (${inBuf.length} bytes)`);
  t.assert(inBuf[0] === 0x1a && inBuf[1] === 0x45 && inBuf[2] === 0xdf && inBuf[3] === 0xa3, 'custom input file starts with WebM EBML magic');
  t.assert(inBuf.length === gen.bytes, `decoded custom file size matches generated blob (${inBuf.length} vs ${gen.bytes})`);

  const inProbe = await probeVideo(t, gen.b64);
  t.note(`input probe: ${JSON.stringify(inProbe)}`);
  t.assert(inProbe.width === 320 && inProbe.height === 180, `input probe is 320x180 custom clip (got ${inProbe.width}x${inProbe.height})`);
  t.assert(Number.isFinite(inProbe.duration) && inProbe.duration > 1.2 && inProbe.duration < 5, `input duration ~2.0s (got ${inProbe.duration})`);

  const snap = async () => t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    const inp = document.querySelector('input[type="file"]');
    const links = [...document.querySelectorAll('a')].filter((a) => /download/i.test(a.textContent || '')).map((a) => (a.textContent || '').trim());
    return {
      output: out ? (out.textContent || '').trim() : '',
      meta: meta ? (meta.textContent || '').trim() : '',
      fileName: inp && inp.files && inp.files[0] ? inp.files[0].name : '',
      links,
    };
  }).catch(() => ({ output: '', meta: '', fileName: '', links: [] }));

  // --- Upload OUR custom file and set CUSTOM factor 2 (default 1.5) ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(600);
  const chosen = await snap();
  t.note(`after upload fileName=${chosen.fileName}`);
  t.assert(chosen.fileName === customName, `uploaded ${customName} recognised in file input (got: ${chosen.fileName})`);

  // Set factor robustly: named field first (harness helper), fallback to first number input.
  let factorSet = false;
  try {
    await t.fill('factor', '2');
    factorSet = true;
  } catch (e) {
    t.note(`fill('factor') failed (${String(e).slice(0, 200)}), falling back to number input`);
  }
  if (!factorSet) {
    await t.page.locator('input[type="number"]').first().fill('2');
  }
  await t.page.waitForTimeout(300);
  const factorVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="factor"]') || document.querySelector('input[type="number"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`factor field value after set: "${factorVal}"`);
  t.assert(factorVal === '2', `factor field set to custom 2 (got "${factorVal}")`);
  // A default-1.5 run would say 1.5x — our 2x assertion below cannot pass on placeholder/sample defaults.

  // --- Run the way a customer would ---
  await t.clickButton(/video speed/i);

  // Poll generously (realtime re-record). Require real speed meta, not placeholder.
  let s = { output: '', meta: '', links: [] };
  let done = false;
  for (let i = 0; i < 180; i++) {
    s = await snap();
    const hay = `${s.meta}\n${s.output}`;
    if (i % 6 === 0) t.note(`poll${i} meta="${s.meta.slice(0, 160)}" links=${JSON.stringify(s.links)}`);
    if (/played at 2(\.0)?\s*[×x]/i.test(hay) && s.links.length) { done = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`poll error: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final snap meta="${s.meta}" output="${s.output.slice(0, 600)}" links=${JSON.stringify(s.links)}`);
  const errF = await t.errorText().catch(() => '');
  t.assert(!errF, `no tool error after speed run${errF ? ': ' + errF : ''}`);
  t.assert(done, 'output meta shows "Played at 2x speed" with a download link');
  t.assert(/played at 2(\.0)?\s*[×x]\s*speed/i.test(`${s.meta}\n${s.output}`), 'semantic meta: Played at 2x speed (custom factor, not default 1.5)');
  t.assert(!/enter input or click try sample/i.test(s.output), 'output is not placeholder text');

  // --- Download and verify ---
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'Download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `at least one download captured (got ${saved.length})`);
  const dl = saved.find((d) => d.bytes > 0) || saved[0];
  t.assert(dl && dl.bytes > 3000, `download non-empty >3KB (got ${dl ? dl.bytes : 'none'})`);
  t.assert(dl && /speed/i.test(dl.name), `download filename indicates speed (got: ${dl && dl.name})`);
  t.assert(dl && /\.webm($|\?)/i.test(dl.name), `download is .webm (got: ${dl && dl.name})`);

  if (dl && dl.bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-speed', dl.name);
    const buf = fs.readFileSync(dlPath);
    const ebml = buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    t.note(`download magic=${dl.magic} first4=${[...buf.subarray(0, 4)].map((b) => b.toString(16)).join(' ')} ebml=${ebml}`);
    t.assert(ebml, 'download has WebM EBML magic (1a45dfa3)');

    const outProbe = await probeVideo(t, buf.toString('base64'));
    t.note(`output probe: ${JSON.stringify(outProbe)}`);
    t.assert(outProbe.width === 320 && outProbe.height === 180, `output retains custom 320x180 video (got ${outProbe.width}x${outProbe.height})`);
    t.assert(Number.isFinite(outProbe.duration) && outProbe.duration > 0.3 && outProbe.duration < 6, `output duration plausible (got ${outProbe.duration})`);
    // Semantic speed check: 2x playback re-record must be materially shorter than the ~2s input.
    if (Number.isFinite(inProbe.duration) && Number.isFinite(outProbe.duration)) {
      t.assert(outProbe.duration < inProbe.duration * 0.8,
        `output shorter than input at 2x (in=${inProbe.duration?.toFixed(2)}s out=${outProbe.duration.toFixed(2)}s, ratio=${(outProbe.duration / inProbe.duration).toFixed(2)})`);
      t.assert(outProbe.duration > inProbe.duration * 0.25,
        `output not truncated to near-zero (ratio=${(outProbe.duration / inProbe.duration).toFixed(2)})`);
    }
    t.assert(outProbe.videoTracks >= 1, `output probe has video track (got ${outProbe.videoTracks})`);
  }
  await t.screenshot().catch(() => {});
}
