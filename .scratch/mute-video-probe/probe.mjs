// Probe for the mute-video landing guide.
//
// Static-source extraction only: every fact below is pulled from the real
// registry/processor source in this checkout and asserted, so the guide and
// the spec cannot drift from the code without this probe failing.
//
// Fixture generation is conditional on ffmpeg being on PATH (`which ffmpeg`).
// In this environment ffmpeg is absent, so no video fixture is generated, no
// ffprobe facts are claimed, and the spec is designed around refusal/structure
// paths only (see the gap note in cases.json). Existing .webm/.mp4 files found
// under tests/fixtures / .scratch are listed for the record but not copied or
// presented as mute-video probe facts.
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');

const registry = await read('src/tools/suite/registry.ts');
const extras = await read('src/tools/suite/media-extras.ts');

const linesOf = (src) => src.split('\n');
const findLine = (src, needle) => {
  const idx = linesOf(src).findIndex((l) => l.includes(needle));
  assert.ok(idx >= 0, `expected source to contain: ${needle}`);
  return idx + 1; // 1-based
};

// --- Registry (src/tools/suite/registry.ts, mute-video entry) ---
const registryLine = findLine(registry, "slug: 'mute-video'");
const registryEntry = linesOf(registry)[registryLine - 1];
assert.match(registryEntry, /category: 'media', suite: 'media'/);
assert.match(registryEntry, /title: 'Mute Video'/);
assert.match(registryEntry, /description: 'Remove Audio from Video — A silent copy of your video\.'/);
assert.match(registryEntry, /action: 'Mute Video'/);
assert.match(registryEntry, /liveRun: false/);
const acceptMatch = registryEntry.match(/accept: \[([^\]]+)\]/);
assert.ok(acceptMatch, 'registry accept list present');
const accept = [...acceptMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(accept, ['.mp4', '.webm', '.mov', '.mkv']);
// Flag (no shared edits made): unlike video-trim/crop/compress/resize/rotate/
// speed/converter, the mute-video registry entry carries no `limitations`
// array, even though the shared recorder caps a run at MAX_RECORD_SECONDS.
// The guide states the 120 s cap from the processor instead.
const hasLimitations = /limitations:/.test(registryEntry);
assert.equal(hasLimitations, false, 'mute-video registry entry currently has no limitations field');

// --- Processor constants and shared recorder (media-extras.ts) ---
const maxRecordMatch = extras.match(/const MAX_RECORD_SECONDS = (\d+);/);
assert.ok(maxRecordMatch, 'MAX_RECORD_SECONDS present');
const maxRecordSeconds = Number(maxRecordMatch[1]);
assert.equal(maxRecordSeconds, 120);

const mimeDefaultMatch = extras.match(
  /pickMime\(opts\.mimeCandidates \?\? \[([^\]]+)\]\)/,
);
assert.ok(mimeDefaultMatch, 'default mime candidates present in recordFromVideo');
const mimeCandidates = [...mimeDefaultMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
assert.deepEqual(mimeCandidates, [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
]);

// Canvas sizing formula, verbatim shape: even-rounded, minimum 2.
assert.match(extras, /canvas\.width = Math\.max\(2, Math\.round\(opts\.width \/ 2\) \* 2\);/);
assert.match(extras, /canvas\.height = Math\.max\(2, Math\.round\(opts\.height \/ 2\) \* 2\);/);
const evenSize = (v) => Math.max(2, Math.round(v / 2) * 2);
assert.equal(evenSize(320), 320);
assert.equal(evenSize(180), 180);
assert.equal(evenSize(321), 322);
assert.equal(evenSize(181), 182);
assert.equal(evenSize(639), 640);
assert.equal(evenSize(479), 480);

// Realtime recording mechanism.
assert.match(extras, /const stream = canvas\.captureStream\(30\);/);
assert.match(extras, /videoBitsPerSecond: opts\.videoBitsPerSecond \?\? 2_500_000/);
assert.match(extras, /video\.playbackRate = opts\.rate \?\? 1;/);
assert.match(
  extras,
  /video\.currentTime >= endAt - 0\.05 \|\| video\.ended \|\| elapsed > MAX_RECORD_SECONDS/,
);
// Audio tracks are added to the canvas stream only when includeAudio is set.
assert.match(extras, /if \(opts\.includeAudio\) \{/);
assert.match(extras, /sourceStream\?\.getAudioTracks\(\)\.forEach\(\(track\) => stream\.addTrack\(track\)\);/);

// --- mute-video branch and call site ---
assert.match(extras, /slug === 'mute-video'/);
const metaMatch = extras.match(/\} else if \(slug === 'mute-video'\) \{\s*\n\s*options = \{ includeAudio: false \};\s*\n\s*meta = '([^']+)';/);
assert.ok(metaMatch, 'mute-video branch shape (includeAudio:false + meta)');
const meta = metaMatch[1];
assert.equal(meta, 'Removed the audio track (re-recorded video only).');

// No explicit file-size cap on the video/mute path: loadVideo and
// recordFromVideo contain no size check (the 50 MB check lives in
// decodeAudioFile, which the video path never calls).
const loadVideoBody = extras.slice(extras.indexOf('function loadVideo('), extras.indexOf('function seekTo('));
assert.equal(/file\.size|MAX_AUDIO_BYTES/.test(loadVideoBody), false, 'loadVideo has no size check');
const recordBody = extras.slice(extras.indexOf('async function recordFromVideo('), extras.indexOf('function fftMagnitudes('));
assert.equal(/file\.size|MAX_AUDIO_BYTES/.test(recordBody), false, 'recordFromVideo has no size check');

// Filename template: `${stem}-${suffix}.${recorded.ext}` where
// suffix = slug.replace('video-', '') and stem strips only the final extension.
assert.match(extras, /const suffix = slug\.replace\('video-', ''\);/);
assert.match(extras, /filename: `\$\{stem\}-\$\{suffix\}\.\$\{recorded\.ext\}`/);
const stemOf = (name) => name.replace(/\.[^.]+$/, '') || 'media';
// slug.replace('video-', '') removes a *leading* "video-" only. For the slug
// "mute-video" there is no "video-" substring (it ends in "-video"), so the
// suffix stays "mute-video" and the download is <stem>-mute-video.<ext>.
const suffix = 'mute-video'.replace('video-', '');
assert.equal(suffix, 'mute-video');
assert.equal(`${stemOf('clip.mp4')}-${suffix}.webm`, 'clip-mute-video.webm');
assert.equal(`${stemOf('clip.mp4')}-${suffix}.mp4`, 'clip-mute-video.mp4');
assert.equal(`${stemOf('archive.tar.mp4')}-${suffix}.webm`, 'archive.tar-mute-video.webm');

// Already-silent input: the mute branch never inspects audioTracks, so a
// silent clip takes the same path and produces the same video-only copy.
const muteBranch = extras.slice(extras.indexOf("slug === 'mute-video'"), extras.indexOf("slug === 'video-speed'"));
assert.equal(/audioTracks|getAudioTracks/.test(muteBranch), false, 'mute branch does not inspect audio tracks');

// --- Verbatim error strings ---
const errors = {
  noFile: 'Choose a video file first.',
  decode: 'Could not decode this media file in the current browser.',
  noVideoTrack: 'Selected file has no video track.',
  noMediaRecorder:
    'This browser has no MediaRecorder — video export needs Chrome, Edge, Firefox, or Safari 17+.',
  canvasUnavailable: 'Canvas unavailable.',
  playbackBlocked: 'Playback was blocked — interact with the page, then run again.',
  noData: 'Recording produced no data.',
  seekAtZero: 'Could not seek to 0.00s.', // seekTo(0) template: `Could not seek to ${time.toFixed(2)}s.`
};
for (const msg of Object.values(errors)) {
  if (msg === errors.seekAtZero) {
    assert.match(extras, /reject\(new Error\(`Could not seek to \$\{time\.toFixed\(2\)\}s\.`\)\)/);
  } else {
    assert.ok(extras.includes(`'${msg}'`), `processor contains verbatim error: ${msg}`);
  }
}

// --- ffmpeg on PATH? Fixture generation is conditional on it. ---
const which = spawnSync('which', ['ffmpeg'], { encoding: 'utf8' });
const ffmpegOnPath = which.status === 0 && which.stdout.trim().length > 0;
const ffprobe = spawnSync('which', ['ffprobe'], { encoding: 'utf8' });
const ffprobeOnPath = ffprobe.status === 0 && ffprobe.stdout.trim().length > 0;

// Bounded inventory of pre-existing video files (recorded, not used as facts).
async function findVideos(dir, acc, budget) {
  if (budget.left-- <= 0) return;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (acc.length >= 20 || budget.left-- <= 0) return;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await findVideos(full, acc, budget);
    else if (/\.(webm|mp4)$/i.test(e.name) && acc.length < 20) {
      acc.push(path.relative(root, full));
    }
  }
}
const existing = [];
await findVideos(path.join(root, 'tests/fixtures'), existing, { left: 20000 });
if (existing.length < 20) await findVideos(path.join(root, '.scratch'), existing, { left: 20000 });

