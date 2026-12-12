import { processMediaExtras } from './media-extras';
import type { WorkbenchSuiteProcessor } from '../types';

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_WAV_BYTES = 100 * 1024 * 1024;

function encodeWavPcm16(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = channels.length;
  const length = channels[0]?.length ?? 0;
  const blockAlign = numChannels * 2;
  const dataBytes = length * blockAlign;
  if (44 + dataBytes > MAX_WAV_BYTES) {
    throw new Error('Output WAV exceeds the 100 MB browser memory ceiling.');
  }
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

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

function loadVideoMetadata(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const url = URL.createObjectURL(file);
    video.onloadeddata = () => {
      // MediaRecorder WebMs report Infinity duration until a seek past the
      // end forces the browser to compute the real duration.
      if (Number.isFinite(video.duration)) { resolve({ video, url }); return; }
      const done = () => resolve({ video, url });
      video.addEventListener('durationchange', function onChange() {
        if (Number.isFinite(video.duration)) {
          video.removeEventListener('durationchange', onChange);
          video.currentTime = 0;
          done();
        }
      });
      setTimeout(done, 3000);
      try { video.currentTime = Number.MAX_SAFE_INTEGER; } catch { done(); }
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode this media file in the current browser.'));
    };
    video.src = url;
  });
}

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], A: [697, 1633],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], B: [770, 1633],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], C: [852, 1633],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], D: [941, 1633],
};

