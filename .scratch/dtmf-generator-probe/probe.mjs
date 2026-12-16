// Probe: mirror src/tools/suite/media-suite.ts slug === 'dtmf-generator'
// plain-JS synthesis (no OfflineAudioContext, no OscillatorNode).
// digits = String(values.digits || '1234567890#*').toUpperCase().split('')
//          .filter((c) => c in DTMF_FREQS);  empty -> throw
// sr = 22050; toneSamples = round(sr*0.14) = 3087; gapSamples = round(sr*0.06) = 1323
// total = n * (toneSamples + gapSamples) = n * 4410 samples (mono)
// per digit, local t = i/sr (phase restarts each digit):
//   env = min(1, i/110, (toneSamples-i)/110)
//   out = (sin(2π·f1·t) + sin(2π·f2·t)) * 0.25 * env     (gaps stay exact 0)
// encodeWavPcm16([out], sr): mono 16-bit PCM, 44-byte header, 22050 Hz,
// sample<0 ? sample*32768 : sample*32767 (DataView.setInt16 truncates),
// ceiling 100 MB (throw 'Output WAV exceeds the 100 MB browser memory ceiling.').

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const DTMF_FREQS = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], A: [697, 1633],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], B: [770, 1633],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], C: [852, 1633],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], D: [941, 1633],
};
const ALL_FREQS = [697, 770, 852, 941, 1209, 1336, 1477, 1633];

function cleanDigits(raw) {
  return String(raw || '1234567890#*').toUpperCase().split('').filter((c) => c in DTMF_FREQS);
}

function render(raw) {
  const digits = cleanDigits(raw);
  if (!digits.length) throw new Error('Enter valid DTMF digits (0–9, *, #, A–D).');
  const sr = 22050;
  const toneSamples = Math.round(sr * 0.14);
  const gapSamples = Math.round(sr * 0.06);
  const slot = toneSamples + gapSamples;
  const total = digits.length * slot;
  const out = new Float32Array(total);
  digits.forEach((d, idx) => {
    const [f1, f2] = DTMF_FREQS[d];
    const base = idx * slot;
    for (let i = 0; i < toneSamples; i += 1) {
      const t = i / sr;
      const env = Math.min(1, i / 110, (toneSamples - i) / 110);
      out[base + i] = (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t)) * 0.25 * env;
    }
  });
  return {
    digits: digits.join(''), sr, toneSamples, gapSamples, slot, frames: total,
    seconds: total / sr, bytes: 44 + total * 2,
    meta: `Generated DTMF sequence for "${digits.join('')}"`,
    filename: 'dtmf-sequence.wav', samples: out,
  };
}

function encodeWavPcm16(channels, sampleRate) {
  const numChannels = channels.length;
  const length = channels[0]?.length ?? 0;
  const blockAlign = numChannels * 2;
  const dataBytes = length * blockAlign;
  if (44 + dataBytes > 100 * 1024 * 1024) throw new Error('Output WAV exceeds the 100 MB browser memory ceiling.');
  const buffer = Buffer.alloc(44 + dataBytes);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i += 1) buffer[off + i] = s.charCodeAt(i); };
  writeStr(0, 'RIFF'); buffer.writeUInt32LE(36 + dataBytes, 4);
  writeStr(8, 'WAVE'); writeStr(12, 'fmt ');
  buffer.writeUInt32LE(16, 16, true); buffer.writeUInt16LE(1, 20, true);
  buffer.writeUInt16LE(numChannels, 22, true); buffer.writeUInt32LE(sampleRate, 24, true);
  buffer.writeUInt32LE(sampleRate * blockAlign, 28, true); buffer.writeUInt16LE(blockAlign, 32, true);
  buffer.writeUInt16LE(16, 34, true); writeStr(36, 'data'); buffer.writeUInt32LE(dataBytes, 40, true);
  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      buffer.writeInt16LE(Math.trunc(sample < 0 ? sample * 32768 : sample * 32767), offset, true);
      offset += 2;
    }
  }
  return buffer;
}