const cases = {
  tool: 'mute-video',
  title: 'Mute Video',
  route: '/media-tools/mute-video/',
  registry: {
    file: 'src/tools/suite/registry.ts',
    line: registryLine,
    entry: registryEntry.trim(),
    accept,
    liveRun: false,
    hasLimitationsField: hasLimitations,
    flag: 'Registry entry has no limitations array although the shared recorder caps runs at 120 s; the guide states the cap from the processor.',
  },
  processor: {
    file: 'src/tools/suite/media-extras.ts',
    decodePath:
      'loadVideo(): hidden <video> element (preload=auto, muted), resolves on loadeddata; onerror rejects. recordFromVideo() seeks to start, plays at playbackRate 1 (default for mute), draws each frame to a canvas via requestAnimationFrame, and records canvas.captureStream(30) with MediaRecorder.',
    mimeCandidates,
    mimeRule:
      'pickMime returns the first candidate MediaRecorder.isTypeSupported() accepts; ext is mp4 only when the chosen mime includes mp4, otherwise the caller ext (webm).',
    canvasSizing: 'Math.max(2, Math.round(width / 2) * 2) x Math.max(2, Math.round(height / 2) * 2), with width/height = videoWidth/videoHeight for mute-video (even-rounded).',
    canvasExamples: [
      { input: [320, 180], canvas: [evenSize(320), evenSize(180)] },
      { input: [321, 181], canvas: [evenSize(321), evenSize(181)] },
      { input: [639, 479], canvas: [evenSize(639), evenSize(479)] },
    ],
    videoBitsPerSecondDefault: 2500000,
    captureFps: 30,
    realtime: true,
    maxRecordSeconds,
    durationRule:
      'Recording follows playback from 0 at 1x until currentTime reaches end (the full duration for mute-video) or 120 s of wall-clock elapsed time pass, whichever comes first.',
    audioTrackGuarantee:
      'Structural: the recorder stream is canvas.captureStream(30) only; the mute-video branch sets includeAudio:false, so the source video audio tracks are never added. The output therefore has no audio track at all (not a silent audio track).',
    alreadySilent:
      'No audio-track inspection in the mute branch: an already-silent clip is re-recorded the same way and produces the same video-only copy, meta and filename.',
    fileSizeCap: 'None in the mute path: neither loadVideo nor recordFromVideo checks file.size.',
    filenameTemplate: '<stem>-mute-video.<ext> (stem = chosen name without its final extension; suffix is slug.replace(\'video-\', \'\') which leaves "mute-video" unchanged because the slug contains no "video-" substring; ext is webm unless the supported recorder mime is mp4)',
    meta,
    errors,
  },
  workedTrace: {
    note: 'Code trace only (no measured fixture in this environment; see ffmpeg gap). A clip named clip.mp4 with a 320x180 picture: canvas 320x180, seek to 0, play at 1x, record the canvas stream; with a webm recorder mime the download is clip-mute-video.webm and the output line reads the meta above; no audio track is present because only the canvas track is recorded. Processing takes about the clip length (realtime), capped at 120 s.',
    inputName: 'clip.mp4',
    inputSize: [320, 180],
    canvasSize: [evenSize(320), evenSize(180)],
    filenameWebm: 'clip-mute-video.webm',
    filenameMp4: 'clip-mute-video.mp4',
    meta,
  },
  ffmpeg: {
    onPath: ffmpegOnPath,
    ffprobeOnPath,
    fixtureGenerated: false,
    gap: ffmpegOnPath
      ? 'ffmpeg is on PATH; fixture generation was not run by this probe invocation.'
      : 'ffmpeg/ffprobe are absent from PATH in this environment, so no tiny testsrc+sine fixture was generated and no ffprobe stream facts (duration/resolution/streams) are claimed. The landing worked example is a code trace and the spec covers refusal/structure paths only; a live success replay (upload, realtime record, download, in-page no-audio-track probe) remains a gap to close when a decodable fixture can be generated.',
  },
  existingVideoFilesFound: existing,
};

const outDir = path.join(root, 'tests/fixtures/examples/mute-video');
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'cases.json'), `${JSON.stringify(cases, null, 2)}\n`, 'utf8');

console.log(`mute-video probe OK: registry line ${registryLine}, mime candidates ${mimeCandidates.join(' | ')}`);
console.log(`ffmpeg on PATH: ${ffmpegOnPath}; ffprobe on PATH: ${ffprobeOnPath}; fixture generated: false (see cases.json gap)`);
console.log(`wrote tests/fixtures/examples/mute-video/cases.json`);
