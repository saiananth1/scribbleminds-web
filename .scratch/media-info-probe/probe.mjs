// Probe for media-info (src/tools/suite/media-suite.ts, slug === 'media-info').
//
// Equivalence: the meta/rows construction below is copied verbatim from the
// media-info branch (media-suite.ts lines 224-242): isVideo from
// video.videoWidth > 0, meta `${file.name} · ${video.duration.toFixed(2)}s`,
// rows Property/Value, Filename, Type (file.type || 'Unknown'),
// Size `${(file.size / 1024).toFixed(1)} KB`,
// Duration `${video.duration.toFixed(3)} seconds`,
// Track Kind `Video (${video.videoWidth} × ${video.videoHeight} px)` or
// 'Audio only'. Browser File/media-element values are replaced by plain
// { name, type, size } and { duration, videoWidth, videoHeight } records
// with identical JS semantics (toFixed rounding included).
// The WAV fixture is written by hand with the same RIFF layout the suite's
// encodeWavPcm16 uses (44-byte header, PCM format 1): 8000 Hz mono 16-bit,
// 0.5 s of silence = 4000 frames, 8000 data bytes, 8044 bytes total.
// Expected element duration from header math: 4000 / 8000 = 0.5 s.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// Verbatim port of the media-info branch body (media-suite.ts:227-237).
function inspectMedia(file, video) {
  const isVideo = video.videoWidth > 0;
  return {
    meta: `${file.name} · ${video.duration.toFixed(2)}s`,
    rows: [
      ['Property', 'Value'],
      ['Filename', file.name],
      ['Type', file.type || 'Unknown'],
      ['Size', `${(file.size / 1024).toFixed(1)} KB`],
      ['Duration', `${video.duration.toFixed(3)} seconds`],
      ['Track Kind', isVideo ? `Video (${video.videoWidth} × ${video.videoHeight} px)` : 'Audio only'],
    ],
  };
}

const UNDECODABLE_ERROR = 'Could not decode this media file in the current browser.';
const NO_FILE_ERROR = 'Choose a local audio or video file first.';

const synthetic = [
  {
    name: 'worked example wav tone-0.5s.wav',
    file: { name: 'tone-0.5s.wav', type: 'audio/wav', size: 8044 },
    video: { duration: 0.5, videoWidth: 0, videoHeight: 0 },
    expectMeta: 'tone-0.5s.wav · 0.50s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'tone-0.5s.wav'],
      ['Type', 'audio/wav'],
      ['Size', '7.9 KB'],
      ['Duration', '0.500 seconds'],
      ['Track Kind', 'Audio only'],
    ],
  },
  {
    name: 'zero duration audio',
    file: { name: 'empty-tone.wav', type: 'audio/wav', size: 44 },
    video: { duration: 0, videoWidth: 0, videoHeight: 0 },
    expectMeta: 'empty-tone.wav · 0.00s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'empty-tone.wav'],
      ['Type', 'audio/wav'],
      ['Size', '0.0 KB'],
      ['Duration', '0.000 seconds'],
      ['Track Kind', 'Audio only'],
    ],
  },
  {
    name: 'video 65.4 seconds 1920x1080',
    file: { name: 'clip.mp4', type: 'video/mp4', size: 1048576 },
    video: { duration: 65.4, videoWidth: 1920, videoHeight: 1080 },
    expectMeta: 'clip.mp4 · 65.40s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'clip.mp4'],
      ['Type', 'video/mp4'],
      ['Size', '1024.0 KB'],
      ['Duration', '65.400 seconds'],
      ['Track Kind', 'Video (1920 × 1080 px)'],
    ],
  },
  {
    name: 'long video over one hour stays raw seconds',
    file: { name: 'long-recording.mp4', type: 'video/mp4', size: 52428800 },
    video: { duration: 3723.456, videoWidth: 3840, videoHeight: 2160 },
    expectMeta: 'long-recording.mp4 · 3723.46s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'long-recording.mp4'],
      ['Type', 'video/mp4'],
      ['Size', '51200.0 KB'],
      ['Duration', '3723.456 seconds'],
      ['Track Kind', 'Video (3840 × 2160 px)'],
    ],
  },
  {
    name: 'no declared type and zero size',
    file: { name: 'mystery', type: '', size: 0 },
    video: { duration: 0.4999, videoWidth: 0, videoHeight: 0 },
    expectMeta: 'mystery · 0.50s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'mystery'],
      ['Type', 'Unknown'],
      ['Size', '0.0 KB'],
      ['Duration', '0.500 seconds'],
      ['Track Kind', 'Audio only'],
    ],
  },
  {
    name: 'rounding 65.4567 seconds',
    file: { name: 'round.mp3', type: 'audio/mpeg', size: 1536 },
    video: { duration: 65.4567, videoWidth: 0, videoHeight: 0 },
    expectMeta: 'round.mp3 · 65.46s',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'round.mp3'],
      ['Type', 'audio/mpeg'],
      ['Size', '1.5 KB'],
      ['Duration', '65.457 seconds'],
      ['Track Kind', 'Audio only'],
    ],
  },
  {
    name: 'infinity duration after the 3s fallback',
    file: { name: 'screen-recording.webm', type: 'video/webm', size: 2097152 },
    video: { duration: Infinity, videoWidth: 1280, videoHeight: 720 },
    expectMeta: 'screen-recording.webm · Infinitys',
    expectRows: [
      ['Property', 'Value'],
      ['Filename', 'screen-recording.webm'],
      ['Type', 'video/webm'],
      ['Size', '2048.0 KB'],
      ['Duration', 'Infinity seconds'],
      ['Track Kind', 'Video (1280 × 720 px)'],
    ],
  },
];

