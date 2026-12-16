// Probe for the Normalize Audio Volume landing guide (slug: normalize-audio).
//
// Code truth mirrored verbatim from src/tools/suite/media-suite.ts:
//
//   normalize-audio branch (lines 304-317):
//     peak = max |sample| across EVERY channel (one global peak, not per-channel)
//     target = 0.95
//     gain = peak > 0 ? target / peak : 1   (silent input: gain 1, passthrough, no error)
//     norm = every channel multiplied by the SAME gain (channel balance preserved)
//     blob = encodeWavPcm16(norm, audioBuf.sampleRate)
//     meta = `Normalized peak (${peak.toFixed(3)} → ${target}, ${gain.toFixed(2)}× gain).`
//     filename = `${stem}-normalized.wav`
//     where stem = file.name.replace(/\.[^.]+$/, '') || 'audio'  (line 273)
//
//   decode path (decodeAudioFile, lines 45-55), shared by this branch via line 271:
//     file.size > 50 MiB -> 'Choose an audio/media file up to 50 MB.'
//     ctx.decodeAudioData fails -> 'Could not decode audio in this browser.'
//   no-file guard (line 221-222): 'Choose a local audio or video file first.'
//   encodeWavPcm16 (lines 7-43): 44-byte RIFF/WAVE header, format 1 (PCM),
//     16 bits, blockAlign = channels*2, byteRate = sampleRate*blockAlign,
//     dataBytes = frames*blockAlign, samples clamped to [-1,1] then
//     negative*32768 else positive*32767, truncated to int16;
//     44 + dataBytes > 100 MiB -> 'Output WAV exceeds the 100 MB browser memory ceiling.'
//
// dB note: 20*log10(0.95) = -0.445527... dB. The registry description
// ('Scale audio peaks cleanly to -0.4 dB (0.95)') rounds the label to -0.4 dB;
// the coded constant is exactly 0.95, so this probe and the landing quote 0.95
// and -0.45 dB (rounded), flagging the description rounding.
//
// This script ports ONLY the gain math + WAV writer into plain JS (browser
// decodeAudioData is browser-only and is not reproduced). It asserts the gain
// rules on synthetic Float32 buffers, writes a quiet 0.25-peak sine fixture,
// and records header facts in tests/fixtures/examples/normalize-audio/cases.json.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const TARGET = 0.95;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_WAV_BYTES = 100 * 1024 * 1024;

// --- gain math, ported verbatim from the normalize-audio branch ----------------
function normalizeGain(channels) {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 1) peak = Math.max(peak, Math.abs(ch[i]));
  }
  const target = 0.95;
  const gain = peak > 0 ? target / peak : 1;
  const norm = channels.map((ch) => ch.map((v) => v * gain));
  return { peak, target, gain, norm };
}

function metaFor(peak, target, gain) {
  return `Normalized peak (${peak.toFixed(3)} → ${target}, ${gain.toFixed(2)}× gain).`;
}

function stemOf(name) {
  return name.replace(/\.[^.]+$/, '') || 'audio';
}

// --- deterministic PCM16 WAV writer, mirroring encodeWavPcm16 -----------------
function encodeMirror(channelArrays, sampleRate) {
  const numChannels = channelArrays.length;
  const length = channelArrays[0]?.length ?? 0;
  const blockAlign = numChannels * 2;
  const dataBytes = length * blockAlign;
  if (44 + dataBytes > MAX_WAV_BYTES) {
    throw new Error('Output WAV exceeds the 100 MB browser memory ceiling.');
  }
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * blockAlign, 28); buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channelArrays[ch][i] ?? 0));
      buf.writeInt16LE(Math.trunc(sample < 0 ? sample * 32768 : sample * 32767), offset);
      offset += 2;
    }
  }
  return buf;
}

function parseWav(buf) {
  return {
    riff: buf.subarray(0, 4).toString(),
    wave: buf.subarray(8, 12).toString(),
    riffSize: buf.readUInt32LE(4),
    fmtSize: buf.readUInt32LE(16),
    audioFormat: buf.readUInt16LE(20),
    channels: buf.readUInt16LE(22),
    sampleRate: buf.readUInt32LE(24),
    byteRate: buf.readUInt32LE(28),
    blockAlign: buf.readUInt16LE(32),
    bits: buf.readUInt16LE(34),
    dataBytes: buf.readUInt32LE(40),
  };
}

function tone(frames, sampleRate, freq, amplitude) {
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    out[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * amplitude;
  }
  return out;
}

function maxAbs(floats) {
  let peak = 0;
  for (const v of floats) peak = Math.max(peak, Math.abs(v));
  return peak;
}

