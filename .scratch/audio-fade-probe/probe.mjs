// Probe for the Audio Fade landing guide (slug: audio-fade).
//
// WebAudio (OfflineAudioContext + GainNode automation) is browser-only, so this
// script mirrors the exact gain-envelope arithmetic used by
// src/tools/suite/media-extras.ts (audio-fade branch) in plain JS:
//
//   fadeIn  = clamp(num('fadeIn', 2), 0, 30)
//   fadeOut = clamp(num('fadeOut', 2), 0, 30)
//   gain.gain.setValueAtTime(0.0001, 0)
//   gain.gain.exponentialRampToValueAtTime(1, Math.max(0.05, Math.min(fadeIn, dur)))
//   gain.gain.setValueAtTime(1, Math.max(0, dur - fadeOut))
//   gain.gain.exponentialRampToValueAtTime(0.0001, dur)
//
// For the non-overlapping worked example below the timeline resolves to three
// segments (exponential rise, unity hold, exponential fall). An exponential
// ramp in WebAudio moves at a constant rate in dB, i.e.
//   v(t) = v0 * (v1 / v0) ^ (t / T)
// which is what gainAt() computes. Output samples then go through the same
// clamp + 16-bit encode the WAV writer uses (negative * 32768, else * 32767,
// truncated by DataView.setInt16).
//
// The script writes the deterministic test fixture to
// tests/fixtures/examples/audio-fade/tone-4s.wav and asserts the endpoint and
// midpoint behaviour the landing page quotes.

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
const FADE_IN = 1; // worked example, seconds
const FADE_OUT = 1;
const FLOOR = 0.0001;

// --- deterministic PCM WAV writer (mono, 16-bit) ---------------------------
function writeWavPcm16(path, samples /* Float32Array-ish */, sampleRate) {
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

const fixturePath = join(root, 'tests', 'fixtures', 'examples', 'audio-fade', 'tone-4s.wav');
const fixtureBytes = writeWavPcm16(fixturePath, source, SAMPLE_RATE);

// --- envelope mirror --------------------------------------------------------
// Scheduling times straight from the processor code.
function schedule(fadeInRaw, fadeOutRaw, dur) {
  const fadeIn = Math.max(0, Math.min(30, fadeInRaw));
  const fadeOut = Math.max(0, Math.min(30, fadeOutRaw));
  return {
    fadeIn,
    fadeOut,
    riseEnd: Math.max(0.05, Math.min(fadeIn, dur)),
    holdStart: Math.max(0, dur - fadeOut),
    end: dur,
  };
}

// Gain for the non-overlapping case (riseEnd <= holdStart), which covers the
// worked example and every case where fadeIn + fadeOut <= duration.
function gainAt(t, sched) {
  const { riseEnd, holdStart, end } = sched;
  if (t <= 0) return FLOOR;
  if (t < riseEnd) return FLOOR * (1 / FLOOR) ** (t / riseEnd);
  if (t < holdStart) return 1;
  if (t < end) return 1 * FLOOR ** ((t - holdStart) / (end - holdStart));
  return FLOOR;
}

const sched = schedule(FADE_IN, FADE_OUT, DURATION);
const fadedInt16 = new Float32Array(FRAMES);
for (let i = 0; i < FRAMES; i += 1) {
  const v = sourceInt16[i] * gainAt(i / SAMPLE_RATE, sched);
  const clamped = Math.max(-1, Math.min(1, v));
  fadedInt16[i] = Math.trunc(clamped < 0 ? clamped * 32768 : clamped * 32767);
}

function rms(values, from = 0, to = values.length) {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += values[i] * values[i];
  return Math.sqrt(sum / (to - from));
}
function peak(values, from, to) {
  let m = 0;
  for (let i = from; i < to; i += 1) m = Math.max(m, Math.abs(values[i]));
  return m;
}
const at = (sec) => Math.floor(sec * SAMPLE_RATE);

const report = {
  fixture: 'tone-4s.wav',
  fixtureBytes: fixtureBytes.length,
  sampleRate: SAMPLE_RATE,
  frames: FRAMES,
  duration: DURATION,
  frequencyHz: FREQ,
  amplitude: AMPLITUDE,
  fadeIn: FADE_IN,
  fadeOut: FADE_OUT,
  schedule: sched,
  gain: {
    atStart: gainAt(0, sched),
    fadeInQuarter: gainAt(0.25, sched),
    fadeInHalf: gainAt(0.5, sched),
    fadeInThreeQuarter: gainAt(0.75, sched),
    atRiseEnd: gainAt(1, sched),
    middle: gainAt(2, sched),
    fadeOutQuarter: gainAt(3.25, sched),
    fadeOutHalf: gainAt(3.5, sched),
    fadeOutThreeQuarter: gainAt(3.75, sched),
    atEnd: gainAt(4, sched),
  },
  rms: {
    before: rms(sourceInt16),
    after: rms(Array.from(fadedInt16, (v) => v / 32768)),
    middleBefore: rms(sourceInt16, at(1.5), at(2.5)),
    middleAfter: rms(Array.from(fadedInt16, (v) => v / 32768), at(1.5), at(2.5)),
  },
  peaks16: {
    first100: peak(fadedInt16, 0, 100),
    middle: peak(fadedInt16, at(1.5), at(2.5)),
    last100: peak(fadedInt16, FRAMES - 100, FRAMES),
    fadeInHalfWindow: peak(fadedInt16, at(0.4), at(0.5)),
    sourcePeak: peak(sourceInt16, 0, FRAMES) * 32768,
  },
  // Edge schedules quoted in the guide's technical details (code formulas).
  edgeSchedules: {
    defaultsOn4s: schedule(2, 2, 4),
    fadeInZero: schedule(0, 1, 4),
    fadeOutZero: schedule(1, 0, 4),
    overClamp: schedule(99, -5, 4),
    fadeInLongerThanClip: schedule(30, 1, 4),
  },
};

// --- assertions (the equivalence this probe can actually establish) ---------
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
  }
}
function below(actual, limit, label) {
  if (!(actual < limit)) throw new Error(`FAIL ${label}: got ${actual}, expected < ${limit}`);
}

