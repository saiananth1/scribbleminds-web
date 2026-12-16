// Probe for the Audio Tempo landing guide (slug: audio-tempo).
//
// WebAudio (OfflineAudioContext + AudioBufferSourceNode.playbackRate) is
// browser-only, so this script mirrors the exact duration / pitch arithmetic
// used by src/tools/suite/media-extras.ts (audio-speed/audio-tempo branch)
// in plain JS:
//
//   factor        = clamp(num('factor', 1.25), 0.1, 4)   // non-finite -> 1.25
//   outputLength  = (buf) => buf.length / factor
//   render length = Math.max(1, Math.round(outputLength(buf)))  // in renderAudio
//   source.playbackRate.value = factor
//   filename      = `${stem}-tempo.wav`, stem = name minus final extension
//   meta          = `Tempo ×${factor} (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).`
//   WAV ceiling   = throw if 44 + framesOut * channels * 2 > 100 * 1024 * 1024
//
// Equivalence, stated honestly: a plain-JS linear-interpolation resample at
// step `factor` mirrors the *scaling* this code performs (frames / factor,
// frequencies * factor, the varispeed/playbackRate behaviour). It is NOT a
// sample-exact mirror of Chromium's OfflineAudioContext resampling/filtering,
// and byte counts here are source-rate (22,050 Hz) arithmetic: in a browser
// decodeAudioData may present the clip at the decoding context's sample rate
// (e.g. 48,000 Hz), which scales frame and byte counts by the same ratio while
// leaving durations in seconds unchanged. The live Playwright spec therefore
// asserts duration (seconds) and filename on the real output, plus a
// zero-crossing pitch estimate, rather than exact source-rate bytes.
//
// The script writes the deterministic test fixture to
// tests/fixtures/examples/audio-tempo/tone-4s.wav and asserts the duration,
// pitch, clamp and ceiling numbers the landing page quotes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const SAMPLE_RATE = 22050;
const DURATION = 4; // seconds
const FRAMES = SAMPLE_RATE * DURATION; // 88,200
const FREQ = 440;
const AMPLITUDE = 0.5;
const MAX_WAV_BYTES = 100 * 1024 * 1024;

// --- deterministic PCM WAV writer (mono, 16-bit) ---------------------------
function writeWavPcm16(path, samples, sampleRate) {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.trunc(s < 0 ? s * 32768 : s * 32767), 44 + i * 2);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  return buf;
}

const source = new Float32Array(FRAMES);
for (let i = 0; i < FRAMES; i += 1) {
  source[i] = Math.sin((2 * Math.PI * FREQ * i) / SAMPLE_RATE) * AMPLITUDE;
}
// Round-trip through int16 exactly as the fixture bytes do, then decode back
// the way decodeAudioData presents samples (/32768).
const sourceInt16 = Float32Array.from(source, (v) => Math.trunc(Math.max(-1, Math.min(1, v)) * 32767) / 32768);

const fixturePath = join(root, 'tests', 'fixtures', 'examples', 'audio-tempo', 'tone-4s.wav');
const fixtureBytes = writeWavPcm16(fixturePath, source, SAMPLE_RATE);

