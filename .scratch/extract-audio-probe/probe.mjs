// Probe for extract-audio (src/tools/suite/media-extras.ts, slug 'extract-audio').
// Pipeline found in code (no ffmpeg.wasm / MediaBunny / mp4box deps in package.json):
//   file.type startsWith 'audio/' -> AudioContext.decodeAudioData (<=50 MB cap)
//     -> encodeWavPcm16 at decoded rate/channels -> `${stem}.wav`
//   otherwise -> HTMLVideoElement load (resolveVideoDuration handles Infinity durations)
//     -> video.captureStream() audio tracks -> MediaRecorder realtime capture
//        while playing from 0 at 1x, stops at ended or 120 s
//     -> `${stem}-audio.webm` (or .m4a when audio/mp4 mime is picked)
// This probe mirrors those steps with the same browser APIs, (re)generates the
// fixtures under tests/fixtures/examples/extract-audio/, and verifies headers,
// durations, sizes and decoded peaks. It always completes and writes
// probe-output.json. Run: node .scratch/extract-audio-probe/probe.mjs
//
// Probe outcome (Chromium headless shell, macOS):
//   - WAV audio path: verified end to end (decode -> header facts below).
//   - Video path with the processor's own mime preference
//     ('audio/webm;codecs=opus' first): MediaRecorder.start() throws
//     NotSupportedError in Chromium even though isTypeSupported reports true
//     for all three candidates ('audio/webm' and 'audio/mp4' also throw).
//     A default/video mime on the same captured stream records fine and the
//     captured tone decodes at peak 0.508 — so the fixture is decodable, but
//     the processor's chosen mime does not start in this Chromium. The
//     landing therefore claims no video-download numbers; the spec asserts
//     the WAV replay plus refusals, and accepts either a completed capture
//     or the recorder-start stop on desktop-chromium.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const fixtureDir = join(repoRoot, 'tests', 'fixtures', 'examples', 'extract-audio');
await mkdir(fixtureDir, { recursive: true });

// ---------- Node: WAV fixture (mono 440 Hz, 22050 Hz, 2.00 s) ----------
function makeWav({ freq = 440, sampleRate = 22050, seconds = 2, amplitude = 0.5 }) {
  const frames = Math.round(sampleRate * seconds);
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + frames * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const env = Math.min(1, i / 220, (frames - i) / 220);
    buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * amplitude * env * 32767), 44 + i * 2);
  }
  return buf;
}
const wavFixture = makeWav({});
await writeFile(join(fixtureDir, 'tone-440hz-2s.wav'), wavFixture);

function parseWav(buf) {
  return {
    riff: buf.subarray(0, 4).toString(), riffSize: buf.readUInt32LE(4), wave: buf.subarray(8, 12).toString(),
    fmtSize: buf.readUInt32LE(16), audioFormat: buf.readUInt16LE(20), channels: buf.readUInt16LE(22),
    sampleRate: buf.readUInt32LE(24), byteRate: buf.readUInt32LE(28), blockAlign: buf.readUInt16LE(32),
    bits: buf.readUInt16LE(34), dataBytes: buf.readUInt32LE(40),
  };
}
function goertzel(samples, sr, target) {
  const c = 2 * Math.cos((2 * Math.PI * target) / sr); let s0 = 0, s1 = 0, s2 = 0;
  for (const v of samples) { const s = v + c * s1 - s2; s2 = s1; s1 = s; s0 = s; }
  return Math.sqrt(Math.max(0, s0 * s0 + s1 * s1 - c * s0 * s1));
}
const inSamples = Array.from({ length: (wavFixture.length - 44) / 2 }, (_, i) => wavFixture.readInt16LE(44 + i * 2) / 32768);
const mid = inSamples.slice(11025, 33075);
const wavFacts = {
  file: 'tone-440hz-2s.wav', bytes: wavFixture.length, ...parseWav(wavFixture),
  frames: (wavFixture.length - 44) / 2,
  goertzel440: goertzel(mid, 22050, 440), goertzel880: goertzel(mid, 22050, 880),
};
const wavSizeAt = (frames, channels) => 44 + frames * channels * 2;

