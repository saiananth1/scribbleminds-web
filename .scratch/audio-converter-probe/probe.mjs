// Probe for the Audio to WAV Converter landing guide (slug: audio-converter).
//
// Browser decoding (decodeAudioData) is browser-only, so this script does NOT
// claim to reproduce it. Browser decode of compressed formats (MP3, M4A, Ogg,
// FLAC, WebM, video soundtracks) is code-derived only, from
// src/tools/suite/media-suite.ts:
//
//   decodeAudioFile: >50 MiB -> "Choose an audio/media file up to 50 MB."
//     ctx = new AudioContext(); ctx.decodeAudioData(await file.arrayBuffer())
//     on failure -> "Could not decode audio in this browser."
//   audio-converter branch:
//     channels = copy of every decoded channel (Float32Array)
//     stem = file.name.replace(/\.[^.]+$/, '') || 'audio'
//     blob = encodeWavPcm16(channels, audioBuf.sampleRate)
//     meta = `Decoded ${duration.toFixed(2)}s (${ch} ch, ${sampleRate} Hz) -> 16-bit WAV.`
//     filename = `${stem}.wav`
//   encodeWavPcm16: 44-byte RIFF/WAVE/fmt/data header, format 1 (PCM),
//     16 bits, blockAlign = channels*2, byteRate = sampleRate*blockAlign,
//     dataBytes = frames*blockAlign, samples clamped to [-1,1] then
//     negative*32768 else positive*32767 truncated to int16;
//     44 + dataBytes > 100 MiB -> "Output WAV exceeds the 100 MB browser memory ceiling."
//
// Equivalence stated here: the plain-JS WAV writer below mirrors that header
// and frame math byte-for-byte at a given (channels, sampleRate, frames), and
// the size/ceiling arithmetic uses the same formulas. It does not establish
// what sampleRate decodeAudioData presents in any particular browser (that is
// the fresh AudioContext's rate, reported in the output meta line), nor how a
// compressed source decodes. Those are left to the live Playwright test, which
// asserts only duration/channels/bits/header consistency after a real run.
//
// The script writes deterministic fixtures to
// tests/fixtures/examples/audio-converter/ and asserts the numbers the
// landing page quotes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_WAV_BYTES = 100 * 1024 * 1024;

// --- deterministic PCM WAV writer, mirroring encodeWavPcm16 -----------------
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

const fixturesDir = join(root, 'tests', 'fixtures', 'examples', 'audio-converter');
mkdirSync(fixturesDir, { recursive: true });

// Fixture A: worked example. Mono 440 Hz at half level, 2.00 s at 22,050 Hz.
const A = { sampleRate: 22050, frames: 44100, duration: 2, channels: 1, freq: 440, amplitude: 0.5 };
const aBuf = encodeMirror([tone(A.frames, A.sampleRate, A.freq, A.amplitude)], A.sampleRate);
writeFileSync(join(fixturesDir, 'tone-440hz-2s.wav'), aBuf);

// Fixture B: stereo, 1.00 s at 44,100 Hz. Left 440 Hz quarter level,
// right 880 Hz half level. Channel preservation made audible/checkable.
const B = { sampleRate: 44100, frames: 44100, duration: 1, channels: 2 };
const bBuf = encodeMirror([
  tone(B.frames, B.sampleRate, 440, 0.25),
  tone(B.frames, B.sampleRate, 880, 0.5),
], B.sampleRate);
writeFileSync(join(fixturesDir, 'tone-stereo-1s.wav'), bBuf);

// --- header/frame facts from the written bytes -------------------------------
const aHeader = parseWav(aBuf);
const bHeader = parseWav(bBuf);

