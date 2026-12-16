// Probe for the Audio Trimmer landing guide (slug: audio-trim).
//
// The processor under test is src/tools/suite/media-suite.ts, slug
// 'audio-trim' (processMediaExtras has no audio-trim branch):
//
//   const start = Math.max(0, Math.round(num('start', 0) * audioBuf.sampleRate));
//   const end = Math.min(audioBuf.length, Math.round(num('end', audioBuf.duration) * audioBuf.sampleRate));
//   if (start >= end) throw new Error(`Choose a valid range within 0–${audioBuf.duration.toFixed(2)}s.`);
//   const sliced = channels.map((ch) => ch.slice(start, end));
//   const blob = encodeWavPcm16(sliced, audioBuf.sampleRate);
//   meta: `Trimmed to ${((end - start) / audioBuf.sampleRate).toFixed(2)}s WAV (${audioBuf.sampleRate} Hz).`
//   filename: `${stem}-trimmed.wav`  (stem = name minus final extension)
//
// There is no fade, envelope or zero-crossing search: kept frames are copied
// exactly as decoded. This script mirrors that arithmetic in plain JS:
// it writes a deterministic fixture, round-trips it through int16 exactly as
// the fixture bytes do, presents samples the way decodeAudioData does
// (int16 / 32768), slices, and re-encodes with the writer's own scaling
// (negative * 32768, else * 32767, truncated by the int16 write).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const SAMPLE_RATE = 22050;
const DURATION = 4; // seconds
const FRAMES = SAMPLE_RATE * DURATION; // 88,200
const AMPLITUDE = 0.5;
// Three 1 s+ segments at distinct, non-round frequencies so the kept span is
// identifiable by ear/zero-crossings after trimming: 397 Hz (0-1 s),
// 883 Hz (1-2 s), 229 Hz (2-4 s). Phase is local to each segment.
const SEGMENTS = [
  { from: 0, to: 1, freq: 397 },
  { from: 1, to: 2, freq: 883 },
  { from: 2, to: 4, freq: 229 },
];
const TRIM_START = 1.1; // seconds, worked example
const TRIM_END = 2.6;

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

const sourceFloat = new Float32Array(FRAMES);
for (const seg of SEGMENTS) {
  for (let i = Math.floor(seg.from * SAMPLE_RATE); i < Math.min(FRAMES, seg.to * SAMPLE_RATE); i += 1) {
    sourceFloat[i] = Math.sin((2 * Math.PI * seg.freq * (i - seg.from * SAMPLE_RATE)) / SAMPLE_RATE) * AMPLITUDE;
  }
}
const fixturePath = join(root, 'tests', 'fixtures', 'examples', 'audio-trim', 'tones-4s.wav');
const fixtureBytes = writeWavPcm16(fixturePath, sourceFloat, SAMPLE_RATE);

// int16 as stored, then decoded presentation (/32768), as decodeAudioData gives.
const sourceInt16 = Float32Array.from(sourceFloat, (v) => Math.trunc(Math.max(-1, Math.min(1, v)) * 32767));
const decoded = Float32Array.from(sourceInt16, (v) => v / 32768);
function encodeSample(v) {
  const s = Math.max(-1, Math.min(1, v));
  return Math.trunc(s < 0 ? s * 32768 : s * 32767);
}

// --- processor mirror --------------------------------------------------------
function numValue(values, key, fallback) {
  const v = Number(values[key]);
  return Number.isFinite(v) ? v : fallback;
}
function trimRange(values, lengthFrames, sampleRate, durationSec) {
  const start = Math.max(0, Math.round(numValue(values, 'start', 0) * sampleRate));
  const end = Math.min(lengthFrames, Math.round(numValue(values, 'end', durationSec) * sampleRate));
  if (start >= end) return { error: `Choose a valid range within 0–${durationSec.toFixed(2)}s.`, start, end };
  const sliced = decoded.slice(start, end);
  const outInt16 = Float32Array.from(sliced, encodeSample);
  return {
    start, end, frames: end - start,
    duration: (end - start) / sampleRate,
    bytes: 44 + (end - start) * 2,
    meta: `Trimmed to ${((end - start) / sampleRate).toFixed(2)}s WAV (${sampleRate} Hz).`,
    outInt16,
  };
}

const worked = trimRange({ start: TRIM_START, end: TRIM_END }, FRAMES, SAMPLE_RATE, DURATION);
const defaults = trimRange({ start: 0, end: 2 }, FRAMES, SAMPLE_RATE, DURATION);
// Round-trip oracle: encode the whole decoded source once, then slice that.
const wholeRoundTrip = Float32Array.from(decoded, encodeSample);
let sliceExact = true;
let maxDiffVsSource = 0;
for (let i = 0; i < worked.outInt16.length; i += 1) {
  if (worked.outInt16[i] !== wholeRoundTrip[worked.start + i]) sliceExact = false;
  maxDiffVsSource = Math.max(maxDiffVsSource, Math.abs(worked.outInt16[i] - sourceInt16[worked.start + i]));
}
function peak(values, from = 0, to = values.length) {
  let m = 0;
  for (let i = from; i < to; i += 1) m = Math.max(m, Math.abs(values[i]));
  return m;
}
function rms(values, from = 0, to = values.length) {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += values[i] * values[i];
  return Math.sqrt(sum / (to - from));
}
const at = (sec) => Math.floor(sec * SAMPLE_RATE);
// Zero-crossing frequency estimate on the decoded (pre-encode) samples.
function estimateHz(values, fromSec, toSec, sr) {
  const from = at(fromSec); const to = Math.min(values.length, at(toSec));
  let crossings = 0;
  for (let i = from + 1; i < to; i += 1) {
    if ((values[i - 1] < 0 && values[i] >= 0) || (values[i - 1] >= 0 && values[i] < 0)) crossings += 1;
  }
  return (crossings / 2) / ((to - from) / sr);
}
const trimmedDecoded = decoded.slice(worked.start, worked.end);