function stats(samples, from = 0, to = samples.length) {
  let sum = 0, peak = 0, nz = 0;
  for (let i = from; i < to; i += 1) { const v = samples[i]; sum += v * v; peak = Math.max(peak, Math.abs(v)); if (v !== 0) nz += 1; }
  return { rms: Math.sqrt(sum / Math.max(1, to - from)), peak, nonzero: nz };
}

function goertzel(samples, sr, f, start, end) {
  const w = 2 * Math.PI * f / sr; const coeff = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = start; i < end; i += 1) { s0 = samples[i] + coeff * s1 - s2; s2 = s1; s1 = s0; }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

function assert(cond, msg) { if (!cond) throw new Error(`ASSERT FAILED: ${msg}`); }

// --- frequency-set property (checked, not assumed) ---
const multiples = []; const sumDiffHits = [];
for (const a of ALL_FREQS) for (const b of ALL_FREQS) {
  if (a !== b && b % a === 0) multiples.push(`${b} is multiple of ${a}`);
  if (ALL_FREQS.includes(a + b)) sumDiffHits.push(`${a}+${b}=${a + b}`);
  if (a > b && ALL_FREQS.includes(a - b)) sumDiffHits.push(`${a}-${b}=${a - b}`);
}
console.log(JSON.stringify({ freqSet: ALL_FREQS, multiples, sumDiffHits }, null, 1));
assert(multiples.length === 0 && sumDiffHits.length === 0, 'freq-set property');

// --- cleaning / fallback / refusal cases (exactly as coded) ---
console.log(JSON.stringify({
  emptyFallsBackTo: cleanDigits('').join(''),
  filterExample: `'aB-3 x#' -> "${cleanDigits('aB-3 x#').join('')}"`,
  commaIsRemovedNotPause: `'1,2' -> "${cleanDigits('1,2').join('')}"`,
}, null, 1));
assert(cleanDigits('').join('') === '1234567890#*', 'empty fallback');
assert(cleanDigits('aB-3 x#').join('') === 'AB3#', 'filter + uppercase');
assert(cleanDigits('1,2').join('') === '12', 'comma removed');
try { render('XYZ ---'); assert(false, 'XYZ should throw'); }
catch (e) { console.log('refusal:', e.message); assert(e.message === 'Enter valid DTMF digits (0–9, *, #, A–D).', 'verbatim error'); }

// --- worked example 5#*A ---
const ex = render('5#*A');
const wav = encodeWavPcm16([ex.samples], ex.sr);
console.log(JSON.stringify({
  worked: ex.digits, sr: ex.sr, toneSamples: ex.toneSamples, gapSamples: ex.gapSamples,
  slotSamples: ex.slot, frames: ex.frames, seconds: ex.seconds, bytes: ex.bytes,
  wavBytes: wav.length, meta: ex.meta, filename: ex.filename,
}, null, 1));
assert(ex.sr === 22050 && ex.toneSamples === 3087 && ex.gapSamples === 1323 && ex.slot === 4410, 'timing samples');
assert(ex.frames === 17640 && ex.bytes === 35324 && wav.length === 35324, 'worked frames/bytes');

