// Probe for countdown-timer (src/components/interactive/TimerStudio.astro,
// countdown-timer branch). fmtDur and the start-branch validation below are
// copied verbatim from that file (lines 77-83 and 163-170, tick/finish at
// 110-130); only the DOM/audio parts are simulated. A fixed "now" is
// injected instead of reading Date.now(), matching how the code computes
// remaining = endStamp - Date.now() once per animation frame.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

// --- verbatim from TimerStudio.astro ---
const fmtDur = (ms) => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// Start-branch validation, verbatim conditions/messages (targetVal stands
// for the [data-target] input value; endStamp = new Date(targetVal).getTime()).
function startStatus(targetVal, endStamp, nowMs) {
  if (!targetVal) return 'Pick a date and time first.';
  if (!Number.isFinite(endStamp) || endStamp <= nowMs) return 'That time is already past — choose a future time.';
  return `Counting down to ${new Date(endStamp).toLocaleString()}.`;
}

// One tickCountdown frame, verbatim arithmetic: remainingMs <= 0 finishes.
function tickFrame(endStamp, nowMs) {
  const remainingMs = endStamp - nowMs;
  if (remainingMs <= 0) return { clock: '00:00', status: 'Time is up!' };
  return { clock: fmtDur(remainingMs), status: null };
}

const NOW = Date.parse('2026-05-20T12:00:00Z');
const fmtLocal = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const cases = [];
function check(name, actual, expected) {
  assert.equal(actual, expected, `${name}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  cases.push({ name, actual, expected, pass: true });
}

// Worked examples: whole-minute offsets from the fixed now. The display
// depends only on the offset, whichever local zone parses the input.
for (const [label, offsetSec, expected] of [
  ['+1 minute', 60, '01:00'],
  ['+59 minutes', 59 * 60, '59:00'],
  ['+65 minutes', 65 * 60, '1:05:00'],
  ['+2h 3m', 2 * 3600 + 3 * 60, '2:03:00'],
  ['+26 hours (days folded into hours)', 26 * 3600, '26:00:00'],
  ['+10 days', 10 * 86400, '240:00:00'],
  ['exactly 1 hour', 3600, '1:00:00'],
  ['59m 59s', 3599, '59:59'],
]) {
  check(label, fmtDur(offsetSec * 1000), expected);
  // Minute-aligned offsets round-trip through a local datetime-local string
  // (the string carries no seconds) to the same instant in any local zone.
  if (offsetSec % 60 === 0) {
    assert.equal(new Date(fmtLocal(NOW + offsetSec * 1000)).getTime(), NOW + offsetSec * 1000, `${label} local roundtrip`);
  }
}

// Ceiling to whole seconds (code: Math.ceil(ms / 1000)).
check('90.4s remaining ceilings to 91s', fmtDur(90_400), '01:31');
check('61s remaining', fmtDur(61_000), '01:01');
check('0.4s remaining shows 00:01 while running', fmtDur(400), '00:01');
check('1ms remaining shows 00:01 while running', fmtDur(1), '00:01');
check('fmtDur(0) formats as 00:00 (finish sets this text)', fmtDur(0), '00:00');

// Start validation against the fixed now.
check('empty target', startStatus('', NaN, NOW), 'Pick a date and time first.');
check('target exactly now refused (<=)', startStatus(fmtLocal(NOW), NOW, NOW), 'That time is already past — choose a future time.');
check('target 60s in the past refused', startStatus(fmtLocal(NOW - 60_000), NOW - 60_000, NOW), 'That time is already past — choose a future time.');
check('invalid date refused as past', startStatus('not-a-date', NaN, NOW), 'That time is already past — choose a future time.');
assert.ok(startStatus(fmtLocal(NOW + 60_000), NOW + 60_000, NOW).startsWith('Counting down to '));
cases.push({ name: 'future target accepted', actual: startStatus(fmtLocal(NOW + 60_000), NOW + 60_000, NOW), pass: true });

// Tick to zero: at/after the target the finish branch runs.
assert.deepEqual(tickFrame(NOW + 60_000, NOW), { clock: '01:00', status: null });
assert.deepEqual(tickFrame(NOW + 60_000, NOW + 59_500), { clock: '00:01', status: null });
assert.deepEqual(tickFrame(NOW + 60_000, NOW + 60_000), { clock: '00:00', status: 'Time is up!' });
assert.deepEqual(tickFrame(NOW + 60_000, NOW + 61_000), { clock: '00:00', status: 'Time is up!' });
cases.push({ name: 'tick at target finishes at 00:00 / Time is up!', actual: tickFrame(NOW + 60_000, NOW + 60_000), pass: true });

// Pause/restart arithmetic: Pause only stops the frame loop (display keeps
// its last text); Start re-reads the same absolute target and recomputes
// remaining from the current time, so paused time still elapses.
// Target +60min; pause at +10min shows 50:00; restart at +20min shows 40:00.
const target = NOW + 60 * 60_000;
check('pause display at +10min', tickFrame(target, NOW + 10 * 60_000).clock, '50:00');
check('restart at +20min recomputes (paused time elapsed)', tickFrame(target, NOW + 20 * 60_000).clock, '40:00');

const out = { now: new Date(NOW).toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, cases };
const dest = join(dirname(fileURLToPath(import.meta.url)), 'results.json');
writeFileSync(dest, `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out, null, 2));
console.log(`OK: ${cases.length} cases passed; results written to ${dest}`);
