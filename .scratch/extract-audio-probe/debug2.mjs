import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const bytes = readFileSync(new URL('../../tests/fixtures/examples/extract-audio/clip-audio.webm', import.meta.url));
const b64 = bytes.toString('base64');
const outPath = new URL('./debug-output.json', import.meta.url);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.goto('about:blank');
const variants = [
  { name: 'processor-exact muted opus record-first', muted: true, mime: 'audio/webm;codecs=opus', order: 'record-first' },
  { name: 'muted opus play-first', muted: true, mime: 'audio/webm;codecs=opus', order: 'play-first' },
  { name: 'unmuted opus record-first', muted: false, mime: 'audio/webm;codecs=opus', order: 'record-first' },
  { name: 'muted default-mime record-first', muted: true, mime: undefined, order: 'record-first' },
];
const results = {};
for (const v of variants) {
  const r = await page.evaluate(async (opts) => {
    const race = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]);
    const log = [];
    const step = (s) => log.push(s);
    try {
      const data = Uint8Array.from(atob(opts.b64), (c) => c.charCodeAt(0));
      const video = document.createElement('video');
      video.preload = 'auto'; video.muted = opts.muted; video.playsInline = true;
      const url = URL.createObjectURL(new Blob([data], { type: 'video/webm' }));
      video.src = url;
      await race(new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('video error')); }), 8000, 'load');
      step('loaded ' + video.videoWidth + 'x' + video.videoHeight + ' dur=' + video.duration + ' readyState=' + video.readyState);
      const stream = video.captureStream?.();
      const tracks = stream ? stream.getAudioTracks().map((t) => t.kind + ':' + t.readyState + ':muted=' + t.muted) : null;
      step('tracks=' + JSON.stringify(tracks));
      const rec = new MediaRecorder(stream, opts.mime ? { mimeType: opts.mime } : undefined);
      const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      step('recorder mimeType=' + rec.mimeType);
      if (opts.order === 'play-first') { await race(video.play(), 4000, 'play'); step('played'); await new Promise((r) => setTimeout(r, 300)); }
      rec.start(250); step('started state=' + rec.state);
      if (opts.order === 'record-first') { await race(video.play(), 4000, 'play'); step('played'); }
      const t0 = Date.now();
      while (!video.ended && Date.now() - t0 < 6000) { await new Promise((r) => setTimeout(r, 100)); }
      step('play wait done ended=' + video.ended + ' currentTime=' + video.currentTime + ' paused=' + video.paused);
      video.pause();
      const stopped = new Promise((r) => { rec.onstop = () => r('stopped'); });
      rec.stop();
      const stopRes = await Promise.race([stopped, new Promise((r) => setTimeout(() => r('stop-timeout'), 3000))]);
      const blob = new Blob(chunks, { type: rec.mimeType });
      let peak = null;
      if (blob.size) {
        try {
          const actx = new AudioContext();
          const ab = await race(actx.decodeAudioData(await blob.arrayBuffer()), 5000, 'decode');
          const ch = ab.getChannelData(0); let p = 0;
          for (let i = 0; i < ch.length; i++) p = Math.max(p, Math.abs(ch[i]));
          peak = p; await actx.close();
        } catch (e) { peak = 'decode-error:' + String(e); }
      }
      URL.revokeObjectURL(url);
      return { ok: true, log, tracks, mimeType: rec.mimeType, size: blob.size, stopRes, peak };
    } catch (e) {
      return { ok: false, log, error: String(e && e.name ? e.name + ': ' + e.message : e) };
    }
  }, { ...v, b64 });
  results[v.name] = r;
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(v.name, JSON.stringify(r));
}
await browser.close();
console.log('DONE');