// --- size arithmetic: same formulas as encodeWavPcm16 -------------------------
function wavBytes({ duration, sampleRate, channels }) {
  const frames = Math.round(duration * sampleRate);
  const dataBytes = frames * channels * 2;
  return { frames, dataBytes, total: 44 + dataBytes };
}
function mp3Bytes({ duration, kbps }) {
  // Hypothetical constant-bitrate payload only: kbps*1000 bits/s / 8 * seconds.
  // No MP3 was encoded for this probe; tags/headers are excluded.
  return Math.round((kbps * 1000) / 8 * duration);
}
function maxDuration({ sampleRate, channels }) {
  const framesMax = Math.floor((MAX_WAV_BYTES - 44) / (channels * 2));
  return { framesMax, seconds: framesMax / sampleRate };
}

const perMinute = {
  mono22050: wavBytes({ duration: 60, sampleRate: 22050, channels: 1 }),
  mono44100: wavBytes({ duration: 60, sampleRate: 44100, channels: 1 }),
  stereo44100: wavBytes({ duration: 60, sampleRate: 44100, channels: 2 }),
  stereo48000: wavBytes({ duration: 60, sampleRate: 48000, channels: 2 }),
  mp3128kbps60s: mp3Bytes({ duration: 60, kbps: 128 }),
  mp3192kbps60s: mp3Bytes({ duration: 60, kbps: 192 }),
};
perMinute.stereo44100_vs_mp3192 = perMinute.stereo44100.total / perMinute.mp3192kbps60s;
perMinute.stereo44100_vs_mp3128 = perMinute.stereo44100.total / perMinute.mp3128kbps60s;

const ceiling = {
  maxWavBytes: MAX_WAV_BYTES,
  maxAudioBytes: MAX_AUDIO_BYTES,
  mono22050: maxDuration({ sampleRate: 22050, channels: 1 }),
  stereo44100: maxDuration({ sampleRate: 44100, channels: 2 }),
  stereo48000: maxDuration({ sampleRate: 48000, channels: 2 }),
  tenMinutesStereo44100: wavBytes({ duration: 600, sampleRate: 44100, channels: 2 }),
};
ceiling.tenMinutesStereo44100.exceeds = ceiling.tenMinutesStereo44100.total > MAX_WAV_BYTES;

// --- filename stem mirror (media-suite line 273) ------------------------------
function stemOf(name) {
  return name.replace(/\.[^.]+$/, '') || 'audio';
}
const stems = Object.fromEntries(
  ['song.mp3', 'tone-440hz-2s.wav', 'archive.tar.m4a', 'noext', '.wav'].map((n) => [n, `${stemOf(n)}.wav`]),
);

// --- meta line mirror (media-suite line 290), probe-rate arithmetic -----------
const metaFor = (duration, ch, rate) => `Decoded ${duration.toFixed(2)}s (${ch} ch, ${rate} Hz) → 16-bit WAV.`;

const report = {
  fixtures: {
    'tone-440hz-2s.wav': { bytes: aBuf.length, header: aHeader, ...A },
    'tone-stereo-1s.wav': { bytes: bBuf.length, header: bHeader, ...B },
  },
  metaProbeArithmetic: {
    mono: metaFor(A.duration, A.channels, A.sampleRate),
    stereo: metaFor(B.duration, B.channels, B.sampleRate),
  },
  perMinute,
  ceiling,
  stems,
  // Sample encode edge values, code formula: clamp, negative*32768 else *32767, trunc.
  encodeEdges: {
    plusOne: Math.trunc(1 * 32767),
    minusOne: Math.trunc(-1 * 32768),
    plusHalf: Math.trunc(0.5 * 32767),
    minusHalf: Math.trunc(-0.5 * 32768),
    clampedAbove: Math.trunc(Math.min(1, 2) * 32767),
  },
};

