import fs from 'node:fs';
import path from 'node:path';

// PRIMARY custom input: our own 320x180 ~1.8s WebM (canvas captureStream +
// MediaRecorder + 440Hz tone), distinct from Try sample (480x270 silent 1.2s).
// Upload it, explicitly pick a format this browser can actually encode
// (probe MediaRecorder.isTypeSupported('video/mp4'); MP4 if supported,
// otherwise WebM — the tool promises "whatever this browser can encode"),
// click Video Converter, then verify meta + download magic + probed dims.

function probeVideo(t, b64, mime) {
  return t.page.evaluate(async ({ b64, mime }) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    const info = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ timeout: true }), 10000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        let audio = -1, vtracks = -1;
        try {
          const s = video.captureStream ? video.captureStream() : null;
          if (s) { audio = s.getAudioTracks().length; vtracks = s.getVideoTracks().length; }
        } catch {}
        resolve({ timeout: false, duration: video.duration, width: video.videoWidth, height: video.videoHeight, audioTracks: audio, videoTracks: vtracks });
      };
      video.onerror = () => { clearTimeout(timer); resolve({ timeout: false, error: 'video decode error' }); };
      video.src = url;
    });
    URL.revokeObjectURL(url);
    return info;
  }, { b64, mime }).catch((e) => ({ probeError: String(e).slice(0, 300) }));
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/video converter/i.test(h), `heading is Video Converter (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 900).replace(/\s+/g, ' ')}`);
  t.assert(/choose.*(video|file)/i.test(body0), 'page shows file chooser label');
  t.assert(/re-?encod|webm/i.test(body0), 'page describes re-encoding to WebM/MP4');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/webm/i.test(accept || '') && /mp4/i.test(accept || ''), `file input accepts mp4/webm (accept=${accept})`);

  const btnCount = await t.page.getByRole('button', { name: /video converter/i }).count();
  t.assert(btnCount > 0, `primary "Video Converter" button present (count=${btnCount})`);

  // Format select + MediaRecorder support probe (decides honest target format).
  const support = await t.page.evaluate(() => {
    const sup = (c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c);
    return {
      mr: typeof MediaRecorder !== 'undefined',
      mp4: sup('video/mp4'),
      webmVp9: sup('video/webm;codecs=vp9,opus'),
      webmVp8: sup('video/webm;codecs=vp8,opus'),
      webm: sup('video/webm'),
    };
  }).catch((e) => ({ err: String(e).slice(0, 200) }));
  t.note(`MediaRecorder support: ${JSON.stringify(support)}`);
  t.assert(support.mr, 'MediaRecorder available in this browser');
  const targetFormat = support.mp4 ? 'mp4' : 'webm';
  const targetMime = targetFormat === 'mp4' ? 'video/mp4' : 'video/webm';
  t.note(`chosen target format (browser-encodable): ${targetFormat}`);

  const selCount = await t.page.locator('select[name="format"]').count();
  t.note(`select[name=format] count=${selCount}`);
  if (!selCount) {
    const sels = await t.page.evaluate(() => [...document.querySelectorAll('select')].map((s) => `${s.name}:${s.id}=[${[...s.options].map((o) => o.value).join(',')}]`).join('; ')).catch(() => '');
    t.note(`selects seen: ${sels}`);
  }
  t.assert(selCount > 0 || (await t.page.locator('select').count()) > 0, 'format select present');

  // --- Generate OUR custom video in-page ---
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
      actx = new AC(); await actx.resume().catch(() => {});
      osc = actx.createOscillator(); osc.frequency.value = 440; osc.type = 'sine';
      const gain = actx.createGain(); gain.gain.value = 0.08;
      const dest = actx.createMediaStreamDestination();
      osc.connect(gain); gain.connect(dest); osc.start();
      audioTrack = dest.stream.getAudioTracks()[0] || null;
    } catch {}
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
      ctx.fillStyle = '#ffffff'; ctx.font = '700 24px sans-serif';
      ctx.fillText('ConvertQA-Custom 7741', 16, 66);
      ctx.font = '400 17px monospace';
      ctx.fillText(`t=${el.toFixed(1)}s tone440`, 16, 100);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(30 + el * 120, 145, 14, 0, Math.PI * 2); ctx.fill();
      if (el < 1.8) requestAnimationFrame(draw); else recorder.stop();
    };
    recorder.start(200); draw();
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
  t.note(`gen: bytes=${gen.bytes} mime=${gen.mime} audio=${gen.audioTrackPresent} err=${gen.error || ''}`);
  t.assert(!gen.error, `custom video generation succeeded${gen.error ? ': ' + gen.error : ''}`);
  t.assert(gen.bytes > 3000, `custom generated webm non-trivial (bytes=${gen.bytes})`);
  if (gen.error || !gen.b64) { t.assert(false, 'cannot proceed without generated custom file'); return; }

  const customName = 'customer-video-converter-7741.webm';
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, Buffer.from(gen.b64, 'base64'));
  const head = fs.readFileSync(customPath).subarray(0, 4);
  t.assert(head[0] === 0x1a && head[1] === 0x45, `custom input is WebM EBML (head=${[...head].join(',')})`);

  const inProbe = await probeVideo(t, gen.b64, 'video/webm');
  t.note(`input probe: ${JSON.stringify(inProbe)}`);
  t.assert(inProbe.width === 320 && inProbe.height === 180, `input probe 320x180 custom clip (got ${inProbe.width}x${inProbe.height})`);
  // MediaRecorder WebMs commonly report Infinity duration (no seek index);
  // accept that known trait — the OUTPUT probe below proves real ~1.8s duration.
  t.assert(inProbe.duration === Infinity || inProbe.duration === null || (inProbe.duration > 1 && inProbe.duration < 5), `input duration ~1.8s or MediaRecorder-Infinity (got ${inProbe.duration})`);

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

  // --- Upload OUR file, set format explicitly, run like a customer ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(600);
  const afterUp = await snap();
  t.note(`after upload fileName=${afterUp.fileName}`);
  t.assert(afterUp.fileName === customName, `uploaded ${customName} recognised (got: ${afterUp.fileName})`);

  let fmtVal = '';
  try {
    await t.fill('format', targetFormat);
    fmtVal = await t.page.locator('select[name="format"]').first().inputValue().catch(() => '');
  } catch (e) { t.note(`fill format failed: ${String(e).slice(0, 200)}`); }
  if (fmtVal !== targetFormat) {
    try {
      await t.page.locator('select').first().selectOption(targetFormat);
      fmtVal = await t.page.locator('select').first().inputValue().catch(() => '');
      t.note(`fallback select fmtVal=${fmtVal}`);
    } catch (e) { t.note(`fallback select failed: ${String(e).slice(0, 200)}`); }
  }
  t.assert(fmtVal === targetFormat, `format select set to ${targetFormat} (got "${fmtVal}")`);

  await t.clickButton(/video converter/i);

  // Poll generously: realtime tool replays ~1.8s clip. Require real meta
  // for OUR target format, not placeholder/default output.
  const wantMeta = new RegExp(`converted to ${targetFormat.toUpperCase()}`, 'i');
  let s = { output: '', meta: '', links: [] };
  let done = false;
  for (let i = 0; i < 180; i++) {
    s = await snap();
    const hay = `${s.meta}\n${s.output}`;
    if (i % 10 === 0) t.note(`poll${i} meta="${s.meta.slice(0, 160)}" links=${JSON.stringify(s.links)}`);
    if (wantMeta.test(hay) && s.links.length) { done = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`poll error: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`final meta="${s.meta}" output="${s.output.slice(0, 500)}" links=${JSON.stringify(s.links)}`);
  const errF = await t.errorText().catch(() => '');
  t.assert(!errF, `no tool error after convert run${errF ? ': ' + errF : ''}`);
  t.assert(done, `output meta shows "Converted to ${targetFormat.toUpperCase()}" with download link`);
  t.assert(wantMeta.test(`${s.meta}\n${s.output}`), `semantic meta: Converted to ${targetFormat.toUpperCase()} (meta: ${s.meta})`);
  t.assert(!/enter input or click try sample/i.test(s.output), 'output is not placeholder text');

  const linkInfo = await t.page.evaluate(() => [...document.querySelectorAll('a')]
    .map((a) => ({ text: (a.textContent || '').trim().slice(0, 120), download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 30) }))
    .filter((x) => x.download || /download/i.test(x.text) || x.href.startsWith('blob:'))).catch(() => []);
  t.note(`download links: ${JSON.stringify(linkInfo)}`);
  t.assert(linkInfo.length > 0, `download link(s) present (count=${linkInfo.length})`);
  if (linkInfo.length) {
    t.assert(linkInfo.some((x) => /converter/i.test(x.download || x.text)), `download filename/text contains converter: ${JSON.stringify(linkInfo)}`);
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'Download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  const dl = saved.find((d) => d.bytes > 0) || saved[0];
  t.assert(!!dl && dl.bytes > 3000, `download non-empty >3KB (got ${dl ? dl.bytes : 'none'})`);
  t.assert(!!dl && /converter/i.test(dl.name), `download filename contains converter (name=${dl && dl.name})`);
  t.assert(!!dl && /customer-video-converter-7741/i.test(dl.name), `download derives from custom upload stem (name=${dl && dl.name})`);
  t.assert(!!dl && new RegExp(`\\.${targetFormat}($|\\?)`, 'i').test(dl.name || ''), `download extension is .${targetFormat} (name=${dl && dl.name})`);

  if (dl && dl.bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'video-converter', dl.name);
    const buf = fs.readFileSync(dlPath);
    const first8 = buf.subarray(0, 8);
    const headHex = [...first8].map((b) => b.toString(16).padStart(2, '0')).join('');
    const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    const isMp4 = buf.length >= 8 && buf.subarray(4, 8).toString() === 'ftyp';
    t.note(`download head=${headHex} ascii4-8=${buf.subarray(4, 8).toString()} isWebm=${isWebm} isMp4=${isMp4} harnessMagic=${dl.magic}`);
    if (targetFormat === 'webm') {
      t.assert(isWebm, 'download magic is WebM EBML (1a45dfa3) matching .webm extension');
    } else {
      t.assert(isMp4, 'download magic is MP4 ftyp at bytes 4-8 matching .mp4 extension');
    }

    const outProbe = await probeVideo(t, buf.toString('base64'), targetMime);
    t.note(`output probe: ${JSON.stringify(outProbe)}`);
    t.assert(!!outProbe && !outProbe.error && !outProbe.timeout, `downloaded clip decodes in browser (probe=${JSON.stringify(outProbe).slice(0, 200)})`);
    if (outProbe && outProbe.width) {
      t.assert(outProbe.width === 320 && outProbe.height === 180, `downloaded clip retains custom 320x180 (got ${outProbe.width}x${outProbe.height})`);
      t.assert(outProbe.duration > 0.5 && outProbe.duration < 6, `downloaded clip duration plausible >0.5s (got ${outProbe.duration})`);
    }
  }
  await t.screenshot().catch(() => {});
}
