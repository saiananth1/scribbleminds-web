import fs from 'node:fs';
import path from 'node:path';

// PRIMARY custom input: a short in-page generated WebM (320x180, ~1.8s)
// with a 440Hz audio track and distinctive "MuteQA-Custom 7741" frames.
// Distinct from Try sample (480x270, silent, 1.2s, scribbleminds-sample.webm),
// so placeholder/sample output cannot pass. We generate with canvas
// captureStream + MediaRecorder + WebAudio oscillator, write it to disk,
// upload THAT file, run Mute Video, then probe the downloaded file in-page:
// it must be a playable WebM with width 320 and ZERO audio tracks.

function probeVideo(t, b64, label) {
  return t.page.evaluate(async (b64) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    const info = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ timeout: true }), 8000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        let audio = -1, vtracks = -1, err = '';
        try {
          const s = video.captureStream ? video.captureStream() : null;
          if (s) { audio = s.getAudioTracks().length; vtracks = s.getVideoTracks().length; }
        } catch (e) { err = String(e); }
        resolve({
          timeout: false, duration: video.duration, width: video.videoWidth,
          height: video.videoHeight, audioTracks: audio, videoTracks: vtracks, err,
          audioTracksProp: (video.audioTracks ? video.audioTracks.length : -1),
        });
      };
      video.onerror = () => { clearTimeout(timer); resolve({ timeout: false, error: 'video decode error' }); };
      video.src = url;
    });
    URL.revokeObjectURL(url);
    return info;
  }, b64).catch((e) => ({ probeError: String(e).slice(0, 300), label }));
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/mute video/i.test(h), `heading is Mute Video (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/remove.*audio|silent/i.test(body0), 'page describes removing audio / silent copy');
  t.assert(/choose.*(video|file)/i.test(body0), 'page shows file chooser label');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/webm/i.test(accept || '') && /mp4/i.test(accept || ''), `file input accepts mp4/webm (accept=${accept})`);
  const muteBtnCount = await t.page.getByRole('button', { name: /mute video/i }).count();
  t.assert(muteBtnCount > 0, `primary "Mute Video" button present by role (count=${muteBtnCount})`);
  t.note(`Try sample count=${await t.page.getByRole('button', { name: /try sample/i }).count()}`);

  // --- Generate OUR custom video WITH audio, in-page ---
  const gen = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas ctx');
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) || 'video/webm';
    // Audio: 440Hz oscillator -> MediaStreamDestination (gives a real audio track)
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
      g.addColorStop(0, '#7c3aed'); g.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 26px sans-serif';
      ctx.fillText('MuteQA-Custom 7741', 18, 70);
      ctx.font = '400 18px monospace';
      ctx.fillText(`t=${el.toFixed(1)}s tone440`, 18, 105);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(30 + el * 120, 145, 14, 0, Math.PI * 2); ctx.fill();
      if (el < 1.8) requestAnimationFrame(draw); else recorder.stop();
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
    return { b64, mime, bytes: blob.size, audioTrackPresent: !!audioTrack, tracks: combined.getTracks().map((tr) => tr.kind) };
  }).catch((e) => ({ error: String(e).slice(0, 500) }));
  t.note(`gen: bytes=${gen.bytes} mime=${gen.mime} audioTrack=${gen.audioTrackPresent} tracks=${JSON.stringify(gen.tracks)} error=${gen.error || ''}`);
  t.assert(!gen.error, `custom video generation succeeded${gen.error ? ': ' + gen.error : ''}`);
  t.assert(gen.bytes > 3000, `custom generated webm non-trivial size (bytes=${gen.bytes})`);
  t.assert(gen.audioTrackPresent, 'custom generated input HAS an audio track (tone)');
  if (gen.error || !gen.b64) { t.assert(false, 'cannot proceed without generated custom file'); return; }

  const customName = 'customer-mute-qa-7741.webm';
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, Buffer.from(gen.b64, 'base64'));
  const inBuf = fs.readFileSync(customPath);
  t.note(`wrote custom input ${customPath} (${inBuf.length} bytes) ebml=${inBuf[0] === 0x1a && inBuf[1] === 0x45}`);
  t.assert(inBuf[0] === 0x1a && inBuf[1] === 0x45 && inBuf[2] === 0xdf && inBuf[3] === 0xa3, 'custom input file starts with WebM EBML magic');
  t.assert(inBuf.length === gen.bytes, `decoded custom file size matches generated blob (${inBuf.length} vs ${gen.bytes})`);

  // Probe input semantically: playable, 320 wide, >=1 audio track
  const inProbe = await probeVideo(t, gen.b64, 'input');
  t.note(`input probe: ${JSON.stringify(inProbe)}`);
  t.assert(inProbe.width === 320 && inProbe.height === 180, `input probe is 320x180 custom clip (got ${inProbe.width}x${inProbe.height})`);
  // MediaRecorder WebM has no duration header: Chromium reports Infinity until seek-end trick. Accept Infinity or finite ~1.8s.
  t.assert((inProbe.duration > 1 && inProbe.duration < 5) || inProbe.duration === Infinity, `input duration ~1.8s or Infinity (MediaRecorder WebM) (got ${inProbe.duration})`);
  t.assert(inProbe.audioTracks >= 1, `input probe has audio track(s) >=1 (got ${inProbe.audioTracks})`);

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

  // --- Upload OUR custom file (not Try sample alone) ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(600);
  const chosen = await snap();
  t.note(`after upload fileName=${chosen.fileName}`);
  t.assert(chosen.fileName === customName, `uploaded ${customName} recognised in file input (got: ${chosen.fileName})`);

  // --- Run the way a customer would ---
  await t.clickButton(/mute video/i);

  // Poll generously (realtime re-record ~clip length + load). Don't trust
  // waitSettled placeholder: require the real muted meta text.
  let s = { output: '', meta: '', links: [] };
  let done = false;
  for (let i = 0; i < 180; i++) {
    s = await snap();
    const hay = `${s.meta}\n${s.output}`;
    if (i % 6 === 0) t.note(`poll${i} meta="${s.meta.slice(0, 160)}" links=${JSON.stringify(s.links)} err="${await t.errorText().catch(() => '')}"`);
    if (/removed the audio track/i.test(hay) && s.links.length) { done = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`poll error: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final snap meta="${s.meta}" output="${s.output.slice(0, 600)}" links=${JSON.stringify(s.links)}`);
  const errF = await t.errorText().catch(() => '');
  t.assert(!errF, `no tool error after mute run${errF ? ': ' + errF : ''}`);
  t.assert(done, 'output meta shows "Removed the audio track" with a download link');
  t.assert(/removed the audio track/i.test(`${s.meta}\n${s.output}`), 'semantic meta: Removed the audio track');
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
  t.assert(dl && /mute/i.test(dl.name), `download filename indicates mute (got: ${dl && dl.name})`);
  t.assert(dl && /\.webm($|\?)/i.test(dl.name), `download is .webm (got: ${dl && dl.name})`);

  if (dl && dl.bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'mute-video', dl.name);
    const buf = fs.readFileSync(dlPath);
    const ebml = buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    t.note(`download magic=${dl.magic} first4=${[...buf.subarray(0, 4)].map((b) => b.toString(16)).join(' ')} ebml=${ebml}`);
    t.assert(ebml, 'download has WebM EBML magic (1a45dfa3)');
    // Semantic: probe downloaded file back in browser
    const outProbe = await probeVideo(t, buf.toString('base64'), 'output');
    t.note(`output probe: ${JSON.stringify(outProbe)}`);
    t.assert(outProbe.width === 320 && outProbe.height === 180, `output retains custom 320x180 video (got ${outProbe.width}x${outProbe.height})`);
    t.assert((outProbe.duration > 0.8 && outProbe.duration < 6) || outProbe.duration === Infinity, `output duration plausible ~custom clip or Infinity (MediaRecorder WebM) (got ${outProbe.duration})`);
    t.assert(outProbe.audioTracks === 0, `output probe has ZERO audio tracks — truly muted (got ${outProbe.audioTracks})`);
    t.assert(outProbe.videoTracks >= 1, `output probe has video track (got ${outProbe.videoTracks})`);
  }
  await t.screenshot().catch(() => {});
}
