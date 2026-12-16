// Probe for the Audio Pitch landing guide (slug: audio-pitch).
//
// WebAudio (OfflineAudioContext + AudioBufferSourceNode.detune) is
// browser-only, so this script mirrors the exact arithmetic used by
// src/tools/suite/media-extras.ts (audio-pitch branch + renderAudio):
//
//   semisRaw = num('semitones', 2)          // finite float, fallback 2
//   semis    = clamp(semisRaw, -24, 24)
//   cents    = semis * 100
//   source.detune.value = cents             // playbackRate stays 1
//   outputLength(buf) = buf.length          // fixed render length
//   new OfflineAudioContext(buf.numberOfChannels, length, buf.sampleRate)
//   source.start()                          // once, no loop set
//
// detune compounds with playbackRate to set the speed at which the buffer
// is consumed (MDN AudioBufferSourceNode.detune), i.e. the effective rate
// factor is 2^(cents/1200) = 2^(semis/12). mirrorRender() below reads the
// source at outIndex * factor (linear interpolation standing in for the
// browser resampler) and writes 0 once the read position passes the source
// end; negative shifts are still mid-source when the fixed-length render
// ends. This establishes frequency/duration equivalence, not sample-exact
// browser resampling.
//
// The script writes the deterministic fixture to
// tests/fixtures/examples/audio-pitch/tone-4s.wav and asserts the numbers
// the landing page quotes.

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
// Round-trip through int16 exactly as the fixture bytes do.
const sourceInt16 = Float32Array.from(source, (v) =>
  Math.trunc(Math.max(-1, Math.min(1, v)) * 32767) / 32768);

const fixturePath = join(root, 'tests', 'fixtures', 'examples', 'audio-pitch', 'tone-4s.wav');
const fixtureBytes = writeWavPcm16(fixturePath, source, SAMPLE_RATE);

// --- processor mirror --------------------------------------------------------
function mirrorPitch(semisRaw, src) {
  const semis = Math.max(-24, Math.min(24, semisRaw));
  const cents = semis * 100;
  const factor = 2 ** (cents / 1200); // = 2^(semis/12), playbackRate 1 * detune
  const outLength = src.length; // outputLength(buf) = buf.length
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * factor;
    if (pos >= src.length - 1) { out[i] = 0; continue; }
    const lo = Math.floor(pos);
    const frac = pos - lo;
    out[i] = src[lo] * (1 - frac) + src[lo + 1] * frac;
  }
  const sourceEndSec = src.length / factor / SAMPLE_RATE;
  return {
    semisRaw, semis, cents, factor,
    freqHz: FREQ * factor,
    outputFrames: outLength,
    outputBytes: 44 + outLength * 2, // mono 16-bit
    sourceEndSec,
    silentTailSec: Math.max(0, DURATION - sourceEndSec),
    sourceFramesInRender: Math.min(src.length, Math.round(outLength * factor)),
    sourceSecInRender: Math.min(src.length, outLength * factor) / SAMPLE_RATE,
    meta: `Pitch shifted ${semis > 0 ? '+' : ''}${semis} semitone(s) (${cents} cents), duration unchanged.`,
    samples: out,
  };
}

function estimateFreq(samples, fromSec, toSec) {
  const from = Math.floor(fromSec * SAMPLE_RATE);
  const to = Math.min(samples.length, Math.floor(toSec * SAMPLE_RATE));
  let crossings = 0;
  let prev = samples[from];
  for (let i = from + 1; i < to; i += 1) {
    if (prev < 0 && samples[i] >= 0) crossings += 1;
    prev = samples[i];
  }
  return crossings / ((to - from) / SAMPLE_RATE);
}
function peak(samples, fromSec, toSec) {
  const from = Math.max(0, Math.floor(fromSec * SAMPLE_RATE));
  const to = Math.min(samples.length, Math.floor(toSec * SAMPLE_RATE));
  let m = 0;
  for (let i = from; i < to; i += 1) m = Math.max(m, Math.abs(samples[i]));
  return m;
}
const strip = ({ samples, ...rest }) => rest;

const plus2 = mirrorPitch(2, sourceInt16);
const plus12 = mirrorPitch(12, sourceInt16);
const minus12 = mirrorPitch(-12, sourceInt16);
const minus3 = mirrorPitch(-3, sourceInt16);
const clampedHigh = mirrorPitch(30, sourceInt16);
const clampedLow = mirrorPitch(-30, sourceInt16);