// ---------- Browser: generate video fixtures + mirror both processor paths ----------
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.goto('about:blank');

const support = await page.evaluate(() => ({
  mediaRecorder: typeof MediaRecorder !== 'undefined',
  videoCaptureStream: typeof document.createElement('video').captureStream === 'function',
  audioWebmOpus: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus'),
  audioWebm: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm'),
  audioMp4: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4'),
}));

async function generateClip(withAudio) {
  return page.evaluate(async (audio) => {
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    let audioCtx = null;
    if (audio) {
      audioCtx = new AudioContext();
      const osc = audioCtx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 440;
      const gain = audioCtx.createGain(); gain.gain.value = 0.5;
      const dest = audioCtx.createMediaStreamDestination();
      osc.connect(gain); gain.connect(dest); osc.start();
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((c) => MediaRecorder.isTypeSupported(c));
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_200_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res, rej) => { recorder.onstop = () => {
      const b = new Blob(chunks, { type: mime }); b.size ? res(b) : rej(new Error('empty')); }; });
    const durMs = audio ? 1600 : 1200;
    const started = performance.now();
    const draw = () => {
      const t = (performance.now() - started) / 1000;
      ctx.fillStyle = '#2251ff'; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 24px sans-serif';
      ctx.fillText(audio ? 'tone 440Hz' : 'silent', 24, 60);
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(30 + t * 150, 120, 16, 0, Math.PI * 2); ctx.fill();
    };
    draw();
    const iv = setInterval(draw, 50);
    recorder.start(100);
    await new Promise((r) => setTimeout(r, durMs));
    clearInterval(iv); draw();
    recorder.stop();
    const blob = await stopped;
    if (audioCtx) await audioCtx.close();
    return { mime, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
      audioTracksInStream: stream.getAudioTracks().length };
  }, withAudio);
}

const clipAudio = await generateClip(true);
const clipSilent = await generateClip(false);
await writeFile(join(fixtureDir, 'clip-audio.webm'), Buffer.from(clipAudio.bytes));
await writeFile(join(fixtureDir, 'clip-silent.webm'), Buffer.from(clipSilent.bytes));

