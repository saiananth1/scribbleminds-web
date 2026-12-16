// Probe for the Audio Inspector landing guide.
// Generates deterministic 16-bit PCM WAV fixtures and mirrors the inspector's
// arithmetic (media-extras.ts audio-inspector case) in plain JS on the stored
// samples: peak = max |sample| across all channels, RMS = sqrt(mean of squares
// pooled over every channel/sample), dBFS = 20*log10(RMS).
// Equivalence note: for PCM WAV the browser's decodeAudioData yields the stored
// samples (converted int16 -> float) apart from possible resampling to the
// decoding context's sample rate, which preserves duration/channels and only
// approximate peak/RMS. Compressed formats (mp3/ogg/m4a/flac/webm) cannot be
// decoded in Node here; WebAudio decoding is browser-only for them.
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function writeWav(path, { sampleRate, channels, seconds, signal }) {
  const frames = Math.round(sampleRate * seconds);
  const dataBytes = frames * channels * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8); buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22); buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * 2, 28);
  buffer.writeUInt16LE(channels * 2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < frames; i += 1) {
    for (let ch = 0; ch < channels; ch += 1) {
      const v = Math.max(-1, Math.min(1, signal(i, ch)));
      buffer.writeInt16LE(Math.round(v * 32767), 44 + (i * channels + ch) * 2);
    }
  }
  writeFileSync(path, buffer);
  return buffer;
}

function inspect(buffer) {
  // Mirror of the processor on stored PCM: samples are int16/32768 floats.
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  let peak = 0, sumSq = 0, count = 0;
  for (let i = 0; i < dataBytes / 2; i += 1) {
    const s = buffer.readInt16LE(44 + i * 2) / 32768;
    peak = Math.max(peak, Math.abs(s)); sumSq += s * s; count += 1;
  }
  const rms = count ? Math.sqrt(sumSq / count) : 0;
  return {
    bytes: buffer.length, channels, sampleRate, bits, frames,
    durationFromHeader: frames / sampleRate,
    rows: {
      Duration: `${(frames / sampleRate).toFixed(3)} seconds`,
      'Sample rate (header)': `${sampleRate} Hz`,
      Channels: String(channels),
      'Peak amplitude': peak.toFixed(4),
      'RMS level': rms.toFixed(4),
      'Approx. loudness (dBFS RMS)': rms > 0 ? `${(20 * Math.log10(rms)).toFixed(1)} dB` : '— (silent)',
      'File size': `${(buffer.length / 1024).toFixed(1)} KB`,
    },
    metaPeak: peak.toFixed(3),
    metaDuration: (frames / sampleRate).toFixed(2),
  };
}

const sine = (freq, rate, amp) => (i) => Math.sin((2 * Math.PI * freq * i) / rate) * amp;

const fixtures = [
  ['mono-22050-440hz.wav', { sampleRate: 22050, channels: 1, seconds: 1.0, signal: (i) => sine(440, 22050, 0.5)(i) }],
  ['stereo-44100.wav', {
    sampleRate: 44100, channels: 2, seconds: 1.5,
    signal: (i, ch) => (ch === 0 ? sine(440, 44100, 0.25)(i) : sine(880, 44100, 0.5)(i)),
  }],
  ['silent-48000.wav', { sampleRate: 48000, channels: 1, seconds: 0.5, signal: () => 0 }],
];

const results = {};
for (const [name, spec] of fixtures) {
  const buffer = writeWav(`${here}/${name}`, spec);
  results[name] = inspect(buffer);
}
writeFileSync(`${here}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
