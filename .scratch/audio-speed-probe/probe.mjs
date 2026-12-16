// Probe for the Audio Speed landing guide (slug: audio-speed).
//
// WebAudio (OfflineAudioContext + AudioBufferSourceNode.playbackRate) is
// browser-only, so this script mirrors the exact arithmetic used by
// src/tools/suite/media-extras.ts (audio-speed branch) in plain JS:
//
//   factor = Math.max(0.1, Math.min(4, num('factor', 1.25)))
//   length = Math.max(1, Math.round(buf.length / factor))   // renderAudio
//   ctx = new OfflineAudioContext(buf.numberOfChannels, length, buf.sampleRate)
//   source.playbackRate.value = factor
//   meta = `Played at ${factor}× speed (pitch shifts with speed).`
//   filename = `${stem}-sped.wav`  (stem = name without final extension)
//
// playbackRate scales both duration and pitch by the same factor: output
// frames = input frames / factor, output pitch = input pitch * factor.
// This mirror establishes the frame-count, duration and pitch-ratio
// arithmetic only. It does NOT establish the browser's OfflineAudioContext
// resampling/interpolation quality; the Playwright spec checks the real
// rendered output (decoded duration + zero-crossing pitch) in-page.
//
// The script writes the deterministic test fixture to
// tests/fixtures/examples/audio-speed/tone-2s.wav and asserts the numbers
// the landing page quotes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const SAMPLE_RATE = 22050;
const DURATION = 2; // seconds
const FRAMES = SAMPLE_RATE * DURATION; // 44,100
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

const fixturePath = join(root, 'tests', 'fixtures', 'examples', 'audio-speed', 'tone-2s.wav');
const fixtureBytes = writeWavPcm16(fixturePath, source, SAMPLE_RATE);

// --- processor mirror --------------------------------------------------------
function numValue(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clampFactor(raw) {
  return Math.max(0.1, Math.min(4, numValue(raw, 1.25)));
}
function mirror(rawFactor) {
  const factor = clampFactor(rawFactor);
  const outFrames = Math.max(1, Math.round(FRAMES / factor));
  return {
    raw: rawFactor,
    factor,
    outFrames,
    outDuration: outFrames / SAMPLE_RATE,
    outPitchHz: FREQ * factor,
    // Probe-arithmetic byte size at the fixture rate (mono). The real output
    // rate is the decoded buffer's rate, which can differ; see landing copy.
    outBytesAtFixtureRate: 44 + outFrames * 2,
    meta: `Played at ${factor}× speed (pitch shifts with speed).`,
  };
}

const cases = {
  default125: mirror(1.25),
  half: mirror(0.5),
  double: mirror(2),
  max4: mirror(4),
  min01: mirror(0.1),
  aboveRange99: mirror(99),
  belowRange0: mirror(0),
  invalidFallback: mirror('not-a-number'),
};

const report = {
  fixture: 'tone-2s.wav',
  fixtureBytes: fixtureBytes.length,
  sampleRate: SAMPLE_RATE,
  frames: FRAMES,
  duration: DURATION,
  frequencyHz: FREQ,
  amplitude: AMPLITUDE,
  cases,
  equivalence: 'Plain-JS mirror of clamp + round(frames/factor) + pitch*factor arithmetic from media-extras.ts. Does not mirror OfflineAudioContext interpolation; browser spec verifies rendered duration and pitch.',
};

function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
  }
}
function equal(actual, expected, label) {
  if (actual !== expected) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected}`);
}

equal(fixtureBytes.length, 44 + FRAMES * 2, 'fixture byte length 88,244');
near(cases.default125.factor, 1.25, 0, 'default factor 1.25');
equal(cases.default125.outFrames, 35280, '1.25x frames 44,100/1.25=35,280');
near(cases.default125.outDuration, 1.6, 1e-12, '1.25x duration 1.60s');
near(cases.default125.outPitchHz, 550, 0, '1.25x pitch 440*1.25=550Hz');
equal(cases.default125.outBytesAtFixtureRate, 70604, '1.25x bytes at fixture rate 44+35,280*2');
equal(cases.default125.meta, 'Played at 1.25× speed (pitch shifts with speed).', 'meta verbatim at default');
near(cases.half.outDuration, 4, 0, '0.5x doubles duration to 4.00s');
near(cases.half.outPitchHz, 220, 0, '0.5x halves pitch to 220Hz');
near(cases.double.outDuration, 1, 0, '2x halves duration to 1.00s');
near(cases.double.outPitchHz, 880, 0, '2x doubles pitch to 880Hz (one octave)');
near(cases.max4.factor, 4, 0, 'factor at 4 unchanged');
near(cases.max4.outDuration, 0.5, 0, '4x duration 0.50s');
near(cases.aboveRange99.factor, 4, 0, '99 clamps to 4');
near(cases.belowRange0.factor, 0.1, 0, '0 clamps to 0.1');
near(cases.min01.outDuration, 20, 0, '0.1x duration 20.00s (10x frames)');
near(cases.min01.outPitchHz, 44, 0, '0.1x pitch 44Hz');
near(cases.invalidFallback.factor, 1.25, 0, 'non-finite factor falls back to 1.25 in num()');
equal(cases.double.meta, 'Played at 2× speed (pitch shifts with speed).', 'meta verbatim at 2x');

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log(`fixture written: ${fixturePath} (${fixtureBytes.length} bytes)`);
console.log('all probe assertions passed');
