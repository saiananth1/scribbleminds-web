// Probe for audio-joiner landing.
// Engine in src/tools/suite/media-extras.ts uses WebAudio decodeAudioData,
// which cannot run in Node. This probe generates deterministic PCM WAV
// fixtures and mirrors the join arithmetic from lines 420-445 exactly
// (first-buffer sampleRate, max channels, ceil total vs round copy length,
// nearest-index copy, silent missing channels, no gap/crossfade),
// with decoded buffers represented by their PCM samples.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/examples/audio-joiner');
mkdirSync(fixtureDir, { recursive: true });

function writeWavMono(path, { sampleRate, seconds, freq, amp = 0.5 }) {
  const len = Math.round(sampleRate * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i += 1) {
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * freq * (i / sampleRate)) * amp * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
  return { path, sampleRate, frames: len, bytes: buf.length, seconds: len / sampleRate, freq };
}

const p1 = writeWavMono(join(fixtureDir, 'part-1-440hz.wav'), { sampleRate: 22050, seconds: 1.0, freq: 440 });
const p2 = writeWavMono(join(fixtureDir, 'part-2-880hz.wav'), { sampleRate: 22050, seconds: 1.5, freq: 880 });

// Mirror of media-extras audio-joiner branch (buffers as {sampleRate, numberOfChannels, getChannelData})
function mirrorJoin(buffers) {
  const sampleRate = buffers[0].sampleRate;
  const channels = Math.max(...buffers.map((b) => b.numberOfChannels));
  const total = buffers.reduce((s, b) => s + Math.ceil((b.length * sampleRate) / b.sampleRate), 0);
  const joined = Array.from({ length: channels }, () => new Float32Array(total));
  let cursor = 0;
  const lens = [];
  for (const buf of buffers) {
    const len = Math.round((buf.length * sampleRate) / buf.sampleRate);
    lens.push(len);
    for (let c = 0; c < channels; c += 1) {
      const src = c < buf.numberOfChannels ? buf.channels[c] : null;
      if (src) {
        for (let i = 0; i < len; i += 1) joined[c][cursor + i] = src[Math.floor((i * buf.sampleRate) / sampleRate)] ?? 0;
      }
    }
    cursor += len;
  }
  return { sampleRate, channels, total, cursor, lens, joined, meta: `Joined ${buffers.length} file(s) into ${channels}-channel WAV (${(total / sampleRate).toFixed(2)}s).`, bytes: 44 + total * channels * 2 };
}
const buf = (sampleRate, channels) => ({ sampleRate, numberOfChannels: channels.length, length: channels[0].length, channels });
const tone = (sr, sec, freq, amp = 0.5) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => Math.sin(2 * Math.PI * freq * (i / sr)) * amp);

// Scenario A: worked example, same rate mono
const a = mirrorJoin([buf(22050, [tone(22050, 1, 440)]), buf(22050, [tone(22050, 1.5, 880)])]);
// Scenario B: mono 22050 first, stereo 44100 second
const b = mirrorJoin([buf(22050, [tone(22050, 1, 440)]), buf(44100, [tone(44100, 1, 660), tone(44100, 1, 660)])]);
// Scenario C: stereo 44100 first, mono 22050 second
const c = mirrorJoin([buf(44100, [tone(44100, 1, 660), tone(44100, 1, 660)]), buf(22050, [tone(22050, 1, 440)])]);

function segStats(joined, ch, from, to) {
  let nz = 0, max = 0;
  for (let i = from; i < to; i += 1) { const v = Math.abs(joined[ch][i]); if (v !== 0) nz += 1; if (v > max) max = v; }
  return { nonZero: nz, frames: to - from, max: Number(max.toFixed(4)) };
}

console.log(JSON.stringify({
  engine: 'WebAudio decodeAudioData in media-extras.ts; cannot run in Node — PCM mirror only',
  fixtures: [p1, p2],
  scenarioA_sameRateMono: { sampleRate: a.sampleRate, channels: a.channels, totalFrames: a.total, cursor: a.cursor, lens: a.lens, duration: a.total / a.sampleRate, bytes: a.bytes, meta: a.meta, firstHalf: segStats(a.joined, 0, 0, 22050), secondHalf: segStats(a.joined, 0, 22050, 55125) },
  scenarioB_mono22050_then_stereo44100: { sampleRate: b.sampleRate, channels: b.channels, totalFrames: b.total, cursor: b.cursor, lens: b.lens, duration: b.total / b.sampleRate, bytes: b.bytes, meta: b.meta, monoSegRight: segStats(b.joined, 1, 0, 22050), stereoSegRight: segStats(b.joined, 1, 22050, 44100) },
  scenarioC_stereo44100_then_mono22050: { sampleRate: c.sampleRate, channels: c.channels, totalFrames: c.total, cursor: c.cursor, lens: c.lens, duration: c.total / c.sampleRate, bytes: c.bytes, meta: c.meta, monoSegRight: segStats(c.joined, 1, 44100, 88200), stereoSegRight: segStats(c.joined, 1, 0, 44100) },
  ceilings: { perFileBytes: 50 * 1024 * 1024, maxFilesUsed: 20, outputDataCeilingBytes: 100 * 1024 * 1024, check: 'total*channels*2 > 104857600' },
}, null, 2));