const cases = {
  workedExample: { start: TRIM_START, end: TRIM_END },
  defaults: { start: 0, end: 2 },
  negativeStart: { start: -1, end: 1.5 },
  endBeyondDuration: { start: 3.5, end: 99 },
  startEqualsEnd: { start: 1, end: 1 },
  startAfterEnd: { start: 2, end: 1 },
  startBeyondDuration: { start: 5, end: 99 },
  endZero: { start: 0, end: 0 },
  fractionalFrame: { start: 1.05, end: 2 },
};
const caseResults = {};
for (const [name, values] of Object.entries(cases)) {
  const r = trimRange(values, FRAMES, SAMPLE_RATE, DURATION);
  caseResults[name] = r.error
    ? { error: r.error, start: r.start, end: r.end }
    : { start: r.start, end: r.end, frames: r.frames, duration: r.duration, bytes: r.bytes, meta: r.meta };
}

const report = {
  fixture: 'tones-4s.wav',
  fixtureBytes: fixtureBytes.length,
  sampleRate: SAMPLE_RATE,
  frames: FRAMES,
  duration: DURATION,
  segments: SEGMENTS,
  worked: {
    trimStart: TRIM_START, trimEnd: TRIM_END,
    startFrame: worked.start, endFrame: worked.end, frames: worked.frames,
    duration: worked.duration, bytes: worked.bytes, meta: worked.meta,
    firstSampleInt16: worked.outInt16[0],
    firstSampleFloat: decoded[worked.start],
    // (assertion below reads report.worked.firstSampleFloat)
    droppedPreviousFloat: decoded[worked.start - 1],
    lastSampleFloat: decoded[worked.end - 1],
    sourcePeak16: peak(sourceInt16, worked.start, worked.end),
    roundTripPeak16: peak(worked.outInt16),
    sourceRegionRms: rms(decoded, worked.start, worked.end),
    sliceExactVsRoundTrip: sliceExact,
    maxDiffVsOriginalInt16: maxDiffVsSource,
    estimatedHzFirstWindow: estimateHz(trimmedDecoded, 0.1, 0.8, SAMPLE_RATE),
    estimatedHzSecondWindow: estimateHz(trimmedDecoded, 1.0, 1.4, SAMPLE_RATE),
  },
  defaults: { startFrame: defaults.start, endFrame: defaults.end, frames: defaults.frames, duration: defaults.duration },
  cases: caseResults,
};

// --- assertions --------------------------------------------------------------
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
}
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}
eq(fixtureBytes.length, 44 + FRAMES * 2, 'fixture byte length');
eq(worked.start, 24255, 'worked start frame = round(1.1*22050)');
eq(worked.end, 57330, 'worked end frame = round(2.6*22050)');
eq(worked.frames, 33075, 'worked frames');
near(worked.duration, 1.5, 0, 'worked duration 1.50s');
eq(worked.bytes, 66194, 'worked bytes');
eq(worked.meta, 'Trimmed to 1.50s WAV (22050 Hz).', 'worked meta');
eq(sliceExact, true, 'trimmed int16 equals round-tripped source slice exactly');
if (maxDiffVsSource > 1) throw new Error(`FAIL round-trip drift >1 unit: ${maxDiffVsSource}`);
// Hard cut: first kept sample sits well above zero, taken as-is (no fade).
if (!(Math.abs(decoded[worked.start]) > 0.4)) throw new Error(`FAIL first kept sample should be mid-waveform, got ${decoded[worked.start]}`);
near(peak(worked.outInt16), peak(sourceInt16, worked.start, worked.end), 1, 'output peak matches kept region peak within 1 unit');
near(rms(trimmedDecoded), rms(decoded, worked.start, worked.end), 1e-12, 'kept-region RMS unchanged by slice');
if (Math.abs(report.worked.estimatedHzFirstWindow - 883) > 20) throw new Error(`FAIL first window ~883Hz, got ${report.worked.estimatedHzFirstWindow}`);
if (Math.abs(report.worked.estimatedHzSecondWindow - 229) > 10) throw new Error(`FAIL second window ~229Hz, got ${report.worked.estimatedHzSecondWindow}`);
// Clamps and refusals, straight from the processor formulas.
eq(caseResults.negativeStart.start, 0, 'negative start clamps to frame 0');
eq(caseResults.endBeyondDuration.end, FRAMES, 'end past duration clamps to last frame');
eq(caseResults.startEqualsEnd.error, 'Choose a valid range within 0–4.00s.', 'start=end refused verbatim');
eq(caseResults.startAfterEnd.error, 'Choose a valid range within 0–4.00s.', 'start>end refused verbatim');
eq(caseResults.startBeyondDuration.error, 'Choose a valid range within 0–4.00s.', 'start beyond duration refused verbatim');
eq(caseResults.endZero.error, 'Choose a valid range within 0–4.00s.', 'end=0 with start=0 refused verbatim');
eq(caseResults.fractionalFrame.start, 23153, '1.05s rounds to nearest frame (23152.5 -> 23153)');
eq(defaults.frames, 44100, 'registry defaults 0-2s keep 44100 frames on this fixture');

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log(`fixture written: ${fixturePath} (${fixtureBytes.length} bytes)`);
console.log('all probe assertions passed');