export const processMediaSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processMediaExtras(slug, values, files);
  if (extra) return extra;
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'tone-generator') {
    const freq = Math.max(20, Math.min(20000, num('frequency', 440)));
    const duration = Math.max(0.2, Math.min(30, num('duration', 2)));
    const waveform = String(values.waveform || 'sine');
    const sr = 44100;
    const len = Math.round(sr * duration);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sr;
      const phase = (t * freq) % 1;
      const env = Math.min(1, i / 441, (len - i) / 441);
      let s = 0;
      if (waveform === 'square') s = phase < 0.5 ? 1 : -1;
      else if (waveform === 'triangle') s = 4 * Math.abs(phase - 0.5) - 1;
      else if (waveform === 'sawtooth') s = 2 * phase - 1;
      else s = Math.sin(2 * Math.PI * freq * t);
      out[i] = s * 0.45 * env;
    }
    const blob = encodeWavPcm16([out], sr);
    return {
      meta: `Synthesized ${freq} Hz ${waveform} wave (${duration}s WAV).`,
      downloads: [{ filename: `tone-${freq}hz.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'frequency-sweep') {
    const startHz = Math.max(20, Math.min(20000, num('startHz', 20)));
    const endHz = Math.max(20, Math.min(20000, num('endHz', 2000)));
    const duration = Math.max(0.5, Math.min(20, num('duration', 4)));
    const sr = 44100;
    const len = Math.round(sr * duration);
    const out = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i += 1) {
      const p = i / len;
      const f = startHz * (endHz / startHz) ** p;
      phase += (2 * Math.PI * f) / sr;
      const env = Math.min(1, i / 441, (len - i) / 441);
      out[i] = Math.sin(phase) * 0.45 * env;
    }
    const blob = encodeWavPcm16([out], sr);
    return {
      meta: `Logarithmic frequency sweep ${startHz} Hz → ${endHz} Hz (${duration}s).`,
      downloads: [{ filename: `sweep-${startHz}-${endHz}hz.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'binaural-beats') {
    const carrier = Math.max(60, Math.min(1000, num('carrier', 200)));
    const beat = Math.max(1, Math.min(40, num('beat', 10)));
    const duration = Math.max(1, Math.min(30, num('duration', 5)));
    const sr = 44100;
    const len = Math.round(sr * duration);
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sr;
      const env = Math.min(1, i / 882, (len - i) / 882);
      left[i] = Math.sin(2 * Math.PI * carrier * t) * 0.35 * env;
      right[i] = Math.sin(2 * Math.PI * (carrier + beat) * t) * 0.35 * env;
    }
    const blob = encodeWavPcm16([left, right], sr);
    return {
      meta: `Stereo binaural WAV: Left ${carrier} Hz / Right ${carrier + beat} Hz (${beat} Hz beat).`,
      downloads: [{ filename: `binaural-${beat}hz.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'dtmf-generator') {
    const digits = String(values.digits || '1234567890#*').toUpperCase().split('').filter((c) => c in DTMF_FREQS);
    if (!digits.length) throw new Error('Enter valid DTMF digits (0–9, *, #, A–D).');
    const sr = 22050;
    const toneSamples = Math.round(sr * 0.14);
    const gapSamples = Math.round(sr * 0.06);
    const total = digits.length * (toneSamples + gapSamples);
    const out = new Float32Array(total);
    digits.forEach((d, idx) => {
      const [f1, f2] = DTMF_FREQS[d];
      const base = idx * (toneSamples + gapSamples);
      for (let i = 0; i < toneSamples; i += 1) {
        const t = i / sr;
        const env = Math.min(1, i / 110, (toneSamples - i) / 110);
        out[base + i] = (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t)) * 0.25 * env;
      }
    });
    const blob = encodeWavPcm16([out], sr);
    return {
      meta: `Generated DTMF sequence for "${digits.join('')}"`,
      downloads: [{ filename: 'dtmf-sequence.wav', blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'noise-generator') {
    const kind = String(values.kind || 'pink');
    const duration = Math.max(1, Math.min(20, num('duration', 4)));
    const sr = 22050;
    const len = Math.round(sr * duration);
    const out = new Float32Array(len);
    let b0 = 0; let b1 = 0; let b2 = 0; let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        out[i] = Math.max(-1, Math.min(1, last * 2.5));
      } else if (kind === 'pink') {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.12));
      } else {
        out[i] = white * 0.25;
      }
    }
    const blob = encodeWavPcm16([out], sr);
    return {
      meta: `Generated ${duration}s of ${kind} noise (WAV).`,
      downloads: [{ filename: `${kind}-noise.wav`, blob, previewKind: 'audio' }],
    };
  }

  const file = files[0];
  if (!file) throw new Error('Choose a local audio or video file first.');

  if (slug === 'media-info') {
    const { video, url } = await loadVideoMetadata(file);
    try {
      const isVideo = video.videoWidth > 0;
      return {
        meta: `${file.name} · ${video.duration.toFixed(2)}s`,
        rows: [
          ['Property', 'Value'],
          ['Filename', file.name],
          ['Type', file.type || 'Unknown'],
          ['Size', `${(file.size / 1024).toFixed(1)} KB`],
          ['Duration', `${video.duration.toFixed(3)} seconds`],
          ['Track Kind', isVideo ? `Video (${video.videoWidth} × ${video.videoHeight} px)` : 'Audio only'],
        ],
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  if (slug === 'video-frame') {
    const timeSec = Math.max(0, num('time', 0));
    const { video, url } = await loadVideoMetadata(file);
    try {
      if (!video.videoWidth) throw new Error('Selected file has no video track.');
      if (timeSec >= video.duration) throw new Error(`Choose a timestamp below ${video.duration.toFixed(2)}s.`);
      if (Math.abs(video.currentTime - timeSec) > 0.01) {
        await new Promise<void>((resolve, reject) => {
          video.onseeked = () => resolve();
          video.onerror = () => reject(new Error('Could not seek to requested timestamp.'));
          video.currentTime = timeSec;
        });
      }
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')!.drawImage(video, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
      return {
        meta: `Captured ${canvas.width} × ${canvas.height} frame at ${timeSec.toFixed(2)}s.`,
        downloads: [{ filename: `frame-${timeSec.toFixed(2)}s.png`, blob, previewKind: 'img' }],
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const audioBuf = await decodeAudioFile(file);
  const channels = Array.from({ length: audioBuf.numberOfChannels }, (_, c) => new Float32Array(audioBuf.getChannelData(c)));
  const stem = file.name.replace(/\.[^.]+$/, '') || 'audio';

  if (slug === 'audio-trim') {
    const start = Math.max(0, Math.round(num('start', 0) * audioBuf.sampleRate));
    const end = Math.min(audioBuf.length, Math.round(num('end', audioBuf.duration) * audioBuf.sampleRate));
    if (start >= end) throw new Error(`Choose a valid range within 0–${audioBuf.duration.toFixed(2)}s.`);
    const sliced = channels.map((ch) => ch.slice(start, end));
    const blob = encodeWavPcm16(sliced, audioBuf.sampleRate);
    return {
      meta: `Trimmed to ${((end - start) / audioBuf.sampleRate).toFixed(2)}s WAV (${audioBuf.sampleRate} Hz).`,
      downloads: [{ filename: `${stem}-trimmed.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'audio-converter') {
    const blob = encodeWavPcm16(channels, audioBuf.sampleRate);
    return {
      meta: `Decoded ${audioBuf.duration.toFixed(2)}s (${audioBuf.numberOfChannels} ch, ${audioBuf.sampleRate} Hz) → 16-bit WAV.`,
      downloads: [{ filename: `${stem}.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'reverse-audio') {
    const reversed = channels.map((ch) => new Float32Array(ch).reverse());
    const blob = encodeWavPcm16(reversed, audioBuf.sampleRate);
    return {
      meta: `Reversed ${audioBuf.duration.toFixed(2)}s audio clip.`,
      downloads: [{ filename: `${stem}-reversed.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'normalize-audio') {
    let peak = 0;
    for (const ch of channels) {
      for (let i = 0; i < ch.length; i += 1) peak = Math.max(peak, Math.abs(ch[i]));
    }
    const target = 0.95;
    const gain = peak > 0 ? target / peak : 1;
    const norm = channels.map((ch) => ch.map((v) => v * gain));
    const blob = encodeWavPcm16(norm, audioBuf.sampleRate);
    return {
      meta: `Normalized peak (${peak.toFixed(3)} → ${target}, ${gain.toFixed(2)}× gain).`,
      downloads: [{ filename: `${stem}-normalized.wav`, blob, previewKind: 'audio' }],
    };
  }

  if (slug === 'stereo-to-mono') {
    const len = audioBuf.length;
    const mono = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      let sum = 0;
      for (const ch of channels) sum += ch[i];
      mono[i] = sum / channels.length;
    }
    const blob = encodeWavPcm16([mono], audioBuf.sampleRate);
    return {
      meta: `Mixed ${channels.length} channel(s) down to mono WAV.`,
      downloads: [{ filename: `${stem}-mono.wav`, blob, previewKind: 'audio' }],
    };
  }

  throw new Error(`Unknown media-suite tool: ${slug}`);
};
