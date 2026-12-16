// Probe for metronome (src/components/interactive/TimerStudio.astro,
// metronome branch, lines 42-47 controls and 84-97 / 147-162 / 222-228 /
// 254 engine). Static extraction asserts the ranges, defaults, frequencies
// and selectors straight from that source and definition.ts; the timing
// and accent-counter logic below ports the start branch verbatim:
//   bpm   = Math.max(30, Math.min(240, Number(bpmInput?.value || 100)))
//   beats = Math.max(1, Math.min(12, Number(... value || 4)))
//   beat(): accent = beatIndex % beats === 0; beep(accent ? 1568 : 880, 0.07);
//           beatIndex += 1; clock = `Beat ${(beatIndex - 1) % beats + 1} / ${beats}`
//   beat(); metroTimer = setInterval(beat, 60000 / bpm)
// beep(): gain 0.18 -> exponentialRampToValueAtTime(0.001, currentTime + dur),
// osc.start() with no time argument, osc.stop(currentTime + dur).
// There is no lookahead scheduling and no visual flash/dot element: the
// beat indicator is the [data-clock] text, and AudioContext is created /
// resumed only inside the Start Metronome click handler.
// Writes tests/fixtures/examples/metronome/cases.json (timing cases the
// landing guide and the Playwright replay are built from).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const studio = readFileSync(join(root, 'src/components/interactive/TimerStudio.astro'), 'utf8');
const definition = readFileSync(join(root, 'src/tools/definitions/metronome/definition.ts'), 'utf8');

function grab(pattern, label, source = studio) {
  const m = source.match(pattern);
  assert.ok(m, `${label}: pattern not found: ${pattern}`);
  return m;
}
function numAttr(tag, attr, label) {
  const m = tag.match(new RegExp(`${attr}="([^"]+)"`));
  assert.ok(m, `${label}: missing ${attr}= in ${tag}`);
  return Number(m[1]);
}