// --- assertions ----------------------------------------------------------------
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected}`);
}
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
}

// Case 1: mono buffer peaking at 0.5 -> gain 1.9, output peak 0.95.
{
  const ch = new Float32Array([0, 0.5, -0.25, 0.1, -0.5, 0]);
  const { peak, target, gain, norm } = normalizeGain([ch]);
  eq(peak, 0.5, 'peak of 0.5 buffer');
  eq(target, 0.95, 'target constant');
  near(gain, 1.9, 1e-12, 'gain 0.95/0.5');
  near(maxAbs(norm[0]), 0.95, 1e-6, 'normalized peak 0.95');
  eq(metaFor(peak, target, gain), 'Normalized peak (0.500 → 0.95, 1.90× gain).', 'meta line for 0.5 peak');
}

// Case 2: mono buffer already at full scale 1.0 -> gain 0.95 (turns DOWN).
{
  const ch = new Float32Array([0, 1.0, -0.7, 0.3]);
  const { peak, gain, norm } = normalizeGain([ch]);
  eq(peak, 1.0, 'peak of full-scale buffer');
  near(gain, 0.95, 1e-12, 'gain 0.95/1.0');
  near(maxAbs(norm[0]), 0.95, 1e-6, 'full-scale input normalized down to 0.95');
}

// Case 3: silent buffer (peak 0) -> zero-guard: gain exactly 1, passthrough, no error.
{
  const ch = new Float32Array(100); // all zeros
  const { peak, gain, norm } = normalizeGain([ch]);
  eq(peak, 0, 'silent peak is 0');
  eq(gain, 1, 'silent guard gain is 1, not Infinity/NaN');
  eq(maxAbs(norm[0]), 0, 'silence passes through unchanged');
  eq(metaFor(peak, TARGET, gain), 'Normalized peak (0.000 → 0.95, 1.00× gain).', 'meta line for silence');
}

// Case 4: stereo per code uses ONE global peak, not per-channel gains.
// Left peaks at 0.25, right at 0.5 -> global peak 0.5 -> shared gain 1.9,
// so left lands at 0.475 and right at 0.95 (per-channel normalization would
// put both at 0.95 and change the balance — the code does not do that).
{
  const left = new Float32Array([0, 0.25, -0.125, 0]);
  const right = new Float32Array([0, -0.5, 0.25, 0]);
  const { peak, gain, norm } = normalizeGain([left, right]);
  eq(peak, 0.5, 'stereo global peak is the louder channel');
  near(gain, 1.9, 1e-12, 'stereo shared gain 0.95/0.5');
  near(maxAbs(norm[0]), 0.475, 1e-6, 'quiet channel scaled by the shared gain');
  near(maxAbs(norm[1]), 0.95, 1e-6, 'loud channel lands on 0.95');
}

// --- fixture: quiet 0.25-peak sine, 0.5 s ---------------------------------------
const fixturesDir = join(root, 'tests', 'fixtures', 'examples', 'normalize-audio');
mkdirSync(fixturesDir, { recursive: true });

const F = { sampleRate: 22050, frames: 11025, duration: 0.5, channels: 1, freq: 440, amplitude: 0.25 };
const srcFloat = tone(F.frames, F.sampleRate, F.freq, F.amplitude);
const fixturePeak = maxAbs(srcFloat);
const fixtureBuf = encodeMirror([srcFloat], F.sampleRate);
const fixtureName = 'quiet-tone-0-5s.wav';
writeFileSync(join(fixturesDir, fixtureName), fixtureBuf);

const fixtureHeader = parseWav(fixtureBuf);
eq(fixtureBuf.length, 22094, 'fixture bytes = 44 + 11025*2');
eq(fixtureHeader.riff, 'RIFF', 'fixture RIFF');
eq(fixtureHeader.wave, 'WAVE', 'fixture WAVE');
eq(fixtureHeader.riffSize, 36 + 22050, 'fixture RIFF chunk size');
eq(fixtureHeader.fmtSize, 16, 'fixture fmt size');
eq(fixtureHeader.audioFormat, 1, 'fixture PCM format tag');
eq(fixtureHeader.channels, 1, 'fixture mono');
eq(fixtureHeader.sampleRate, 22050, 'fixture rate');
eq(fixtureHeader.byteRate, 44100, 'fixture byteRate = rate*blockAlign');
eq(fixtureHeader.blockAlign, 2, 'fixture blockAlign');
eq(fixtureHeader.bits, 16, 'fixture bits');
eq(fixtureHeader.dataBytes, 22050, 'fixture dataBytes = frames*ch*2');
eq(fixtureHeader.dataBytes / (fixtureHeader.channels * 2) / fixtureHeader.sampleRate, 0.5, 'fixture duration 0.50 s');

// The probe mirror of the branch on the fixture floats (as decoded PCM would present them).
const decoded = new Float32Array(F.frames);
for (let i = 0; i < F.frames; i += 1) decoded[i] = fixtureBuf.readInt16LE(44 + i * 2) / 32768;
const mirrored = normalizeGain([decoded]);
const mirroredMeta = metaFor(mirrored.peak, mirrored.target, mirrored.gain);
eq(mirroredMeta, 'Normalized peak (0.250 → 0.95, 3.80× gain).', 'fixture meta mirror');
near(mirrored.gain, 3.8, 1e-3, 'fixture gain ≈ 3.80');
near(maxAbs(mirrored.norm[0]), 0.95, 1e-6, 'fixture normalized peak 0.95');

// Encoded peak sample of a 0.95 peak: trunc(0.95*32767) = 31128 -> 0.94995 as int16/32768.
eq(Math.trunc(0.95 * 32767), 31128, '0.95 encodes to int16 31128');
near(31128 / 32768, 0.95, 0.001, 'wave-parser peak of normalized output ≈ 0.95');

// Filename stem mirror (media-suite line 273) + error/ceiling constants.
eq(`${stemOf('quiet-tone-0-5s.wav')}-normalized.wav`, 'quiet-tone-0-5s-normalized.wav', 'output filename');
eq(`${stemOf('song.mp3')}-normalized.wav`, 'song-normalized.wav', 'mp3 stem swapped');
eq(`${stemOf('archive.tar.m4a')}-normalized.wav`, 'archive.tar-normalized.wav', 'only final extension stripped');
eq(`${stemOf('.wav')}-normalized.wav`, 'audio-normalized.wav', 'empty stem falls back to audio');

const report = {
  source: 'src/tools/suite/media-suite.ts normalize-audio branch + decodeAudioFile/encodeWavPcm16, replicated in .scratch/normalize-audio-probe/probe.mjs',
  target: TARGET,
  targetDb: 20 * Math.log10(TARGET),
  targetDbNote: '20*log10(0.95) = -0.4455 dB; registry description rounds the label to -0.4 dB, code constant is exactly 0.95',
  caps: {
    maxInputBytes: MAX_AUDIO_BYTES,
    maxWavBytes: MAX_WAV_BYTES,
    inputError: 'Choose an audio/media file up to 50 MB.',
    decodeError: 'Could not decode audio in this browser.',
    noFileError: 'Choose a local audio or video file first.',
    ceilingError: 'Output WAV exceeds the 100 MB browser memory ceiling.',
  },
  cases: [
    {
      name: 'quiet mono tone normalized up to 0.95',
      live: true,
      input: fixtureName,
      fixture: {
        bytes: fixtureBuf.length,
        header: fixtureHeader,
        frames: F.frames,
        durationSec: F.duration,
        floatPeak: +fixturePeak.toFixed(6),
        floatPeakDb: +(20 * Math.log10(fixturePeak)).toFixed(2),
      },
      expectedGain: +mirrored.gain.toFixed(6),
      expectedGainFixed2: mirrored.gain.toFixed(2),
      expectedPeakOut: 0.95,
      expectedEncodedPeakInt16: 31128,
      expectedWaveParserPeak: +(31128 / 32768).toFixed(6),
      meta: mirroredMeta,
      filename: 'quiet-tone-0-5s-normalized.wav',
    },
    {
      name: 'mono buffer peaking at 0.5 gains 1.9 to 0.95',
      live: false,
      peakIn: 0.5,
      expectedGain: 1.9,
      expectedPeakOut: 0.95,
      meta: 'Normalized peak (0.500 → 0.95, 1.90× gain).',
    },
    {
      name: 'full-scale buffer peaking at 1.0 gains 0.95 down to 0.95',
      live: false,
      peakIn: 1.0,
      expectedGain: 0.95,
      expectedPeakOut: 0.95,
    },
    {
      name: 'silent buffer takes the zero-guard gain of 1 and passes through',
      live: false,
      peakIn: 0,
      expectedGain: 1,
      expectedPeakOut: 0,
      meta: 'Normalized peak (0.000 → 0.95, 1.00× gain).',
    },
    {
      name: 'stereo shares one global gain, balance preserved',
      live: false,
      peakLeftIn: 0.25,
      peakRightIn: 0.5,
      expectedGain: 1.9,
      expectedPeakLeftOut: 0.475,
      expectedPeakRightOut: 0.95,
    },
  ],
};

writeFileSync(join(fixturesDir, 'cases.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ fixture: fixtureName, bytes: fixtureBuf.length, header: fixtureHeader, meta: mirroredMeta }, null, 2));
console.log('fixtures written to tests/fixtures/examples/normalize-audio/');
console.log('all probe assertions passed');
