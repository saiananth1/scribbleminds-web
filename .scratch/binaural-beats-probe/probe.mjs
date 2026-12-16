// Probe: mirror src/tools/suite/media-suite.ts slug === 'binaural-beats'
// plain-JS sine rendering (no OfflineAudioContext, no OscillatorNode).
// carrier = clamp(num('carrier',200), 60, 1000)
// beat    = clamp(num('beat',10), 1, 40)
// duration= clamp(num('duration',5), 1, 30)
// sr=44100; len=round(sr*duration)
// env = min(1, i/882, (len-i)/882)   // 882 samples = 20 ms at each end
// left[i]  = sin(2π·carrier·t)·0.35·env
// right[i] = sin(2π·(carrier+beat)·t)·0.35·env
// encodeWavPcm16([left,right], sr): 16-bit PCM, 44-byte header,
// sample<0 ? sample*32768 : sample*32767, ceiling 100 MB (throw).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function render(carrierIn, beatIn, durationIn) {
  const carrier = Math.max(60, Math.min(1000, carrierIn));
  const beat = Math.max(1, Math.min(40, beatIn));
  const duration = Math.max(1, Math.min(30, durationIn));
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
  return { carrier, beat, duration, sr, len, left, right,
    meta: `Stereo binaural WAV: Left ${carrier} Hz / Right ${carrier + beat} Hz (${beat} Hz beat).`,
    filename: `binaural-${beat}hz.wav` };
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
      // DataView.setInt16 truncates toward zero (no rounding) — mirror that.
      buffer.writeInt16LE(Math.trunc(sample < 0 ? sample * 32768 : sample * 32767), offset, true);
      offset += 2;
    }
  }
  return buffer;
}

function stats(ch, from = 0, to = ch.length) {
  let sum = 0, peak = 0;
  for (let i = from; i < to; i += 1) { sum += ch[i] * ch[i]; peak = Math.max(peak, Math.abs(ch[i])); }
  return { rms: Math.sqrt(sum / Math.max(1, to - from)), peak };
}

function goertzel(samples, sr, f, start, end) {
  const w = 2 * Math.PI * f / sr; const coeff = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = start; i < end; i += 1) { s0 = samples[i] + coeff * s1 - s2; s2 = s1; s1 = s0; }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

const cases = [
  { label: 'defaults 200/10/5', c: 200, b: 10, d: 5 },
  { label: 'worked example 220/15/3', c: 220, b: 15, d: 3 },
  { label: 'clamp high 2000/100/99', c: 2000, b: 100, d: 99 },
  { label: 'clamp low 10/0/0.2', c: 10, b: 0, d: 0.2 },
];

for (const { label, c, b, d } of cases) {
  const r = render(c, b, d);
  const wav = encodeWavPcm16([r.left, r.right], r.sr);
  const bytes = 44 + r.len * 2 * 2;
  const midFrom = Math.floor(r.sr * 1), midTo = Math.min(r.len, midFrom + r.sr);
  const ls = stats(r.left), rs = stats(r.right);
  const lm = stats(r.left, midFrom, midTo), rm = stats(r.right, midFrom, midTo);
  const peak16L = Math.round(lm.peak * 32767), peak16R = Math.round(rm.peak * 32767);
  const gL_car = goertzel(r.left, r.sr, r.carrier, midFrom, midTo);
  const gL_beat = goertzel(r.left, r.sr, r.carrier + r.beat, midFrom, midTo);
  const gR_car = goertzel(r.right, r.sr, r.carrier, midFrom, midTo);
  const gR_beat = goertzel(r.right, r.sr, r.carrier + r.beat, midFrom, midTo);
  console.log(JSON.stringify({
    label, input: { c, b, d },
    carrier: r.carrier, beat: r.beat, rightHz: r.carrier + r.beat, duration: r.duration,
    sr: r.sr, frames: r.len, bytesCalc: bytes, wavBytes: wav.length,
    meta: r.meta, filename: r.filename,
    rmsL: +ls.rms.toFixed(4), rmsR: +rs.rms.toFixed(4),
    midRmsL: +lm.rms.toFixed(4), midRmsR: +rm.rms.toFixed(4),
    midPeakFloatL: +lm.peak.toFixed(4), peak16approxL: peak16L, peak16approxR: peak16R,
    goertzel: {
      L_carrier_over_L_right: +(gL_car / Math.max(1e-9, gL_beat)).toFixed(1),
      R_right_over_R_carrier: +(gR_beat / Math.max(1e-9, gR_car)).toFixed(1),
    },
    envSamples: 882, envMs: +(882 / r.sr * 1000).toFixed(1),
    firstSampleL: r.left[0], envAt441: Math.min(1, 441 / 882), envAt882: Math.min(1, 882 / 882),
    theoreticalSineRms: +(0.35 / Math.sqrt(2)).toFixed(4),
  }, null, 1));
}

// Worked-example fixture for the Playwright spec (220/15/3s reference render).
const ex = render(220, 15, 3);
const wav = encodeWavPcm16([ex.left, ex.right], ex.sr);
const outDir = join(root, 'tests', 'fixtures', 'examples', 'binaural-beats');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'binaural-220-235-3s.wav');
writeFileSync(outPath, wav);
console.log(JSON.stringify({ fixture: outPath, bytes: wav.length, meta: ex.meta, filename: ex.filename }));
