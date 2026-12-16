// Probe: mirror src/tools/suite/media-suite.ts slug === 'frequency-sweep'
// plain-JS rendering (no oscillator, no OfflineAudioContext).
// startHz  = clamp(num('startHz',20), 20, 20000)
// endHz    = clamp(num('endHz',2000), 20, 20000)
// duration = clamp(num('duration',4), 0.5, 20)
// sr=44100; len=round(sr*duration)
// phase=0 (JS number / float64 accumulator, exactly as coded);
// for i: p=i/len; f=startHz*(endHz/startHz)**p   <-- exponential/log interpolation
//        phase += 2*PI*f/sr; env=min(1, i/441, (len-i)/441) // 441 samples = 10 ms
//        out[i]=sin(phase)*0.45*env  (stored in Float32Array, as coded)
// encodeWavPcm16([out], sr): mono 16-bit PCM, 44-byte header,
// sample<0 ? sample*32768 : sample*32767, ceiling 100 MB (throw).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function render(startIn, endIn, durationIn) {
  const startHz = Math.max(20, Math.min(20000, startIn));
  const endHz = Math.max(20, Math.min(20000, endIn));
  const duration = Math.max(0.5, Math.min(20, durationIn));
  const sr = 44100;
  const len = Math.round(sr * duration);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const p = i / len;
    const f = startHz * (endHz / startHz) ** p;
    phase += (2 * Math.PI * f) / sr;
    const env = Math.min(1, i / 441, (len - i) / 441);
    out[i] = Math.sin(phase) * 0.45 * env;
  }
  return {
    startHz, endHz, duration, sr, len, out,
    meta: `Logarithmic frequency sweep ${startHz} Hz → ${endHz} Hz (${duration}s).`,
    filename: `sweep-${startHz}-${endHz}hz.wav`,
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
  writeStr(8, 'WAVE'); buffer.writeUInt32LE(16, 16, true); buffer.writeUInt16LE(1, 20, true);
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

function parseMono(buffer) {
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const frames = buffer.readUInt32LE(40) / (channels * 2);
  const samples = [];
  for (let i = 0; i < frames; i += 1) samples.push(buffer.readInt16LE(44 + i * 2));
  return { channels, sampleRate, bits, frames, samples };
}

function stats(samples, from = 0, to = samples.length) {
  let sum = 0, peak = 0;
  for (let i = from; i < to; i += 1) { const v = samples[i] / 32768; sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  return { rms: Math.sqrt(sum / Math.max(1, to - from)), peak, peak16: Math.round(peak * 32768) };
}

function goertzel(samples, sr, f, start, end) {
  const w = 2 * Math.PI * f / sr; const coeff = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = start; i < end; i += 1) { s0 = samples[i] + coeff * s1 - s2; s2 = s1; s1 = s0; }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

function assert(cond, msg) { if (!cond) { console.error('ASSERT FAIL:', msg); process.exitCode = 1; } }

// Windows: 0.1 s (4410 samples) centred at p = 1/6, 1/2, 5/6 of the file.
const WIN = 4410;
const CENTRE_P = [1 / 6, 1 / 2, 5 / 6];

function analyse(label, startIn, endIn, durationIn) {
  const r = render(startIn, endIn, durationIn);
  const wavBuf = encodeWavPcm16([r.out], r.sr);
  const wav = parseMono(wavBuf);
  const whole = stats(wav.samples);
  const thirds = CENTRE_P.map((p) => {
    const centre = Math.round(r.len * p);
    const from = centre - Math.floor(WIN / 2);
    const to = from + WIN;
    // Expected instantaneous frequency at the window centre sample, per code formula.
    const pc = centre / r.len;
    const fLog = r.startHz * (r.endHz / r.startHz) ** pc;
    const fLin = r.startHz + (r.endHz - r.startHz) * pc;
    const pLog = goertzel(wav.samples, r.sr, fLog, from, to);
    const pLin = goertzel(wav.samples, r.sr, fLin, from, to);
    return {
      p: +p.toFixed(4), centre, from, to,
      fLog: +fLog.toFixed(2), fLinearAlt: +fLin.toFixed(2),
      powerLog_vs_linearAlt: +(pLog / Math.max(1e-9, pLin)).toFixed(2),
      rmsWindow: +stats(wav.samples, from, to).rms.toFixed(4),
    };
  });
  // Cross-third dominance: window power at its own log freq vs other thirds' log freqs.
  const cross = thirds.map((t, idx) => {
    const from = t.from, to = t.to;
    const own = goertzel(wav.samples, r.sr, t.fLog, from, to);
    let otherMax = 0, otherF = 0;
    thirds.forEach((o, j) => {
      if (j === idx) return;
      const pw = goertzel(wav.samples, r.sr, o.fLog, from, to);
      if (pw > otherMax) { otherMax = pw; otherF = o.fLog; }
    });
    return { ownF: t.fLog, otherF, ratio: +(own / Math.max(1e-9, otherMax)).toFixed(2) };
  });
  const result = {
    label, input: { startIn, endIn, durationIn },
    startHz: r.startHz, endHz: r.endHz, duration: r.duration, sr: r.sr,
    frames: wav.frames, bytes: wavBuf.length, bytesCalc: 44 + r.len * 2,
    channels: wav.channels, bits: wav.bits,
    meta: r.meta, filename: r.filename,
    firstSample16: wav.samples[0], lastSample16: wav.samples[wav.samples.length - 1],
    envHalfAt: 'i=220 env=0.4989, i=221 env=0.5011, i=441 env=1',
    wholeRms16div32768: +whole.rms.toFixed(4), wholePeak16: Math.max(...wav.samples.map(Math.abs).filter((v, i) => i % 97 === 0)),
    theoreticalSteadyRms: +(0.45 / Math.sqrt(2)).toFixed(4),
    thirds, cross,
  };
  console.log(JSON.stringify(result, null, 1));
  return { r, wav, wavBuf, thirds, cross };
}

const worked = analyse('worked example 100->1600 Hz, 4 s', 100, 1600, 4);
analyse('defaults 20->2000 Hz, 4 s', 20, 2000, 4);
analyse('descending 1600->100 Hz, 4 s', 1600, 100, 4);
analyse('equal 440->440 Hz, 2 s (constant tone)', 440, 440, 2);
analyse('clamp high 5->99999 Hz, 99 s (renders 20->20000, 20 s)', 5, 99999, 99);

// Assertions on the worked example (the landing/spec numbers come from here).
for (const t of worked.thirds) {
  assert(t.powerLog_vs_linearAlt > 3, `third p=${t.p} log power must beat linear-alt freq ${t.fLinearAlt} Hz`);
}
for (const c of worked.cross) {
  assert(c.ratio > 3, `cross-third dominance at ${c.ownF} Hz vs ${c.otherF} Hz`);
}
assert(worked.wav.channels === 1 && worked.wav.sampleRate === 44100 && worked.wav.bits === 16, 'header mono/44100/16');
assert(worked.wav.frames === 176400 && worked.wavBuf.length === 352844, 'worked frames/bytes');
assert(worked.wav.samples[0] === 0, 'first sample exactly 0 (env 0)');
assert(Math.abs(worked.thirds[1].fLog - 400) < 1, 'mid-third log freq is 400 Hz');
assert(Math.abs(worked.thirds[1].fLinearAlt - 850) < 1, 'linear-alt mid would be 850 Hz');

// Fixture for the Playwright spec (worked-example reference render).
const outDir = join(root, 'tests', 'fixtures', 'examples', 'frequency-sweep');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'sweep-100-1600-4s.wav');
writeFileSync(outPath, worked.wavBuf);
console.log(JSON.stringify({ fixture: outPath, bytes: worked.wavBuf.length, meta: worked.r.meta, filename: worked.r.filename,
  thirds: worked.thirds.map((t) => ({ p: t.p, fLog: t.fLog, fLin: t.fLinearAlt, ratioVsLin: t.powerLog_vs_linearAlt })) }));