// Processor-faithful mirror of the video path, with timeouts and caught errors.
async function mirrorExtract(bytes, label) {
  try {
    return await page.evaluate(async ({ b64 }) => {
      const race = (p, ms, l) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + l)), ms))]);
      const bytesIn = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const video = document.createElement('video');
      video.preload = 'auto'; video.muted = true; video.playsInline = true;
      const url = URL.createObjectURL(new Blob([bytesIn], { type: 'video/webm' }));
      video.src = url;
      try {
        await race(new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('Could not decode this media file in the current browser.')); }), 10000, 'load');
      } catch (e) { URL.revokeObjectURL(url); return { stage: 'load', error: String(e.message || e) }; }
      // resolveVideoDuration mirror: Infinity durations need the seek-to-end trick.
      let duration = video.duration;
      if (!Number.isFinite(duration)) {
        duration = await race(new Promise((res) => {
          const done = () => { video.removeEventListener('durationchange', onChange); video.currentTime = 0; res(Number.isFinite(video.duration) ? video.duration : 0); };
          const onChange = () => { if (Number.isFinite(video.duration)) done(); };
          video.addEventListener('durationchange', onChange);
          setTimeout(done, 3000);
          try { video.currentTime = Number.MAX_SAFE_INTEGER; } catch { done(); }
        }), 5000, 'duration');
        await race(new Promise((r) => { video.onseeked = () => r(); setTimeout(r, 2000); }), 3000, 'seek0').catch(() => {});
      }
      const facts = { videoWidth: video.videoWidth, videoHeight: video.videoHeight, rawDuration: video.duration, resolvedDuration: duration };
      if (video.videoWidth === 0) { URL.revokeObjectURL(url); return { stage: 'videoWidth', ...facts, error: 'This file has no video track and could not be decoded as audio.' }; }
      const sourceStream = video.captureStream?.();
      const audioTrackCount = sourceStream ? sourceStream.getAudioTracks().length : -1;
      if (!sourceStream || !sourceStream.getAudioTracks().length) {
        URL.revokeObjectURL(url);
        return { stage: 'captureStream', ...facts, audioTrackCount, error: 'This browser could not access the video audio track for extraction.' };
      }
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((c) => MediaRecorder.isTypeSupported(c));
      const recorder = new MediaRecorder(sourceStream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((res) => { recorder.onstop = () => res(); });
      // seekTo(video, 0) mirror
      if (!(Math.abs(video.currentTime - 0) < 0.02 && video.readyState >= 2)) {
        await race(new Promise((res, rej) => { video.onseeked = () => res(); video.onerror = () => rej(new Error('Could not seek to 0.00s.')); video.currentTime = 0; }), 5000, 'seekTo0')
          .catch((e) => { facts.seekError = String(e.message || e); });
      }
      try {
        recorder.start(250);
      } catch (e) {
        URL.revokeObjectURL(url);
        return { stage: 'recorder-start', ...facts, audioTrackCount, mime: mime ?? null, error: `${e.name}: ${e.message}` };
      }
      await race(video.play(), 5000, 'play');
      const t0 = Date.now();
      while (!video.ended && Date.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 100)); }
      video.pause(); recorder.stop();
      await Promise.race([stopped, new Promise((r) => setTimeout(r, 3000))]);
      const blob = new Blob(chunks, { type: mime ?? 'audio/webm' });
      const ext = mime?.includes('mp4') ? 'm4a' : 'webm';
      const outBytes = new Uint8Array(await blob.arrayBuffer());
      const headerHex = Array.from(outBytes.subarray(0, 4)).map((b) => b.toString(16).padStart(2, '0')).join('');
      let decoded = null;
      try {
        const actx = new AudioContext();
        const ab = await actx.decodeAudioData(outBytes.buffer.slice(0));
        const ch = ab.getChannelData(0);
        let peak = 0, sum = 0;
        for (let i = 0; i < ch.length; i++) { peak = Math.max(peak, Math.abs(ch[i])); sum += ch[i] * ch[i]; }
        decoded = { duration: ab.duration, channels: ab.numberOfChannels, sampleRate: ab.sampleRate, peak, rms: ch.length ? Math.sqrt(sum / ch.length) : 0 };
        await actx.close();
      } catch (e) { decoded = { error: String(e) }; }
      URL.revokeObjectURL(url);
      return { stage: 'done', ...facts, audioTrackCount, mime: mime ?? null, ext, outBytes: blob.size, headerHex, decoded };
    }, { b64: Buffer.from(bytes).toString('base64') });
  } catch (e) {
    return { stage: 'evaluate-failed', label, error: String(e) };
  }
}
const mirrorAudio = await mirrorExtract(clipAudio.bytes, 'clip-audio.webm');
const mirrorSilent = await mirrorExtract(clipSilent.bytes, 'clip-silent.webm');

// Mirror of the audio/* path in-browser: decode WAV fixture, report decoded facts.
const wavMirror = await page.evaluate(async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(bytes.buffer.slice(0));
    return { contextSampleRate: ctx.sampleRate, duration: buf.duration,
      channels: buf.numberOfChannels, sampleRate: buf.sampleRate, frames: buf.length };
  } finally { await ctx.close(); }
}, wavFixture.toString('base64'));

await browser.close();

const output = {
  support, wavFacts,
  wavSizeAtProbeRate: wavSizeAt(44100, 1),
  wavMirror,
  clipAudio: { mime: clipAudio.mime, bytes: clipAudio.bytes.length, audioTracksInStream: clipAudio.audioTracksInStream, mirror: mirrorAudio },
  clipSilent: { mime: clipSilent.mime, bytes: clipSilent.bytes.length, audioTracksInStream: clipSilent.audioTracksInStream, mirror: mirrorSilent },
};
await writeFile(join(here, 'probe-output.json'), JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