const report = {
  fixture: 'tone-4s.wav',
  fixtureBytes: fixtureBytes.length,
  sampleRate: SAMPLE_RATE,
  frames: FRAMES,
  duration: DURATION,
  frequencyHz: FREQ,
  amplitude: AMPLITUDE,
  workedPlus2: {
    ...strip(plus2),
    freqWindow1_5to2_5: estimateFreq(plus2.samples, 1.5, 2.5),
    peakMiddle1_5to2_5: peak(plus2.samples, 1.5, 2.5),
    peakTail3_8to4_0: peak(plus2.samples, 3.8, 4.0),
    peakBeforeSourceEnd3_4to3_5: peak(plus2.samples, 3.4, 3.5),
  },
  octaveUpPlus12: {
    ...strip(plus12),
    freqWindow0_5to1_5: estimateFreq(plus12.samples, 0.5, 1.5),
    peakTail3_0to4_0: peak(plus12.samples, 3.0, 4.0),
  },
  octaveDownMinus12: {
    ...strip(minus12),
    freqWindow1_5to2_5: estimateFreq(minus12.samples, 1.5, 2.5),
    peakTail3_5to4_0: peak(minus12.samples, 3.5, 4.0),
  },
  minus3: { ...strip(minus3), freqWindow1_5to2_5: estimateFreq(minus3.samples, 1.5, 2.5) },
  clamps: {
    raw30: strip(clampedHigh),
    rawMinus30: strip(clampedLow),
    zeroMeta: mirrorPitch(0, sourceInt16).meta,
  },
};

// --- assertions --------------------------------------------------------------
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
  }
}
function below(actual, limit, label) {
  if (!(actual < limit)) throw new Error(`FAIL ${label}: got ${actual}, expected < ${limit}`);
}
function above(actual, limit, label) {
  if (!(actual > limit)) throw new Error(`FAIL ${label}: got ${actual}, expected > ${limit}`);
}

near(plus2.factor, 1.122462048309373, 1e-12, '+2 factor is 2^(2/12)');
near(plus2.freqHz, 493.8833012561241, 1e-6, '+2 takes 440Hz to 493.88Hz');
near(report.workedPlus2.freqWindow1_5to2_5, 493.8833012561241, 2, 'zero-crossing window recovers 493.88Hz');
above(report.workedPlus2.peakMiddle1_5to2_5, 0.4, 'middle of +2 render still sounds at probe level');
near(plus2.sourceEndSec, 3.563594871427, 1e-6, '+2 source ends at 4 / 2^(2/12) s');
near(plus2.silentTailSec, 0.436405128573, 1e-6, '+2 leaves a 0.44s silent tail in the fixed render');
near(report.workedPlus2.peakBeforeSourceEnd3_4to3_5 > 0.4 ? 1 : 0, 1, 0, 'signal present just before source end');
below(report.workedPlus2.peakTail3_8to4_0, 0.001, 'tail after source end is silent in the mirror');
near(plus2.outputFrames, FRAMES, 0, 'render length equals input length');
near(plus2.outputBytes, 176444, 0, 'mono output byte size at 22050Hz');
if (plus2.meta !== 'Pitch shifted +2 semitone(s) (200 cents), duration unchanged.') {
  throw new Error(`FAIL +2 meta verbatim: ${plus2.meta}`);
}
near(plus12.freqHz, 880, 0, '+12 doubles frequency');
near(plus12.sourceEndSec, 2, 0, '+12 source ends at 2.00s');
below(report.octaveUpPlus12.peakTail3_0to4_0, 0.001, '+12 tail is silent in the mirror');
near(minus12.freqHz, 220, 0, '-12 halves frequency');
near(minus12.sourceSecInRender, 2, 1e-9, '-12 render holds only the first 2.00s of source');
above(report.octaveDownMinus12.peakTail3_5to4_0, 0.4, '-12 source is still sounding at render end (tail truncated)');
near(minus3.freqHz, 369.994422711, 1e-6, '-3 takes 440Hz to ~370Hz');
near(report.clamps.raw30.semis, 24, 0, 'semitones clamp at +24');
near(report.clamps.raw30.freqHz, 1760, 0, '+24 quadruples frequency');
near(report.clamps.rawMinus30.semis, -24, 0, 'semitones clamp at -24');
near(report.clamps.rawMinus30.freqHz, 110, 0, '-24 quarters frequency');
if (fixtureBytes.length !== 44 + FRAMES * 2) throw new Error('FAIL fixture byte length');

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log(`fixture written: ${fixturePath} (${fixtureBytes.length} bytes)`);
console.log('all probe assertions passed');