near(report.gain.atStart, FLOOR, 0, 'gain at t=0 is the 0.0001 floor');
near(report.gain.atEnd, FLOOR, 0, 'gain at t=duration is the 0.0001 floor');
near(report.gain.fadeInHalf, 0.01, 1e-12, 'exponential midpoint gain is 0.01, not the linear 0.5');
near(report.gain.fadeInQuarter, 0.001, 1e-12, 'quarter-fade gain is 0.001');
near(report.gain.fadeInThreeQuarter, 0.1, 1e-12, 'three-quarter gain is 0.1');
near(report.gain.middle, 1, 0, 'middle stays at unity');
near(report.gain.fadeOutHalf, 0.01, 1e-12, 'fade-out midpoint gain is 0.01');
below(report.peaks16.first100, report.peaks16.middle * 0.01, 'first 100 faded samples approach silence vs middle');
below(report.peaks16.last100, report.peaks16.middle * 0.01, 'last 100 faded samples approach silence vs middle');
below(report.peaks16.fadeInHalfWindow, report.peaks16.middle * 0.02, 'window ending at fade-in midpoint stays under 2% of middle peak');
near(report.rms.middleAfter, report.rms.middleBefore, 0.001, 'middle RMS is unchanged at unity gain');
near(report.edgeSchedules.fadeInZero.riseEnd, 0.05, 0, 'fade-in 0 still schedules a 0.05s rise end');
near(report.edgeSchedules.overClamp.fadeIn, 30, 0, 'fade-in clamps to 30');
near(report.edgeSchedules.overClamp.fadeOut, 0, 0, 'negative fade-out clamps to 0');
if (fixtureBytes.length !== 44 + FRAMES * 2) throw new Error('FAIL fixture byte length');

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log(`fixture written: ${fixturePath} (${fixtureBytes.length} bytes)`);
console.log('all probe assertions passed');