let prevOtherToneMin = Infinity;
ex.digits.split('').forEach((d, idx) => {
  const [f1, f2] = DTMF_FREQS[d];
  const base = idx * ex.slot;
  // steady interior: skip both 110-sample envelope ramps
  const s0 = base + 110, s1 = base + ex.toneSamples - 110;
  const p1 = goertzel(ex.samples, ex.sr, f1, s0, s1);
  const p2 = goertzel(ex.samples, ex.sr, f2, s0, s1);
  let otherMax = 0; let otherArg = 0;
  for (const f of ALL_FREQS) {
    if (f === f1 || f === f2) continue;
    const p = goertzel(ex.samples, ex.sr, f, s0, s1);
    if (p > otherMax) { otherMax = p; otherArg = f; }
  }
  const segStats = stats(ex.samples, base, base + ex.toneSamples);
  const midStats = stats(ex.samples, s0, s1);
  const gapStats = stats(ex.samples, base + ex.toneSamples, base + ex.slot);
  const ratio1 = p1 / otherMax, ratio2 = p2 / otherMax;
  prevOtherToneMin = Math.min(prevOtherToneMin, ratio1, ratio2);
  console.log(JSON.stringify({
    digit: d, index: idx, startSample: base, pair: [f1, f2],
    toneSeconds: +(ex.toneSamples / ex.sr).toFixed(4), gapSeconds: +(ex.gapSamples / ex.sr).toFixed(4),
    goertzel: { [`at${f1}`]: Math.round(p1), [`at${f2}`]: Math.round(p2), strongestOther: otherArg, otherPower: Math.round(otherMax),
      dominance1: +ratio1.toFixed(1), dominance2: +ratio2.toFixed(1) },
    toneRms: +segStats.rms.toFixed(4), tonePeak: +segStats.peak.toFixed(4),
    midRms: +midStats.rms.toFixed(4), midPeak: +midStats.peak.toFixed(4),
    gapRms: gapStats.rms, gapNonzero: gapStats.nonzero,
    firstSampleOfTone: ex.samples[base],
  }));
  assert(ratio1 > 20 && ratio2 > 20, `Goertzel dominance for ${d}`);
  assert(gapStats.rms === 0 && gapStats.nonzero === 0, `gap silence after ${d}`);
  assert(ex.samples[base] === 0, `tone ${d} starts at 0`);
});
const whole = stats(ex.samples);
console.log(JSON.stringify({ wholeFileRms: +whole.rms.toFixed(4), wholePeak: +whole.peak.toFixed(4),
  theoreticalToneMidRms: 0.25, envSamples: 110, envMs: +(110 / 22050 * 1000).toFixed(2),
  envAt55: Math.min(1, 55 / 110), envAt110: Math.min(1, 110 / 110) }));

// --- untouched defaults 1234567890#* ---
const def = render('1234567890#*');
console.log(JSON.stringify({ defaults: def.digits, frames: def.frames, seconds: def.seconds,
  bytes: def.bytes, meta: def.meta }, null, 1));
assert(def.frames === 52920 && def.seconds === 2.4 && def.bytes === 105884, 'defaults frames/bytes');

// --- 100 MB ceiling threshold (largest valid-digit count under it) ---
const perDigitBytes = ex.slot * 2;
const maxDigitsUnder = Math.floor((100 * 1024 * 1024 - 44) / perDigitBytes);
const firstOver = maxDigitsUnder + 1;
console.log(JSON.stringify({ perDigitBytes, maxDigitsUnderCeiling: maxDigitsUnder,
  bytesAtMax: 44 + maxDigitsUnder * perDigitBytes, firstOverDigitCount: firstOver,
  bytesAtFirstOver: 44 + firstOver * perDigitBytes, ceiling: 100 * 1024 * 1024 }, null, 1));
assert(44 + maxDigitsUnder * perDigitBytes <= 100 * 1024 * 1024, 'at-max under ceiling');
assert(44 + firstOver * perDigitBytes > 100 * 1024 * 1024, 'first-over exceeds ceiling');

// --- fixture for the Playwright spec (worked-example render) ---
const outDir = join(root, 'tests', 'fixtures', 'examples', 'dtmf-generator');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'dtmf-5hashstara.wav');
writeFileSync(outPath, wav);
console.log(JSON.stringify({ fixture: outPath, bytes: wav.length, meta: ex.meta, filename: ex.filename,
  minDominance: +prevOtherToneMin.toFixed(1) }));
console.log('PROBE OK');