const cases = synthetic.map((entry) => {
  const out = inspectMedia(entry.file, entry.video);
  assert.equal(out.meta, entry.expectMeta, `${entry.name} meta`);
  assert.deepEqual(out.rows, entry.expectRows, `${entry.name} rows`);
  console.log(`OK ${entry.name}`);
  console.log(`  meta: ${out.meta}`);
  for (const row of out.rows) console.log(`  ${row[0]} = ${row[1]}`);
  return {
    name: entry.name,
    file: entry.file,
    video: entry.video.duration === Infinity ? 'Infinity' : entry.video,
    meta: out.meta,
    rows: out.rows,
  };
});

// --- Hand-built WAV fixture: 8000 Hz mono 16-bit PCM, 0.5 s silence. ---
const sampleRate = 8000;
const channels = 1;
const bits = 16;
const frames = 4000; // 0.5 s * 8000 Hz
const blockAlign = channels * 2;
const dataBytes = frames * blockAlign;
const buffer = new ArrayBuffer(44 + dataBytes);
const view = new DataView(buffer);
const writeStr = (off, s) => {
  for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
};
writeStr(0, 'RIFF');
view.setUint32(4, 36 + dataBytes, true);
writeStr(8, 'WAVE');
writeStr(12, 'fmt ');
view.setUint32(16, 16, true);
view.setUint16(20, 1, true);
view.setUint16(22, channels, true);
view.setUint32(24, sampleRate, true);
view.setUint32(28, sampleRate * blockAlign, true);
view.setUint16(32, blockAlign, true);
view.setUint16(34, bits, true);
writeStr(36, 'data');
view.setUint32(40, dataBytes, true);
// Samples stay 0 (silence) across all 4000 frames.

const bytes = Buffer.from(buffer);
assert.equal(bytes.length, 8044);
assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
assert.equal(bytes.subarray(8, 12).toString(), 'WAVE');
assert.equal(bytes.readUInt32LE(4), 8036);
assert.equal(bytes.readUInt16LE(20), 1);
assert.equal(bytes.readUInt16LE(22), 1);
assert.equal(bytes.readUInt32LE(24), 8000);
assert.equal(bytes.readUInt32LE(28), 16000);
assert.equal(bytes.readUInt16LE(32), 2);
assert.equal(bytes.readUInt16LE(34), 16);
assert.equal(bytes.readUInt32LE(40), 8000);
assert.ok(bytes.subarray(44).every((b) => b === 0), 'fixture is silence');
const expectedDuration = frames / sampleRate;
assert.equal(expectedDuration, 0.5);
console.log(`OK wav fixture: 8044 bytes, ${frames} frames @ ${sampleRate} Hz = ${expectedDuration}s`);

const scratchDir = path.dirname(fileURLToPath(import.meta.url));
const fixDir = path.join(scratchDir, '..', '..', 'tests', 'fixtures', 'examples', 'media-info');
writeFileSync(path.join(fixDir, 'tone-0.5s.wav'), bytes);

const book = {
  tool: 'media-info',
  generatedBy: '.scratch/media-info-probe/probe.mjs porting src/tools/suite/media-suite.ts media-info branch (lines 224-242) verbatim, plus loadVideoMetadata (lines 57-84) error/timeout strings',
  wav: {
    file: 'tone-0.5s.wav',
    declaredType: 'audio/wav',
    sampleRate: 8000,
    channels: 1,
    bits: 16,
    audioFormat: 1,
    frames,
    dataBytes,
    riffSize: 36 + dataBytes,
    byteRate: sampleRate * blockAlign,
    blockAlign,
    size: bytes.length,
    expectedDurationSeconds: expectedDuration,
    note: '0.5 s of silence (all-zero samples). The processor reads the file through a <video> element (onloadeddata), so a browser-reported duration may differ from header math by a small decode rounding; the live spec asserts within tolerance.',
  },
  cases,
  errors: {
    undecodable: UNDECODABLE_ERROR,
    noFile: NO_FILE_ERROR,
    timeoutMs: 3000,
    timeoutNote: 'loadVideoMetadata resolves after 3000 ms even if duration is still Infinity (MediaRecorder WebM path), formatting Duration as "Infinity seconds". There is no overall decode timeout: a file that fires neither loadeddata nor error leaves the run pending.',
  },
};
writeFileSync(path.join(fixDir, 'cases.json'), `${JSON.stringify(book, null, 2)}\n`);
console.log('wrote tests/fixtures/examples/media-info/cases.json and tone-0.5s.wav');
