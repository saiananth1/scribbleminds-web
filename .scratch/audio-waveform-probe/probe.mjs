// Probe for the Audio Waveform landing guide.
// Generates deterministic 16-bit PCM WAV fixtures and mirrors the processor's
// arithmetic (src/tools/suite/media-extras.ts, slug 'audio-waveform') in plain
// JS on the stored samples:
//   ch = channel 0 only; canvas 1200 x 240;
//   step = max(1, floor(ch.length / 1200));
//   per column x: min/max over samples [x*step, min(length, (x+1)*step)),
//   with min/max initialised to 1/-1 exactly as in the processor;
//   yTop = 120 - max*114, yBottom = 120 - min*114 (height/2 - 6 = 114).
// Equivalence note: for PCM WAV, decodeAudioData yields the stored int16
// samples as int16/32768 floats apart from possible resampling to the decoding
// context's sample rate, which preserves duration but re-groups samples into
// columns and can move a column peak slightly off the stored value. The
// amplitude quarters below are fractions of the duration, so a resampled
// buffer still puts each level in the same quarter of columns.
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = `${here}/../../tests/fixtures/examples/audio-waveform`;
const WIDTH = 1200;
const HEIGHT = 240;
const HALF = HEIGHT / 2 - 6; // 114

function writeWav(path, { sampleRate, channels, frames, signal }) {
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
      // *32768 (not 32767) so the designed peaks 0.25/0.5/0.75 land on exact
      // int16 values 8192/16384/0/24576 and read back as exact quarters.
      buffer.writeInt16LE(Math.round(v * 32768), 44 + (i * channels + ch) * 2);
    }
  }
  writeFileSync(path, buffer);
  return buffer;
}

function channelSamples(buffer, channel) {
  const channels = buffer.readUInt16LE(22);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    out[i] = buffer.readInt16LE(44 + (i * channels + channel) * 2) / 32768;
  }
  return out;
}

// Mirror of the processor column loop for one channel's samples.
function columns(samples) {
  const step = Math.max(1, Math.floor(samples.length / WIDTH));
  const cols = [];
  let empty = 0;
  for (let x = 0; x < WIDTH; x += 1) {
    let min = 1;
    let max = -1;
    let count = 0;
    for (let i = x * step; i < Math.min(samples.length, (x + 1) * step); i += 1) {
      min = Math.min(min, samples[i]);
      max = Math.max(max, samples[i]);
      count += 1;
    }
    if (count === 0) empty += 1;
    cols.push({
      x, count,
      min: Number(min.toFixed(4)), max: Number(max.toFixed(4)),
      yTop: Number((HEIGHT / 2 - max * HALF).toFixed(1)),
      yBottom: Number((HEIGHT / 2 - min * HALF).toFixed(1)),
    });
  }
  const covered = Math.min(samples.length, WIDTH * step);
  return {
    step, covered, ignoredTail: samples.length - covered, empty,
    at: (xs) => xs.map((x) => cols[x]),
    all: cols,
  };
}

function header(buffer) {
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const dataBytes = buffer.readUInt32LE(40);
  const frames = dataBytes / (channels * 2);
  return { bytes: buffer.length, channels, sampleRate, bits, frames, duration: frames / sampleRate };
}

const sine = (freq, rate, amp) => (i) => Math.sin((2 * Math.PI * freq * i) / rate) * amp;

// 1) Segments fixture: 1.20 s mono at 48,000 Hz (57,600 frames, step 48).
//    One 1,000 Hz cycle per 48-sample column, so every column in a quarter
//    reaches the quarter's amplitude exactly. Quarters switch at zero
//    crossings: 14,400 frames = phase 2*pi*300.
const segFrames = 57600;
const segAmps = [0.25, 0.5, 0, 0.75];
const segments = {
  sampleRate: 48000, channels: 1, frames: segFrames,
  signal: (i) => sine(1000, 48000, segAmps[Math.floor(i / (segFrames / 4))])(i),
};

// 2) Stereo fixture: 0.60 s at 48,000 Hz (28,800 frames, step 24).
//    2,000 Hz = one cycle per column. Left 0.25, right 0.75: the processor
//    reads channel 0 only, so the drawn peaks are the left ones.
const stereoFrames = 28800;
const stereo = {
  sampleRate: 48000, channels: 2, frames: stereoFrames,
  signal: (i, ch) => sine(2000, 48000, ch === 0 ? 0.25 : 0.75)(i),
};

// 3) Short fixture: 600 frames (0.0125 s) at 48,000 Hz, step 1.
//    Columns 600-1199 have no samples and keep the processor's initial
//    min=1 / max=-1, i.e. a line from y=234 to y=6.
const short = {
  sampleRate: 48000, channels: 1, frames: 600,
  signal: (i) => sine(1000, 48000, 0.5)(i),
};

const results = {};

// --- segments ---
{
  const buffer = writeWav(`${fixturesDir}/segments-48000.wav`, segments);
  const run = columns(channelSamples(buffer, 0));
  const quarters = segAmps.map((amp, q) => {
    const slice = run.all.slice(q * 300, q * 300 + 300);
    const mins = [...new Set(slice.map((c) => c.min))];
    const maxs = [...new Set(slice.map((c) => c.max))];
    return { quarter: q + 1, amp, columns: `${q * 300}-${q * 300 + 299}`, mins, maxs, yTop: slice[0].yTop, yBottom: slice[0].yBottom };
  });
  results['segments-48000.wav'] = {
    header: header(buffer),
    step: run.step, covered: run.covered, ignoredTail: run.ignoredTail, empty: run.empty,
    quarters,
    sampleColumns: run.at([0, 299, 300, 599, 600, 899, 900, 1199]),
  };
}

// --- stereo (channel 0 drawn; channel 1 mirrored only to show what is ignored) ---
{
  const buffer = writeWav(`${fixturesDir}/stereo-left-48000.wav`, stereo);
  const left = columns(channelSamples(buffer, 0));
  const right = columns(channelSamples(buffer, 1));
  results['stereo-left-48000.wav'] = {
    header: header(buffer),
    left: { step: left.step, covered: left.covered, ignoredTail: left.ignoredTail, empty: left.empty, sampleColumns: left.at([0, 600, 1199]) },
    rightIgnored: { sampleColumns: right.at([0, 600, 1199]) },
  };
}

// --- short ---
{
  const buffer = writeWav(`${fixturesDir}/short-600frames.wav`, short);
  const run = columns(channelSamples(buffer, 0));
  results['short-600frames.wav'] = {
    header: header(buffer),
    step: run.step, covered: run.covered, ignoredTail: run.ignoredTail, empty: run.empty,
    sampleColumns: run.at([0, 599, 600, 1199]),
  };
}

writeFileSync(`${here}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
