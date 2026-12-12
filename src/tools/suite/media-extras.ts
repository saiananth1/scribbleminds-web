import { encodeGif89a } from './images-workbench-suite';
import type { WorkbenchOutput } from '../types';

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_WAV_BYTES = 100 * 1024 * 1024;
const MAX_RECORD_SECONDS = 120;

function encodeWavPcm16(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = channels.length;
  const length = channels[0]?.length ?? 0;
  const blockAlign = numChannels * 2;
  const dataBytes = length * blockAlign;
  if (44 + dataBytes > MAX_WAV_BYTES) throw new Error('Output WAV exceeds the 100 MB browser memory ceiling.');
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE'); writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 32768 : sample * 32767, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  if (file.size > MAX_AUDIO_BYTES) throw new Error('Choose an audio/media file up to 50 MB.');
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('Could not decode audio in this browser.');
  } finally {
    await ctx.close();
  }
}

function bufferChannels(buf: AudioBuffer): Float32Array[] {
  return Array.from({ length: buf.numberOfChannels }, (_, c) => new Float32Array(buf.getChannelData(c)));
}

async function resolveVideoDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration)) return video.duration;
  // MediaRecorder-produced WebMs report Infinity until a seek past the end
  // forces the browser to compute the real duration (durationchange event).
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener('durationchange', onChange);
      video.currentTime = 0;
      resolve(Number.isFinite(video.duration) ? video.duration : 0);
    };
    const onChange = () => { if (Number.isFinite(video.duration)) done(); };
    video.addEventListener('durationchange', onChange);
    setTimeout(done, 3000);
    try { video.currentTime = Number.MAX_SAFE_INTEGER; } catch { done(); }
  });
}

function loadVideo(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    video.onloadeddata = () => { void resolveVideoDuration(video).then(() => resolve({ video, url })); };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not decode this media file in the current browser.')); };
    video.src = url;
  });
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - time) < 0.02 && video.readyState >= 2) { resolve(); return; }
    video.onseeked = () => resolve();
    video.onerror = () => reject(new Error(`Could not seek to ${time.toFixed(2)}s.`));
    video.currentTime = time;
  });
}

async function renderAudio(
  file: File,
  build: (ctx: OfflineAudioContext, source: AudioBufferSourceNode, buffer: AudioBuffer) => AudioBufferSourceNode,
  outputLength: (buffer: AudioBuffer) => number,
  stem: string,
  suffix: string,
  meta: string,
): Promise<WorkbenchOutput> {
  const buf = await decodeAudioFile(file);
  const length = Math.max(1, Math.round(outputLength(buf)));
  const ctx = new OfflineAudioContext(buf.numberOfChannels, length, buf.sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buf;
  const out = build(ctx, source, buf);
  void out;
  const rendered = await ctx.startRendering();
  const blob = encodeWavPcm16(bufferChannels(rendered), rendered.sampleRate);
  return {
    meta,
    downloads: [{ filename: `${stem}-${suffix}.wav`, blob, previewKind: 'audio' }],
  };
}

function pickMime(candidates: string[]): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}

interface RecordOptions {
  start?: number;
  end?: number;
  rate?: number;
  includeAudio?: boolean;
  width: number;
  height: number;
  videoBitsPerSecond?: number;
  mimeCandidates?: string[];
  transform: (ctx: CanvasRenderingContext2D, video: HTMLVideoElement) => void;
  ext: string;
}