// --- assertions ----------------------------------------------------------------
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected}`);
}
function near(actual, expected, eps, label) {
  if (Math.abs(actual - expected) > eps) throw new Error(`FAIL ${label}: got ${actual}, expected ${expected} ±${eps}`);
}

eq(aBuf.length, 88244, 'mono fixture bytes = 44 + 44100*2');
eq(aHeader.riff, 'RIFF', 'mono RIFF'); eq(aHeader.wave, 'WAVE', 'mono WAVE');
eq(aHeader.riffSize, 36 + 88200, 'mono RIFF chunk size');
eq(aHeader.fmtSize, 16, 'fmt size'); eq(aHeader.audioFormat, 1, 'PCM format tag');
eq(aHeader.channels, 1, 'mono channels'); eq(aHeader.sampleRate, 22050, 'mono rate');
eq(aHeader.byteRate, 44100, 'mono byteRate = rate*blockAlign');
eq(aHeader.blockAlign, 2, 'mono blockAlign'); eq(aHeader.bits, 16, 'bits');
eq(aHeader.dataBytes, 88200, 'mono dataBytes = frames*ch*2');
eq(aHeader.dataBytes / (aHeader.channels * 2) / aHeader.sampleRate, 2, 'mono duration 2.00s');

eq(bBuf.length, 176444, 'stereo fixture bytes = 44 + 44100*2*2');
eq(bHeader.channels, 2, 'stereo channels'); eq(bHeader.sampleRate, 44100, 'stereo rate');
eq(bHeader.byteRate, 176400, 'stereo byteRate'); eq(bHeader.blockAlign, 4, 'stereo blockAlign');
eq(bHeader.dataBytes, 176400, 'stereo dataBytes');
eq(bHeader.dataBytes / (bHeader.channels * 2) / bHeader.sampleRate, 1, 'stereo duration 1.00s');

eq(perMinute.mono22050.total, 2646044, '60s mono 22050 WAV total');
eq(perMinute.stereo44100.total, 10584044, '60s stereo 44100 WAV total');
eq(perMinute.stereo48000.total, 11520044, '60s stereo 48000 WAV total');
eq(perMinute.mp3192kbps60s, 1440000, '60s at 192 kbps payload bytes');
eq(perMinute.mp3128kbps60s, 960000, '60s at 128 kbps payload bytes');
near(perMinute.stereo44100_vs_mp3192, 7.35, 0.01, 'stereo WAV / 192kbps MP3 payload ratio');
eq(ceiling.tenMinutesStereo44100.total, 105840044, '10 min stereo 44100 total');
eq(ceiling.tenMinutesStereo44100.exceeds, true, '10 min stereo 44100 exceeds 100 MiB ceiling');
near(ceiling.stereo44100.seconds, 594.43, 0.01, 'max stereo 44100 duration under ceiling (s)');
near(ceiling.mono22050.seconds, 2377.72, 0.01, 'max mono 22050 duration under ceiling (s)');

eq(stems['song.mp3'], 'song.wav', 'mp3 stem swapped');
eq(stems['tone-440hz-2s.wav'], 'tone-440hz-2s.wav', 'wav stem keeps name');
eq(stems['archive.tar.m4a'], 'archive.tar.wav', 'only final extension stripped');
eq(stems['noext'], 'noext.wav', 'no extension appends .wav');
eq(stems['.wav'], 'audio.wav', 'empty stem falls back to audio');

eq(report.encodeEdges.plusOne, 32767, '+1 encodes to 32767');
eq(report.encodeEdges.minusOne, -32768, '-1 encodes to -32768');
eq(report.encodeEdges.plusHalf, 16383, '+0.5 truncates to 16383');
eq(report.encodeEdges.minusHalf, -16384, '-0.5 truncates to -16384');

eq(metaFor(2, 1, 22050), 'Decoded 2.00s (1 ch, 22050 Hz) → 16-bit WAV.', 'meta mirror mono');
eq(metaFor(1, 2, 44100), 'Decoded 1.00s (2 ch, 44100 Hz) → 16-bit WAV.', 'meta mirror stereo');

writeFileSync(join(here, 'probe-output.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
console.log('fixtures written to tests/fixtures/examples/audio-converter/');
console.log('all probe assertions passed');
