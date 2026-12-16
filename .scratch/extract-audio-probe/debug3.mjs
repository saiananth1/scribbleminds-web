import { chromium, firefox } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const bytes = readFileSync(new URL('../../tests/fixtures/examples/extract-audio/clip-audio.webm', import.meta.url));
const b64 = bytes.toString('base64');
const outPath = new URL('./debug3-output.json', import.meta.url);
const results = {};

async function runVariant(browser, label, opts) {
  const page = await browser.newPage();
  await page.goto('about:blank');
  const r = await page.evaluate(async (o) => {
    const race = (p, ms, l) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + l)), ms))]);
    const log = [];
    try {
      log.push('isTypeSupported opus=' + MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        + ' webm=' + MediaRecorder.isTypeSupported('audio/webm')
        + ' mp4=' + MediaRecorder.isTypeSupported('audio/mp4'));
      const data = Uint8Array.from(atob(o.b64), (c) => c.charCodeAt(0));
      const video = document.createElement('video');
      video.preload = 'auto'; video.muted = true; video.playsInline = true;
      const url = URL.createObjectURL(new Blob([data], { type: 'video/webm' }));
      video.src = url;
      await race(new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('video error')); }), 8000, 'load');
      log.push('loaded dur=' + video.duration);
      const stream = video.captureStream?.();
      if (!stream) return { ok: false, log, error: 'no captureStream' };
      log.push('audioTracks=' + stream.getAudioTracks().length);
      const rec = new MediaRecorder(stream, o.mime ? { mimeType: o.mime } : undefined);
      const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.start(250);
      await race(video.play(), 4000, 'play');
      const t0 = Date.now();
      while (!video.ended && Date.now() - t0 < 6000) { await new Promise((r) => setTimeout(r, 100)); }
      video.pause();
      const stopped = new Promise((r) => { rec.onstop = () => r(); });
      rec.stop();
      await Promise.race([stopped, new Promise((r) => setTimeout(r, 3000))]);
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
      return { ok: true, log, mimeType: rec.mimeType, size: blob.size, peak, ended: video.ended };
    } catch (e) {
      return { ok: false, log, error: String(e && e.name ? e.name + ': ' + e.message : e) };
    }
  }, { b64, mime: opts.mime });
  await page.close();
  results[label] = r;
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(label, JSON.stringify(r));
}

const chr = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
await runVariant(chr, 'chromium audio/webm', { mime: 'audio/webm' });
await runVariant(chr, 'chromium video/webm vp9 opus on audio stream', { mime: 'video/webm;codecs=vp9,opus' });
await runVariant(chr, 'chromium audio/mp4', { mime: 'audio/mp4' });
await chr.close();

try {
  const ff = await firefox.launch();
  await runVariant(ff, 'firefox processor-exact opus', { mime: 'audio/webm;codecs=opus' });
  await ff.close();
} catch (e) {
  results['firefox launch'] = { error: String(e) };
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log('firefox failed', String(e));
}
console.log('DONE');