// --- processor mirror --------------------------------------------------------
function factorFor(raw) {
  const v = Number(raw);
  const num = Number.isFinite(v) ? v : 1.25;
  return Math.max(0.1, Math.min(4, num));
}
function outputFrames(frames, factor) {
  return Math.max(1, Math.round(frames / factor));
}
// Plain-JS playbackRate-equivalent resample: linear interpolation at step
// `factor`. Mirrors scaling (duration / factor, pitch * factor); not a
// sample-exact copy of the browser's resampler (see header).
function resample(samples, factor, framesOut) {
  const out = new Float32Array(framesOut);
  for (let i = 0; i < framesOut; i += 1) {
    const pos = i * factor;
    const lo = Math.floor(pos);
    const frac = pos - lo;
    const a = samples[lo] ?? 0;
    const b = samples[lo + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}
function estimateFreq(samples, sampleRate, fromSec, toSec) {
  const from = Math.floor(fromSec * sampleRate);
  const to = Math.min(samples.length, Math.floor(toSec * sampleRate));
  let crossings = 0;
  for (let i = from + 1; i < to; i += 1) {
    if ((samples[i - 1] < 0 && samples[i] >= 0) || (samples[i - 1] >= 0 && samples[i] < 0)) crossings += 1;
  }
  return (crossings / 2) / ((to - from) / sampleRate);
}
function rms(values) {
  let sum = 0;
  for (const v of values) sum += v * v;
  return Math.sqrt(sum / values.length);
}
function peak16(values) {
  let m = 0;
  for (const v of values) m = Math.max(m, Math.abs(Math.trunc(Math.max(-1, Math.min(1, v)) * 32767)));
  return m;
}

function caseRun(label, rawFactor) {
  const factor = factorFor(rawFactor);
  const framesOut = outputFrames(FRAMES, factor);
  const out = resample(sourceInt16, factor, framesOut);
  const dur = framesOut / SAMPLE_RATE;
  // Frequency estimate over a steady middle window (1 s or the whole clip if shorter).
  const win = dur >= 2 ? [0.5, Math.min(dur - 0.5, 1.5)] : [0, dur];
  return {
    label,
    rawFactor,
    factor,
    framesOut,
    duration: dur,
    bytesAtSourceRate: 44 + framesOut * 2,
    expectedPitchHz: FREQ * factor,
    estimatedPitchHz: estimateFreq(out, SAMPLE_RATE, win[0], win[1]),
    rms: rms(out),
    peak16: peak16(out),
    underCeiling: 44 + framesOut * 2 <= MAX_WAV_BYTES,
  };
}

const report = {
  fixture: 'tone-4s.wav',
  fixtureBytes: fixtureBytes.length,
  sampleRate: SAMPLE_RATE,
  frames: FRAMES,
  duration: DURATION,
  frequencyHz: FREQ,
  amplitude: AMPLITUDE,
  sourceRms: rms(sourceInt16),
  sourcePeak16: peak16(sourceInt16),
  cases: [
    caseRun('worked-x2', 2),
    caseRun('default-x1.25', 1.25),
    caseRun('slow-x0.5', 0.5),
    caseRun('identity-x1', 1),
    caseRun('clamp-high-10-to-4', 10),
    caseRun('clamp-low-0.05-to-0.1', 0.05),
  ],
  // Pure code-formula edges (renderAudio length): Math.round then max(1, ...).
  rounding: [
    { frames: 1000, factor: 3, framesOut: outputFrames(1000, 3) }, // 333.33 -> 333
    { frames: 3, factor: 4, framesOut: outputFrames(3, 4) }, // 0.75 -> 1
    { frames: 1, factor: 4, framesOut: outputFrames(1, 4) }, // 0.25 -> 0 -> max(1,.) = 1
  ],
  fallback: { raw: 'not-a-number', factor: factorFor('not-a-number') },
  metaTemplate: 'Tempo ×{factor} (pitch shifts too — true pitch-preserving stretch needs a phase vocoder).',
};

// --- assertions --------------------------------------------------------------
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
}
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected}`);
}
const byLabel = Object.fromEntries(report.cases.map((c) => [c.label, c]));

eq(fixtureBytes.length, 44 + FRAMES * 2, 'fixture byte length');
eq(byLabel['worked-x2'].factor, 2, 'worked factor');
eq(byLabel['worked-x2'].framesOut, 44100, 'x2 output frames at source rate');
near(byLabel['worked-x2'].duration, 2, 0, 'x2 duration is 4/2 = 2.00 s');
eq(byLabel['worked-x2'].bytesAtSourceRate, 88244, 'x2 bytes at source rate');
near(byLabel['worked-x2'].estimatedPitchHz, 880, 15, 'x2 pitch doubles 440 -> ~880 Hz');
near(byLabel['worked-x2'].rms, report.sourceRms, 0.005, 'x2 RMS preserved by resample mirror');
eq(byLabel['worked-x2'].peak16, report.sourcePeak16, 'x2 peak (16-bit units) matches source');
eq(byLabel['default-x1.25'].framesOut, 70560, 'default x1.25 frames');
near(byLabel['default-x1.25'].duration, 3.2, 0, 'default duration 4/1.25 = 3.20 s');
near(byLabel['default-x1.25'].estimatedPitchHz, 550, 15, 'default pitch 440 x1.25 = ~550 Hz');
eq(byLabel['slow-x0.5'].framesOut, 176400, 'x0.5 frames');
near(byLabel['slow-x0.5'].duration, 8, 0, 'x0.5 duration doubles to 8.00 s');
near(byLabel['slow-x0.5'].estimatedPitchHz, 220, 15, 'x0.5 pitch halves to ~220 Hz');
near(byLabel['identity-x1'].duration, 4, 0, 'x1 duration unchanged');
near(byLabel['identity-x1'].estimatedPitchHz, 440, 15, 'x1 pitch unchanged');
eq(byLabel['clamp-high-10-to-4'].factor, 4, 'factor 10 clamps to 4');
near(byLabel['clamp-high-10-to-4'].duration, 1, 0, 'clamped x4 duration 1.00 s');
near(byLabel['clamp-high-10-to-4'].estimatedPitchHz, 1760, 30, 'clamped x4 pitch ~1760 Hz');
eq(byLabel['clamp-low-0.05-to-0.1'].factor, 0.1, 'factor 0.05 clamps to 0.1');
near(byLabel['clamp-low-0.05-to-0.1'].duration, 40, 0, 'clamped x0.1 duration 40.00 s');
near(byLabel['clamp-low-0.05-to-0.1'].estimatedPitchHz, 44, 10, 'clamped x0.1 pitch ~44 Hz');
eq(report.rounding[0].framesOut, 333, 'rounding 1000/3 -> 333');
eq(report.rounding[1].framesOut, 1, 'rounding 3/4 -> 1');
eq(report.rounding[2].framesOut, 1, 'rounding floor max(1, round(1/4)) -> 1');
eq(report.fallback.factor, 1.25, 'non-finite factor falls back to 1.25');
for (const c of report.cases) {
  if (!c.underCeiling) throw new Error(`FAIL ceiling: ${c.label} bytes exceed 100 MB at source rate`);
}

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log(`fixture written: ${fixturePath} (${fixtureBytes.length} bytes)`);
console.log('all probe assertions passed');