async function recordFromVideo(file: File, opts: RecordOptions): Promise<{ blob: Blob; ext: string; seconds: number }> {
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser has no MediaRecorder — video export needs Chrome, Edge, Firefox, or Safari 17+.');
  const { video, url } = await loadVideo(file);
  const mime = pickMime(opts.mimeCandidates ?? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']);
  const ext = mime?.includes('mp4') ? 'mp4' : (opts.ext || 'webm');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(opts.width / 2) * 2);
  canvas.height = Math.max(2, Math.round(opts.height / 2) * 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) { URL.revokeObjectURL(url); throw new Error('Canvas unavailable.'); }
  const draw = () => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); opts.transform(ctx, video); };
  const stream = canvas.captureStream(30);
  if (opts.includeAudio) {
    try {
      const anyVideo = video as HTMLVideoElement & { captureStream?: () => MediaStream };
      const sourceStream = anyVideo.captureStream?.();
      sourceStream?.getAudioTracks().forEach((track) => stream.addTrack(track));
    } catch { /* audio track optional */ }
  }
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: opts.videoBitsPerSecond ?? 2_500_000,
    ...(mime?.includes('opus') ? { audioBitsPerSecond: 128_000 } : {}),
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  const startAt = Math.max(0, opts.start ?? 0);
  const endAt = Math.min(video.duration || startAt + 1, opts.end ?? video.duration);
  const startedAt = performance.now();
  let raf = 0;
  try {
    await seekTo(video, startAt);
    video.playbackRate = opts.rate ?? 1;
    recorder.start(250);
    await video.play().catch(() => { throw new Error('Playback was blocked — interact with the page, then run again.'); });
    await new Promise<void>((resolve) => {
      const loop = () => {
        draw();
        const elapsed = (performance.now() - startedAt) / 1000;
        if (video.currentTime >= endAt - 0.05 || video.ended || elapsed > MAX_RECORD_SECONDS) { resolve(); return; }
        raf = requestAnimationFrame(loop);
      };
      loop();
    });
    draw();
  } finally {
    cancelAnimationFrame(raf);
    video.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    URL.revokeObjectURL(url);
  }
  const blob = new Blob(chunks, { type: mime ?? 'video/webm' });
  if (!blob.size) throw new Error('Recording produced no data.');
  return { blob, ext, seconds: Math.min(endAt - startAt, MAX_RECORD_SECONDS) };
}

function fftMagnitudes(samples: Float32Array, fftSize: number): number[] {
  const n = fftSize;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  re.set(samples.subarray(0, n));
  // Hann window
  for (let i = 0; i < n; i += 1) re[i] *= 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1;
      let cwi = 0;
      for (let j = 0; j < len / 2; j += 1) {
        const ur = re[i + j];
        const ui = im[i + j];
        const vr = re[i + j + len / 2] * cwr - im[i + j + len / 2] * cwi;
        const vi = re[i + j + len / 2] * cwi + im[i + j + len / 2] * cwr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr;
        cwr = nwr;
      }
    }
  }
  const magnitudes: number[] = [];
  for (let i = 0; i < n / 2; i += 1) magnitudes.push(Math.hypot(re[i], im[i]));
  return magnitudes;
}