// --- static extraction: BPM slider (TimerStudio line 44) ---
const bpmTag = grab(/<input[^>]*data-bpm[^>]*>/, 'bpm slider')[0];
assert.match(bpmTag, /type="range"/, 'bpm control is a range slider');
assert.equal(numAttr(bpmTag, 'min', 'bpm'), 30);
assert.equal(numAttr(bpmTag, 'max', 'bpm'), 240);
assert.equal(numAttr(bpmTag, 'value', 'bpm'), 100);
assert.ok(!/\bstep=/.test(bpmTag), 'bpm slider has no step attribute (browser default step 1)');
// Beat counter output mirrors the slider (line 44 output, line 138 listener).
grab(/<output data-bpm-out>100<\/output>/, 'bpm output default');
grab(/bpmInput\?\.addEventListener\('input'.*bpmOut\.textContent = bpmInput\.value/s, 'bpm output listener');
// --- static extraction: beats per bar (line 45) — a number input, not a select ---
const beatsTag = grab(/<input[^>]*data-beats[^>]*>/, 'beats input')[0];
assert.match(beatsTag, /type="number"/, 'beats-per-bar control is a number input');
assert.equal(numAttr(beatsTag, 'min', 'beats'), 1);
assert.equal(numAttr(beatsTag, 'max', 'beats'), 12);
assert.equal(numAttr(beatsTag, 'value', 'beats'), 4);
assert.ok(!/<select[^>]*data-beats/.test(studio), 'no beats-per-bar select element');
// --- static extraction: buttons ---
grab(/slug === 'metronome' \? 'Start Metronome'/, 'start button label');
grab(/data-action="pause">Pause</, 'pause button label');
// --- static extraction: clamp + scheduling + accent (lines 152-162) ---
grab(/const bpm = Math\.max\(30, Math\.min\(240, Number\(bpmInput\?\.value \|\| 100\)\)\);/, 'bpm clamp');
grab(/const beats = Math\.max\(1, Math\.min\(12, Number\(root\.querySelector\('\[data-beats\]'\)\?\.value \|\| 4\)\)\);/, 'beats clamp');
grab(/const accent = beatIndex % beats === 0;/, 'accent predicate');
grab(/beep\(accent \? 1568 : 880, 0\.07\);/, 'accent/normal frequencies and duration');
grab(/metroTimer = setInterval\(beat, 60000 \/ bpm\);/, 'interval formula 60000/bpm');
grab(/if \(metroTimer\) return;/, 'second Start ignored while running');
grab(/setStatus\(`\$\{bpm\} BPM`\);/, 'running status text');
grab(/clock\.textContent = `Beat \$\{\(beatIndex - 1\) % beats \+ 1\} \/ \$\{beats\}`;/, 'beat counter text');
grab(/setStatus\('Metronome stopped\.'\);/, 'pause status text');
// --- static extraction: sound engine (lines 84-97) ---
grab(/audioCtx \?\?= new AudioContext\(\);/, 'lazy AudioContext creation');
grab(/audioCtx\.resume\(\)\.catch/, 'AudioContext resume on Start');
grab(/gain\.gain\.setValueAtTime\(0\.18, audioCtx\.currentTime\);/, 'gain start 0.18');
grab(/gain\.gain\.exponentialRampToValueAtTime\(0\.001, audioCtx\.currentTime \+ dur\);/, 'gain exponential decay');
grab(/osc\.start\(\);/, 'oscillator starts immediately (no scheduled time argument)');
grab(/osc\.stop\(audioCtx\.currentTime \+ dur\);/, 'oscillator stops after dur');
assert.ok(!/scheduleAhead|lookahead/.test(studio), 'no lookahead scheduler in TimerStudio');
// --- static extraction: pause / reset / pagehide clearing (lines 222-254) ---
grab(/clearInterval\(metroTimer\);\n\s+metroTimer = null;\n\s+setStatus\('Metronome stopped\.'\);/, 'pause clears interval');
grab(/clock\.textContent = slug === 'metronome' \? '— BPM'/, 'reset clock text for metronome');
grab(/window\.addEventListener\('pagehide'.*clearInterval\(metroTimer\)/s, 'pagehide clears interval');
// --- definition copy the guide must not contradict ---
assert.ok(definition.includes('30–240 beats per minute'), 'definition states 30-240 BPM');
assert.ok(definition.includes('choose 1 to 12 beats per bar'), 'definition states 1-12 beats per bar');
assert.ok(definition.includes('Select Start Metronome and listen for the higher first beat.'), 'definition start instruction');
assert.ok(definition.includes('Pause before changing the settings'), 'definition pause-before-changing instruction');

// --- verbatim port of the start-branch clamps (lines 152-153) ---
const clampBpm = (value) => Math.max(30, Math.min(240, Number(value || 100)));
const clampBeats = (value) => Math.max(1, Math.min(12, Number(value || 4)));

// --- verbatim port of the beat counter (lines 155-160), one beat at a time ---
function simulate(beats, count) {
  let beatIndex = 0;
  const out = [];
  for (let i = 0; i < count; i++) {
    const accent = beatIndex % beats === 0;
    const freq = accent ? 1568 : 880;
    beatIndex += 1;
    out.push({ display: `Beat ${(beatIndex - 1) % beats + 1} / ${beats}`, accent, freq });
  }
  return out;
}

// --- timing math: interval = 60000 / bpm; bar = beats * interval ---
const intervalMs = (bpm) => 60000 / bpm;

const cases = [];
function check(name, actual, expected) {
  assert.deepEqual(actual, expected, `${name}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  cases.push({ name, pass: true });
}

// Interval at the slider extremes, the default and the worked example.
for (const [bpm, ms] of [[30, 2000], [60, 1000], [100, 600], [120, 500], [240, 250]]) {
  check(`interval at ${bpm} BPM`, intervalMs(bpm), ms);
  cases.push({ type: 'timing', bpm, intervalMs: ms, beats: 4, barMs: ms * 4, pass: true });
}

// Clamps mirror the start branch exactly, including the empty-string fallbacks.
check('clamp bpm 100 (default)', clampBpm('100'), 100);
check('clamp bpm 120', clampBpm('120'), 120);
check('clamp bpm empty falls back to 100', clampBpm(''), 100);
check('clamp bpm 10 rises to 30', clampBpm('10'), 30);
check('clamp bpm 300 falls to 240', clampBpm('300'), 240);
check('clamp beats 4 (default)', clampBeats('4'), 4);
check('clamp beats empty falls back to 4', clampBeats(''), 4);
check('clamp beats 0 rises to 1', clampBeats('0'), 1);
check('clamp beats 99 falls to 12', clampBeats('99'), 12);

// Accent every beats-th beat from the first beat: 4-beat bar, two bars plus one.
const seq4 = simulate(4, 9);
check('4-beat displays', seq4.map((b) => b.display), [
  'Beat 1 / 4', 'Beat 2 / 4', 'Beat 3 / 4', 'Beat 4 / 4',
  'Beat 1 / 4', 'Beat 2 / 4', 'Beat 3 / 4', 'Beat 4 / 4', 'Beat 1 / 4',
]);
check('4-beat accent flags', seq4.map((b) => b.accent), [true, false, false, false, true, false, false, false, true]);
check('4-beat frequencies (accent 1568 Hz, normal 880 Hz)', seq4.map((b) => b.freq), [1568, 880, 880, 880, 1568, 880, 880, 880, 1568]);
cases.push({
  type: 'sequence', bpm: 120, beats: 4, intervalMs: intervalMs(120), barMs: intervalMs(120) * 4,
  displays: seq4.map((b) => b.display), accentsAt: seq4.flatMap((b, i) => (b.accent ? [i + 1] : [])),
  frequencies: seq4.map((b) => b.freq), pass: true,
});

// 1 beat per bar: every beat is the accented first beat.
const seq1 = simulate(1, 3);
check('1-beat displays', seq1.map((b) => b.display), ['Beat 1 / 1', 'Beat 1 / 1', 'Beat 1 / 1']);
check('1-beat every beat accented at 1568 Hz', seq1.map((b) => b.freq), [1568, 1568, 1568]);
cases.push({
  type: 'sequence', bpm: 60, beats: 1, intervalMs: intervalMs(60), barMs: intervalMs(60),
  displays: seq1.map((b) => b.display), accentsAt: [1, 2, 3], frequencies: seq1.map((b) => b.freq), pass: true,
});

// 3 beats per bar (waltz shape): accent on beats 1, 4, 7...
const seq3 = simulate(3, 7);
check('3-beat displays', seq3.map((b) => b.display), [
  'Beat 1 / 3', 'Beat 2 / 3', 'Beat 3 / 3', 'Beat 1 / 3', 'Beat 2 / 3', 'Beat 3 / 3', 'Beat 1 / 3',
]);
check('3-beat accent positions', seq3.flatMap((b, i) => (b.accent ? [i + 1] : [])), [1, 4, 7]);

// Slider extreme with the widest bar: 30 BPM, 12 beats -> 2000 ms beats, 24 s bar.
const seq12 = simulate(12, 13);
check('12-beat accent returns on beat 13', seq12.flatMap((b, i) => (b.accent ? [i + 1] : [])), [1, 13]);
check('30 BPM / 12 beats bar length', intervalMs(30) * 12, 24000);

mkdirSync(join(root, 'tests/fixtures/examples/metronome'), { recursive: true });
const dest = join(root, 'tests/fixtures/examples/metronome/cases.json');
writeFileSync(dest, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`OK: ${cases.length} cases passed; results written to ${dest}`);
