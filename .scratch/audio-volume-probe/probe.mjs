// Probe for audio-volume landing guide.
// Mirrors src/tools/suite/media-extras.ts:
//  - registry: decibels initial -6, field label "Change (dB)"
//  - processor: db = clamp(num('decibels',-6), -40, 24); gainVal = 10**(db/20)
//    GainNode gain.gain.value = gainVal, output length = buf.length
//  - encodeWavPcm16: sample clamped to [-1,1], then
//    sample<0 ? sample*32768 : sample*32767 written as Int16 (truncates)
//  - renderAudio: decode via decodeAudioData, OfflineAudioContext at decoded
//    sampleRate/channels/length, WAV 44-byte header, stem from filename
//    without final extension, suffix 'volume' => <stem>-volume.wav
//    meta: `Volume ${db>0?'+':''}${db} dB (×${gainVal.toFixed(2)}).`
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixtureDir = path.join(repo, 'tests/fixtures/examples/audio-volume');
mkdirSync(fixtureDir, { recursive: true });

// --- PCM16 WAV writer (same arithmetic as encodeWavPcm16) ---
function encodeSample(s) {
  const c = Math.max(-1, Math.min(1, s));
  return Math.trunc(c < 0 ? c * 32768 : c * 32767);
}
function writeWavPcm16(samplesFloat, sampleRate, numChannels = 1) {
  // samplesFloat: interleaved per frame array of channel arrays
  const frames = samplesFloat[0].length;
  const blockAlign = numChannels * 2;
  const dataBytes = frames * blockAlign;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16, true); buf.writeUInt16LE(1, 20, true);
  buf.writeUInt16LE(numChannels, 22, true); buf.writeUInt32LE(sampleRate, 24, true);
  buf.writeUInt32LE(sampleRate * blockAlign, 28, true); buf.writeUInt16LE(blockAlign, 32, true);
  buf.writeUInt16LE(16, 34, true); buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40, true);
  let off = 44;
  for (let i = 0; i < frames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      buf.writeInt16LE(encodeSample(samplesFloat[ch][i]), off, true); off += 2;
    }
  }
  return buf;
}
function stats(floats) {
  let peak = 0, sumSq = 0;
  for (const v of floats) { peak = Math.max(peak, Math.abs(v)); sumSq += v * v; }
  const rms = floats.length ? Math.sqrt(sumSq / floats.length) : 0;
  return { peak, rms, peakDb: peak > 0 ? 20 * Math.log10(peak) : null, rmsDb: rms > 0 ? 20 * Math.log10(rms) : null };
}

// --- Fixture: mono 440 Hz sine at half full scale, 2.00 s at 22050 Hz ---
const sr = 22050, frames = 44100, amp = 0.5, freq = 440;
const srcFloat = new Float32Array(frames);
for (let i = 0; i < frames; i++) srcFloat[i] = amp * Math.sin(2 * Math.PI * freq * i / sr);
const wav = writeWavPcm16([srcFloat], sr, 1);
const fixturePath = path.join(fixtureDir, 'quiet-tone-2s.wav');
writeFileSync(fixturePath, wav);

// Decoded floats as browser would present PCM16: int / 32768 (negative side exact;
// positive side within 1 LSB). Use that decoded array as processor input.
const decoded = new Float32Array(frames);
for (let i = 0; i < frames; i++) decoded[i] = wav.readInt16LE(44 + i * 2) / 32768;

console.log('fixture', fixturePath);
console.log('bytes', wav.length, 'frames', frames, 'duration', frames / sr, 'header44+data', 44 + frames * 2);
console.log('before', stats(decoded));

function mirror(dbRaw) {
  const db = Math.max(-40, Math.min(24, dbRaw));
  const gainVal = 10 ** (db / 20);
  let clipped = 0, clippedPos = 0, clippedNeg = 0;
  const outFloat = new Float32Array(frames); // after gain, before clamp
  const clamped = new Float32Array(frames);
  const encoded = new Int16Array(frames);
  for (let i = 0; i < frames; i++) {
    const v = decoded[i] * gainVal;
    outFloat[i] = v;
    if (v > 1) { clipped++; clippedPos++; }
    if (v < -1) { clipped++; clippedNeg++; }
    clamped[i] = Math.max(-1, Math.min(1, v));
    encoded[i] = encodeSample(v);
  }
  const encFloat = Float32Array.from(encoded, (v) => v / 32768);
  return {
    dbRaw, db, gainVal, gainFixed2: gainVal.toFixed(2),
    meta: `Volume ${db > 0 ? '+' : ''}${db} dB (×${gainVal.toFixed(2)}).`,
    preClamp: stats(outFloat), clamped: stats(clamped), encoded: stats(encFloat),
    clipped, clippedPos, clippedNeg, clippedPct: (100 * clipped / frames).toFixed(2),
  };
}
for (const db of [-6, 0, 3, 6, 12, 24, 30, -50]) {
  const r = mirror(db);
  console.log(JSON.stringify({
    input: db, dbClamped: r.db, gain: r.gainVal, gain2: r.gainFixed2, meta: r.meta,
    peakBefore: +stats(decoded).peak.toFixed(6),
    peakPreClamp: +r.preClamp.peak.toFixed(6),
    peakClamped: +r.clamped.peak.toFixed(6),
    peakEncodedDecoded: +r.encoded.peak.toFixed(6),
    rmsBefore: +stats(decoded).rms.toFixed(6),
    rmsEncoded: +r.encoded.rms.toFixed(6),
    clipped: r.clipped, clippedPos: r.clippedPos, clippedNeg: r.clippedNeg, clippedPct: r.clippedPct,
  }));
}
// Max int16 magnitude in fixture (positive asymmetry)
let maxInt = 0, minInt = 0;
for (let i = 0; i < frames; i++) { const v = wav.readInt16LE(44 + i * 2); maxInt = Math.max(maxInt, v); minInt = Math.min(minInt, v); }
console.log('fixture int16 max/min', maxInt, minInt);