export async function processMediaExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const file = files[0];
  const stem = (file?.name.replace(/\.[^.]+$/, '') || 'media');

  if (slug === 'gif-maker-media') {
    if (!files.length) throw new Error('Choose two or more images to animate into a GIF.');
    const width = Math.max(64, Math.min(640, Math.round(num('width', 360))));
    const delayCs = Math.max(2, Math.min(300, Math.round(num('delayMs', 400) / 10)));
    const bitmaps = await Promise.all(files.slice(0, 24).map((f) => createImageBitmap(f)));
    try {
      const ratio = bitmaps[0].height / Math.max(1, bitmaps[0].width);
      const height = Math.max(32, Math.min(640, Math.round(width * ratio)));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      const frames: Uint8ClampedArray[] = [];
      for (const bmp of bitmaps) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bmp, 0, 0, width, height);
        frames.push(ctx.getImageData(0, 0, width, height).data);
      }
      const gif = encodeGif89a(frames, width, height, delayCs);
      const blob = new Blob([gif], { type: 'image/gif' });
      return {
        meta: `Encoded ${frames.length}-frame GIF89a (${width} × ${height}, ${(blob.size / 1024).toFixed(1)} KB).`,
        downloads: [{ filename: 'animated.gif', blob, previewKind: 'img' }],
      };
    } finally {
      bitmaps.forEach((b) => b.close());
    }
  }

  if (slug === 'audio-inspector') {
    if (!file) throw new Error('Choose an audio or video file first.');
    try {
      const buf = await decodeAudioFile(file);
      const channels = bufferChannels(buf);
      let peak = 0;
      let sumSq = 0;
      let count = 0;
      for (const ch of channels) for (let i = 0; i < ch.length; i += 1) { peak = Math.max(peak, Math.abs(ch[i])); sumSq += ch[i] * ch[i]; count += 1; }
      const rms = count ? Math.sqrt(sumSq / count) : 0;
      return {
        meta: `${file.name} · ${buf.duration.toFixed(2)}s · peak ${peak.toFixed(3)}`,
        rows: [
          ['Property', 'Value'],
          ['Duration', `${buf.duration.toFixed(3)} seconds`],
          ['Sample rate', `${buf.sampleRate} Hz`],
          ['Channels', String(buf.numberOfChannels)],
          ['Peak amplitude', peak.toFixed(4)],
          ['RMS level', rms.toFixed(4)],
          ['Approx. loudness (dBFS RMS)', rms > 0 ? `${(20 * Math.log10(rms)).toFixed(1)} dB` : '— (silent)'],
          ['File size', `${(file.size / 1024).toFixed(1)} KB`],
          ['Declared type', file.type || 'unknown'],
        ],
      };
    } catch {
      const { video, url } = await loadVideo(file);
      try {
        const tracks = (video as HTMLVideoElement & { audioTracks?: { length: number } }).audioTracks;
        return {
          meta: `${file.name} · ${video.duration.toFixed(2)}s (audio could not be decoded here)`,
          rows: [
            ['Property', 'Value'],
            ['Duration', `${video.duration.toFixed(3)} seconds`],
            ['Video', video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : 'audio only / none'],
            ['Audio tracks', tracks ? String(tracks.length) : 'unknown in this browser'],
            ['File size', `${(file.size / 1024).toFixed(1)} KB`],
          ],
        };
      } finally { URL.revokeObjectURL(url); }
    }
  }

  if (slug === 'audio-waveform') {
    if (!file) throw new Error('Choose an audio file first.');
    const buf = await decodeAudioFile(file);
    const ch = buf.getChannelData(0);
    const width = 1200;
    const height = 240;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#051c2c';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#2251ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const step = Math.max(1, Math.floor(ch.length / width));
    for (let x = 0; x < width; x += 1) {
      let min = 1;
      let max = -1;
      for (let i = x * step; i < Math.min(ch.length, (x + 1) * step); i += 1) { min = Math.min(min, ch[i]); max = Math.max(max, ch[i]); }
      ctx.moveTo(x + 0.5, height / 2 - max * (height / 2 - 6));
      ctx.lineTo(x + 0.5, height / 2 - min * (height / 2 - 6));
    }
    ctx.stroke();
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
    return {
      meta: `Waveform of ${buf.duration.toFixed(2)}s audio rendered to PNG.`,
      downloads: [{ filename: `${stem}-waveform.png`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'audio-spectrogram') {
    if (!file) throw new Error('Choose an audio file first.');
    const buf = await decodeAudioFile(file);
    const channel = buf.getChannelData(0);
    const maxSamples = buf.sampleRate * 60;
    const usable = channel.subarray(0, Math.min(channel.length, maxSamples));
    const fftSize = 2048;
    const hop = 1024;
    const cols = Math.max(1, Math.floor((usable.length - fftSize) / hop) + 1);
    const rows = 128;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1024, cols);
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    const img = ctx.createImageData(canvas.width, rows);
    for (let c = 0; c < canvas.width; c += 1) {
      const sampleIdx = Math.floor((c / canvas.width) * cols) * hop;
      const mags = fftMagnitudes(usable.subarray(sampleIdx, sampleIdx + fftSize), fftSize);
      for (let r = 0; r < rows; r += 1) {
        // Log-scale frequency mapping: row 0 = highest frequencies shown.
        const binFloat = Math.exp(((rows - 1 - r) / rows) * Math.log(mags.length));
        const bin = Math.min(mags.length - 1, Math.max(1, Math.floor(binFloat)));
        const mag = mags[bin];
        const level = Math.max(0, Math.min(1, Math.log1p(mag * 8) / Math.log1p(300)));
        const px = (r * canvas.width + c) * 4;
        img.data[px] = Math.round(5 + level * 34);
        img.data[px + 1] = Math.round(28 + level * 81);
        img.data[px + 2] = Math.round(44 + level * 211);
        img.data[px + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
    return {
      meta: `Spectrogram of the first ${Math.min(buf.duration, 60).toFixed(1)}s (log frequency, ${fftSize}-point FFT).`,
      downloads: [{ filename: `${stem}-spectrogram.png`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'audio-speed' || slug === 'audio-tempo') {
    if (!file) throw new Error('Choose an audio file first.');
    const factor = Math.max(0.1, Math.min(4, num('factor', 1.25)));
    return renderAudio(file, (ctx, source) => { source.playbackRate.value = factor; source.connect(ctx.destination); source.start(); return source; }, (buf) => buf.length / factor, stem, slug === 'audio-speed' ? 'sped' : 'tempo', slug === 'audio-speed' ? `Played at ${factor}× speed (pitch shifts with speed).` : `Tempo ×${factor} (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).`);
  }

  if (slug === 'audio-pitch') {
    if (!file) throw new Error('Choose an audio file first.');
    const semisRaw = num('semitones', 2);
    const semis = Math.max(-24, Math.min(24, semisRaw));
    const cents = semis * 100;
    return renderAudio(file, (ctx, source) => { source.detune.value = cents; source.connect(ctx.destination); source.start(); return source; }, (buf) => buf.length, stem, 'pitch', `Pitch shifted ${semis > 0 ? '+' : ''}${semis} semitone(s) (${cents} cents), duration unchanged.`);
  }

  if (slug === 'audio-volume') {
    if (!file) throw new Error('Choose an audio file first.');
    const db = Math.max(-40, Math.min(24, num('decibels', -6)));
    const gainVal = 10 ** (db / 20);
    return renderAudio(file, (ctx, source) => { const gain = ctx.createGain(); gain.gain.value = gainVal; source.connect(gain); gain.connect(ctx.destination); source.start(); return source; }, (buf) => buf.length, stem, 'volume', `Volume ${db > 0 ? '+' : ''}${db} dB (×${gainVal.toFixed(2)}).`);
  }

  if (slug === 'audio-fade') {
    if (!file) throw new Error('Choose an audio file first.');
    const fadeIn = Math.max(0, Math.min(30, num('fadeIn', 2)));
    const fadeOut = Math.max(0, Math.min(30, num('fadeOut', 2)));
    return renderAudio(file, (ctx, source, buf) => {
      const gain = ctx.createGain();
      const dur = buf.duration;
      gain.gain.setValueAtTime(0.0001, 0);
      gain.gain.exponentialRampToValueAtTime(1, Math.max(0.05, Math.min(fadeIn, dur)));
      gain.gain.setValueAtTime(1, Math.max(0, dur - fadeOut));
      gain.gain.exponentialRampToValueAtTime(0.0001, dur);
      source.connect(gain); gain.connect(ctx.destination); source.start();
      return source;
    }, (buf) => buf.length, stem, 'fade', `Applied ${fadeIn}s fade-in and ${fadeOut}s fade-out.`);
  }

  if (slug === 'audio-joiner') {
    if (files.length < 2) throw new Error('Choose two or more audio files to join.');
    const buffers: AudioBuffer[] = [];
    for (const f of files.slice(0, 20)) buffers.push(await decodeAudioFile(f));
    const sampleRate = buffers[0].sampleRate;
    const channels = Math.max(...buffers.map((b) => b.numberOfChannels));
    const total = buffers.reduce((s, b) => s + Math.ceil((b.length * sampleRate) / b.sampleRate), 0);
    if (total * channels * 2 > MAX_WAV_BYTES) throw new Error('Joined audio would exceed the 100 MB output ceiling.');
    const joined = Array.from({ length: channels }, () => new Float32Array(total));
    let cursor = 0;
    for (const buf of buffers) {
      const len = Math.round((buf.length * sampleRate) / buf.sampleRate);
      for (let c = 0; c < channels; c += 1) {
        const src = c < buf.numberOfChannels ? buf.getChannelData(c) : null;
        if (src) {
          for (let i = 0; i < len; i += 1) joined[c][cursor + i] = src[Math.floor((i * buf.sampleRate) / sampleRate)] ?? 0;
        }
      }
      cursor += len;
    }
    const blob = encodeWavPcm16(joined, sampleRate);
    return {
      meta: `Joined ${buffers.length} file(s) into ${channels}-channel WAV (${(total / sampleRate).toFixed(2)}s).`,
      downloads: [{ filename: 'joined-audio.wav', blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'remove-silence') {
    if (!file) throw new Error('Choose an audio file first.');
    const thresholdDb = Math.max(-80, Math.min(-10, num('threshold', -45)));
    const threshold = 10 ** (thresholdDb / 20);
    const buf = await decodeAudioFile(file);
    const channels = bufferChannels(buf);
    const window = Math.max(1, Math.round(buf.sampleRate * 0.02));
    const keep: boolean[] = [];
    for (let start = 0; start < buf.length; start += window) {
      let peak = 0;
      for (const ch of channels) {
        for (let i = start; i < Math.min(buf.length, start + window); i += 1) peak = Math.max(peak, Math.abs(ch[i]));
      }
      keep.push(peak >= threshold);
    }
    // Include the window before/after each loud window to avoid clipped edges.
    const smooth = keep.map((_, i) => keep[i] || keep[i - 1] || keep[i + 1]);
    const isKept = (sample: number) => smooth[Math.floor(sample / window)] ?? false;
    const keptLengths = channels.map((ch) => {
      const out: number[] = [];
      for (let i = 0; i < ch.length; i += 1) if (isKept(i)) out.push(ch[i]);
      return Float32Array.from(out);
    });
    const blob = encodeWavPcm16(keptLengths, buf.sampleRate);
    const keptSeconds = keptLengths[0].length / buf.sampleRate;
    return {
      meta: `Removed silence below ${thresholdDb} dB: ${buf.duration.toFixed(2)}s → ${keptSeconds.toFixed(2)}s.`,
      downloads: [{ filename: `${stem}-trimmed-silence.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'extract-audio') {
    if (!file) throw new Error('Choose an audio or video file first.');
    // Audio input: clean WAV re-export. Video input: realtime audio capture.
    if (file.type.startsWith('audio/')) {
      const buf = await decodeAudioFile(file);
      const blob = encodeWavPcm16(bufferChannels(buf), buf.sampleRate);
      return { meta: `Exported ${buf.duration.toFixed(2)}s of audio as WAV.`, downloads: [{ filename: `${stem}.wav`, blob, previewKind: 'audio' }] };
    }
    const { video, url } = await loadVideo(file);
    try {
      if (video.videoWidth === 0) throw new Error('This file has no video track and could not be decoded as audio.');
      const mime = pickMime(['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']);
      const anyVideo = video as HTMLVideoElement & { captureStream?: () => MediaStream };
      const sourceStream = anyVideo.captureStream?.();
      if (!sourceStream || !sourceStream.getAudioTracks().length) throw new Error('This browser could not access the video audio track for extraction.');
      const recorder = new MediaRecorder(sourceStream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
      await seekTo(video, 0);
      recorder.start(250);
      await video.play();
      await new Promise<void>((resolve) => {
        const started = performance.now();
        const tick = () => {
          if (video.ended || (performance.now() - started) / 1000 > MAX_RECORD_SECONDS) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      });
      video.pause();
      recorder.stop();
      await stopped;
      const blob = new Blob(chunks, { type: mime ?? 'audio/webm' });
      const ext = mime?.includes('mp4') ? 'm4a' : 'webm';
      return {
        meta: `Extracted the audio track (${Math.min(video.duration, MAX_RECORD_SECONDS).toFixed(1)}s max capture).`,
        downloads: [{ filename: `${stem}-audio.${ext}`, blob, previewKind: 'audio' }],
      };
    } finally { URL.revokeObjectURL(url); }
  }

  // ---- video tools ----
  const VIDEO_SLUGS = new Set(['video-inspector', 'video-frames', 'video-thumbnails', 'video-to-gif', 'video-trim', 'video-crop', 'video-compress', 'video-resize', 'mute-video', 'video-rotate', 'video-speed', 'video-converter']);
  if (!VIDEO_SLUGS.has(slug)) return null;
  if (!file) throw new Error('Choose a video file first.');

  if (slug === 'video-inspector') {
    const { video, url } = await loadVideo(file);
    try {
      const tracks = (video as HTMLVideoElement & { audioTracks?: { length: number } }).audioTracks;
      const stream = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
      return {
        meta: `${file.name} · ${video.duration.toFixed(2)}s · ${video.videoWidth}×${video.videoHeight}`,
        rows: [
          ['Property', 'Value'],
          ['Duration', `${video.duration.toFixed(3)} seconds`],
          ['Resolution', `${video.videoWidth} × ${video.videoHeight} px`],
          ['Aspect ratio', video.videoHeight ? `${((video.videoWidth / video.videoHeight) || 0).toFixed(3)}:1` : '—'],
          ['Audio tracks', tracks ? String(tracks.length) : stream ? String(stream.getAudioTracks().length) : 'unknown'],
          ['Video tracks', stream ? String(stream.getVideoTracks().length) : '1 (assumed)'],
          ['File size', `${(file.size / 1024 / 1024).toFixed(2)} MB`],
          ['Declared type', file.type || 'unknown'],
          ['Estimated bitrate', video.duration > 0 ? `${Math.round((file.size * 8) / video.duration / 1000)} kbps (file-level estimate)` : '—'],
        ],
      };
    } finally { URL.revokeObjectURL(url); }
  }

  if (slug === 'video-frames' || slug === 'video-thumbnails') {
    const { video, url } = await loadVideo(file);
    try {
      if (!video.videoWidth) throw new Error('Selected file has no video track.');
      const count = Math.max(1, Math.min(12, Math.round(num('count', slug === 'video-frames' ? 6 : 3))));
      const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
      for (let i = 0; i < count; i += 1) {
        const t = video.duration * (count === 1 ? 0.5 : i / (count - 1)) * 0.98;
        await seekTo(video, Math.max(0, t));
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d')!.drawImage(video, 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Frame export failed.'))), 'image/png'));
        downloads.push({ filename: `${stem}-${slug === 'video-frames' ? 'frame' : 'thumb'}-${i + 1}.png`, blob, previewKind: 'img' });
      }
      return {
        meta: `Extracted ${count} ${slug === 'video-frames' ? 'frame(s)' : 'thumbnail(s)'} evenly across ${video.duration.toFixed(2)}s.`,
        downloads,
      };
    } finally { URL.revokeObjectURL(url); }
  }

  if (slug === 'video-to-gif') {
    const { video, url } = await loadVideo(file);
    try {
      if (!video.videoWidth) throw new Error('Selected file has no video track.');
      const fps = Math.max(2, Math.min(20, num('fps', 8)));
      const width = Math.max(120, Math.min(640, Math.round(num('width', 420))));
      const duration = Math.min(video.duration, Math.max(1, num('seconds', 6)));
      const height = Math.max(2, Math.round(width * (video.videoHeight / Math.max(1, video.videoWidth))));
      const frameCount = Math.min(120, Math.ceil(duration * fps));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      const frames: Uint8ClampedArray[] = [];
      for (let i = 0; i < frameCount; i += 1) {
        await seekTo(video, (i / fps) * 0.98);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(video, 0, 0, width, height);
        frames.push(ctx.getImageData(0, 0, width, height).data);
      }
      const gif = encodeGif89a(frames, width, height, Math.round(100 / fps));
      const blob = new Blob([gif], { type: 'image/gif' });
      return {
        meta: `Encoded ${frames.length} frame(s) at ${fps} fps (${width}×${height}) as animated GIF.`,
        downloads: [{ filename: `${stem}.gif`, blob, previewKind: 'img' }],
      };
    } finally { URL.revokeObjectURL(url); }
  }

  // Realtime-recorded video transforms. These play the clip once in your tab
  // (max 120s per run) and capture the result with MediaRecorder.
  const { video, url } = await loadVideo(file);
  try {
    if (!video.videoWidth) throw new Error('Selected file has no video track.');
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const drawPlain = (ctx: CanvasRenderingContext2D, v: HTMLVideoElement, w: number, h: number) => ctx.drawImage(v, 0, 0, w, h);
    let outW = vw;
    let outH = vh;
    let options: Partial<RecordOptions> = { includeAudio: true };
    let meta = '';
    if (slug === 'video-trim') {
      const start = Math.max(0, num('start', 0));
      const end = Math.min(video.duration, num('end', video.duration));
      if (end - start < 0.1) throw new Error(`Choose an end time after the start, within 0–${video.duration.toFixed(2)}s.`);
      options = { start, end, includeAudio: true };
      meta = `Trimmed ${start.toFixed(1)}s–${end.toFixed(1)}s (re-recorded in real time, max ${MAX_RECORD_SECONDS}s per run).`;
    } else if (slug === 'video-resize') {
      outW = Math.max(16, Math.min(3840, Math.round(num('width', Math.min(1280, vw)))));
      outH = Math.round((outW * vh) / Math.max(1, vw));
      meta = `Resized to ${outW}×${outH} (re-recorded in real time).`;
    } else if (slug === 'video-compress') {
      outW = Math.max(16, Math.min(3840, Math.round(num('width', 854))));
      outH = Math.round((outW * vh) / Math.max(1, vw));
      const quality = String(values.quality || 'medium');
      const bitrate = quality === 'high' ? 5_000_000 : quality === 'low' ? 600_000 : 1_500_000;
      options = { includeAudio: true, videoBitsPerSecond: bitrate };
      meta = `Compressed (${quality}, ~${(bitrate / 1_000_000).toFixed(1)} Mbps) at ${outW}×${outH} (re-recorded in real time).`;
    } else if (slug === 'mute-video') {
      options = { includeAudio: false };
      meta = 'Removed the audio track (re-recorded video only).';
    } else if (slug === 'video-speed') {
      const rate = Math.max(0.1, Math.min(4, num('factor', 1.5)));
      options = { includeAudio: true, rate };
      meta = `Played at ${rate}× speed and captured the result (audio pitch follows speed).`;
    } else if (slug === 'video-converter') {
      const format = String(values.format || 'webm');
      options = {
        includeAudio: true,
        mimeCandidates: format === 'mp4' ? ['video/mp4', 'video/webm'] : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'],
        ext: format === 'mp4' ? 'mp4' : 'webm',
      };
      meta = `Converted to ${format.toUpperCase()} (re-encoded in real time via MediaRecorder).`;
    } else if (slug === 'video-crop') {
      const inset = Math.max(0, Math.min(45, num('inset', 10))) / 100;
      outW = Math.round(vw * (1 - inset * 2));
      outH = Math.round(vh * (1 - inset * 2));
      const sx = vw * inset;
      const sy = vh * inset;
      const sw = outW;
      const sh = outH;
      const recorded = await recordFromVideo(file, {
        start: 0, includeAudio: true, width: outW, height: outH, ext: 'webm',
        transform: (ctx, v) => ctx.drawImage(v, sx, sy, sw, sh, 0, 0, outW, outH),
      });
      return {
        meta: `Center-cropped ${Math.round(inset * 100)}% from each edge → ${outW}×${outH} (re-recorded in real time).`,
        downloads: [{ filename: `${stem}-cropped.${recorded.ext}`, blob: recorded.blob, previewKind: 'video' }],
      };
    } else if (slug === 'video-rotate') {
      const degrees = [90, 180, 270].includes(Math.round(num('degrees', 90))) ? Math.round(num('degrees', 90)) : 90;
      if (degrees !== 180) { outW = vh; outH = vw; }
      const recorded = await recordFromVideo(file, {
        start: 0, includeAudio: true, width: outW, height: outH, ext: 'webm',
        transform: (ctx, v) => {
          ctx.save();
          if (degrees === 90) { ctx.translate(outW, 0); ctx.rotate(Math.PI / 2); }
          else if (degrees === 270) { ctx.translate(0, outH); ctx.rotate(-Math.PI / 2); }
          else { ctx.translate(outW, outH); ctx.rotate(Math.PI); }
          ctx.drawImage(v, 0, 0, vw, vh);
          ctx.restore();
        },
      });
      return {
        meta: `Rotated ${degrees}° (${outW}×${outH}, re-recorded in real time).`,
        downloads: [{ filename: `${stem}-rotated-${degrees}.${recorded.ext}`, blob: recorded.blob, previewKind: 'video' }],
      };
    }
    const recorded = await recordFromVideo(file, {
      width: outW,
      height: outH,
      ext: 'webm',
      ...options,
      transform: (ctx) => drawPlain(ctx, video, ctx.canvas.width, ctx.canvas.height),
    });
    const suffix = slug.replace('video-', '');
    return {
      meta,
      downloads: [{ filename: `${stem}-${suffix}.${recorded.ext}`, blob: recorded.blob, previewKind: 'video' }],
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
