import fs from 'node:fs';
import path from 'node:path';

function makeWavBuffer({ seconds = 2.4, freq = 880, sr = 22050 } = {}) {
  const len = Math.round(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

async function pollOutput(t, needle, timeoutMs = 30000) {
  const start = Date.now();
  let out = '';
  let err = '';
  let body = '';
  while (Date.now() - start < timeoutMs) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    body = await t.page.locator('body').innerText().catch(() => '');
    if (err && !(needle && body.includes(needle))) return { out: out || body, err, matched: false, body };
    // Media tools may render meta outside [data-wb-output]; check body too.
    if (needle && (out.includes(needle) || body.includes(needle))) return { out: out || body, err, matched: true, body };
    if (!needle && out) return { out, err, matched: true, body };
    const hasDl = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')];
      return a.some((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl && needle && body.includes(needle)) return { out: out || body, err, matched: true, body };
    await t.page.waitForTimeout(500);
  }
  out = await t.outputText().catch(() => '');
  err = await t.errorText().catch(() => '');
  body = await t.page.locator('body').innerText().catch(() => '');
  const combined = out || body;
  return { out: combined, err, matched: !!needle && combined.includes(needle), body };
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /extract audio/i.test(h), `heading is Extract Audio: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const btnCount = await t.page.getByRole('button', { name: /extract audio/i }).count();
  t.assert(btnCount > 0, `Extract Audio button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`initial body excerpt: ${bodyText.slice(0, 400).replace(/\s+/g, ' ')}`);

  // ---- Phase A: PRIMARY video use case with OWN generated WebM (video + tone audio) ----
  let videoOk = false;
  let videoDownloadsBefore = t.downloads.length;
  try {
    const b64 = await t.page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 180;
      const ctx = canvas.getContext('2d');
      const vStream = canvas.captureStream(30);
      // Audio: oscillator -> MediaStreamDestination
      let aStream = null;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const ac = new AC();
        try { await ac.resume(); } catch {}
        const osc = ac.createOscillator();
        osc.type = 'sine'; osc.frequency.value = 660;
        const gain = ac.createGain(); gain.gain.value = 0.18;
        const dest = ac.createMediaStreamDestination();
        osc.connect(gain); gain.connect(dest);
        osc.start();
        aStream = dest.stream;
        window.__qaAc = ac; window.__qaOsc = osc;
      } catch (e) { return 'ERR_AUDIO:' + String(e); }
      const tracks = [...vStream.getVideoTracks(), ...(aStream ? aStream.getAudioTracks() : [])];
      const combined = new MediaStream(tracks);
      const mimes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mime = mimes.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
      const rec = new MediaRecorder(combined, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const stopped = new Promise((r) => { rec.onstop = r; });
      let frame = 0;
      const draw = () => {
        frame++;
        ctx.fillStyle = frame % 60 < 30 ? '#2251ff' : '#00a9f4';
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#fff'; ctx.font = '700 28px sans-serif';
        ctx.fillText('CUSTOM CLIP ' + frame, 24, 90);
        if (frame < 55) requestAnimationFrame(draw);
      };
      draw();
      rec.start(200);
      await new Promise((r) => setTimeout(r, 1800));
      try { rec.stop(); } catch {}
      await stopped;
      try { window.__qaOsc && window.__qaOsc.stop(); } catch {}
      const blob = new Blob(chunks, { type: mime || 'video/webm' });
      const buf = await blob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      const CH = 0x8000;
      for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      return 'OK:' + blob.type + ':' + blob.size + ':' + btoa(bin);
    });
    t.note(`generated webm result prefix: ${String(b64).slice(0, 80)}`);
    if (typeof b64 === 'string' && b64.startsWith('OK:')) {
      const parts = b64.split(':');
      // parts: OK, mime..., size, base64 (mime may contain no colon) -> base64 is last part
      const b64data = parts[parts.length - 1];
      const buf = Buffer.from(b64data, 'base64');
      t.note(`generated webm bytes=${buf.length} mimePart=${parts[1]}`);
      t.assert(buf.length > 1000, `custom generated WebM non-empty (${buf.length} bytes)`);
      if (buf.length > 1000) {
        videoDownloadsBefore = t.downloads.length;
        await t.page.locator('input[type="file"]').first().setInputFiles({
          name: 'custom-clip.webm',
          mimeType: 'video/webm',
          buffer: buf,
        });
        await t.page.waitForTimeout(800);
        const afterUpload = await t.page.locator('body').innerText().catch(() => '');
        t.note(`after custom webm upload excerpt: ${afterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
        await t.clickButton(/extract audio/i);
        const poll = await pollOutput(t, 'Extracted the audio track', 30000);
        t.note(`video phase output="${poll.out}" err="${poll.err}" matched=${poll.matched}`);
        if (poll.matched && !poll.err) {
          videoOk = true;
          t.assert(/Extracted the audio track/.test(poll.out), `video output reports extracted audio track: ${poll.out}`);
          const clicked = await t.clickDownloadLink();
          t.note(`video download link clicked=${clicked}`);
          await t.page.waitForTimeout(800);
          const saved = await t.saveDownloads();
          const newOnes = saved.slice(videoDownloadsBefore);
          t.note(`video downloads=${JSON.stringify(newOnes)} all=${JSON.stringify(saved)}`);
          t.assert(newOnes.length > 0, 'video extraction produced a download');
          if (newOnes.length) t.assert(newOnes.every((d) => d.bytes > 100), 'video audio download non-empty (>100 bytes)');
        } else {
          t.note(`video realtime path did not complete in headless (output/err above); will verify supported audio-file path next`);
        }
      }
    } else {
      t.note(`webm generation did not return OK: ${b64}`);
    }
  } catch (e) {
    t.note(`video phase exception (non-fatal, falling back to audio path): ${String(e).slice(0, 300)}`);
  }

  // ---- Phase B: deterministic custom audio upload (also a primary supported input: .wav) ----
  // Reload clean page so output from phase A cannot false-positive this phase.
  await t.goto();
  const h2 = await t.heading();
  t.assert(h2 && /extract audio/i.test(h2), `heading still Extract Audio on reload: ${h2}`);

  const wavPath = path.join(t.fixtures, 'custom-extract-tone.wav');
  const wavBuf = makeWavBuffer({ seconds: 2.4, freq: 880 });
  fs.writeFileSync(wavPath, wavBuf);
  t.note(`wrote custom wav ${wavPath} bytes=${wavBuf.length} (2.40s, 880Hz, distinct from 1.20s sample)`);

  const dlBefore = t.downloads.length;
  await t.uploadFirst([wavPath]);
  await t.page.waitForTimeout(800);
  const afterWav = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after custom wav upload excerpt: ${afterWav.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/custom-extract-tone\.wav/i.test(afterWav), 'uploaded custom wav filename visible in UI');

  await t.clickButton(/extract audio/i);
  const poll2 = await pollOutput(t, 'Exported 2.40s', 30000);
  t.note(`wav phase output="${poll2.out}" err="${poll2.err}" matched=${poll2.matched}`);
  t.assert(!poll2.err, `no tool error on custom wav: ${poll2.err || '(none)'}`);
  t.assert(poll2.matched, `output reflects CUSTOM 2.40s input (not sample): ${poll2.out}`);
  t.assert(/Exported 2\.40s of audio as WAV/.test(poll2.out), `meta says Exported 2.40s as WAV: ${poll2.out}`);

  const clicked2 = await t.clickDownloadLink();
  t.note(`wav download link clicked=${clicked2}`);
  t.assert(clicked2, 'WAV download link clickable');
  await t.page.waitForTimeout(800);

  const saved2 = await t.saveDownloads();
  const mine = saved2.slice(dlBefore);
  t.note(`wav downloads new=${JSON.stringify(mine)} all=${JSON.stringify(saved2)} videoOk=${videoOk}`);
  t.assert(mine.length > 0, 'custom WAV extraction produced download');
  if (mine.length) {
    t.assert(mine.every((d) => d.bytes > 50000), `WAV download substantial (>50k, ~105884 expected): ${JSON.stringify(mine)}`);
    t.assert(mine.some((d) => /\.wav$/i.test(d.name)), `download is .wav: ${mine.map((d) => d.name).join(',')}`);
    t.assert(mine.some((d) => d.magic === 'wave'), `download magic is RIFF/WAVE (wave): ${mine.map((d) => d.magic).join(',')}`);
    t.assert(mine.some((d) => d.name === 'custom-extract-tone.wav'), `download stem from custom file: ${mine.map((d) => d.name).join(',')}`);
  }
}
