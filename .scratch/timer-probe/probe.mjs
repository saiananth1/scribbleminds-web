// Probe for slug 'timer' (Countdown Timer in registry definition.ts).
// Code under test: src/components/interactive/TimerStudio.astro
//  - plain-timer start branch (the final `else` in the start handler):
//      if (!running) {
//        const mins = Math.max(0, Number(root.querySelector('[data-minutes]')?.value || 0));
//        const secs = Math.max(0, Number(root.querySelector('[data-seconds]')?.value || 0));
//        remainingMs = (mins * 60 + secs) * 1000;
//        if (remainingMs <= 0) { setStatus('Set a duration first.'); return; }
//        startStamp = performance.now();
//      }
//      running = true;
//      const endStamp = performance.now() + remainingMs;
//      setStatus('Timer running.');
//      tickCountdown(endStamp);
//  - tickCountdown(endStamp, useEpoch=false):
//      remainingMs = endStamp - performance.now();   // useEpoch false for 'timer'
//      if (remainingMs <= 0) { finish(); return; }
//      clock.textContent = fmtDur(remainingMs);
//      raf = requestAnimationFrame(() => tickCountdown(endStamp, useEpoch));
//  - fmtDur (shared with countdown-timer, copied verbatim below)
//  - finish(): stopLoop(); beep(880,0.4); setTimeout(()=>beep(880,0.4),450);
//              setStatus('Time is up!'); clock.textContent = '00:00';
//  - pause handler (non-metronome): stopLoop(); setStatus('Paused.');
//    stopLoop only cancels rAF and sets running=false; it does NOT save a
//    banked remaining value beyond whatever the last tick frame wrote into
//    the shared remainingMs variable.
//  - reset handler: stopLoop(); remainingMs=0; clock='00:00.0'; setStatus('Reset.');
//    (fields are not cleared by this button)
//
// Consequence modelled below and asserted: after Pause (running=false),
// pressing Start Timer re-enters the `if (!running)` branch, re-reads the
// Minutes/Seconds fields and resets remainingMs to the FULL field duration.
// Remaining time is therefore NOT banked across a pause for this slug.
// (Contrast countdown-timer, where Start re-reads an absolute epoch target,
// and pomodoro-timer, whose branch also only re-inits when !running.)
// Pressing Start while running skips the re-read and rebuilds
// endStamp = performance.now() + remainingMs from the last tick's value.
//
// This probe injects `now` values explicitly; it proves the arithmetic of
// the copied functions, not browser field-validation (max attributes) or
// rAF scheduling. Those are covered by the Playwright replay spec.

// ---- verbatim copies -------------------------------------------------------
const fmtDur = (ms) => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// Duration parse from the plain-timer branch, fields given as strings.
function parseDuration(minsValue, secsValue) {
  const mins = Math.max(0, Number(minsValue || 0));
  const secs = Math.max(0, Number(secsValue || 0));
  return (mins * 60 + secs) * 1000;
}

// Minimal faithful simulation of the plain-timer branch state machine.
// `nowMs` is the injected performance.now(); frames are stepped manually.
function makeTimer(fields) {
  return {
    fields, // {mins: string, secs: string} live field values
    running: false,
    remainingMs: 0,
    status: 'Ready.',
    clockText: '00:00.0',
    beeps: [],
    start(nowMs) {
      if (!this.running) {
        this.remainingMs = parseDuration(this.fields.mins, this.fields.secs);
        if (this.remainingMs <= 0) { this.status = 'Set a duration first.'; return null; }
      }
      this.running = true;
      const endStamp = nowMs + this.remainingMs;
      this.status = 'Timer running.';
      this.frame(endStamp, nowMs); // first tickCountdown call is synchronous
      return endStamp;
    },
    frame(endStamp, nowMs) {
      if (!this.running) return;
      this.remainingMs = endStamp - nowMs;
      if (this.remainingMs <= 0) { // finish()
        this.running = false;
        this.beeps.push([880, 0.4], [880, 0.4]); // second via setTimeout 450ms in code
        this.status = 'Time is up!';
        this.clockText = '00:00';
        return;
      }
      this.clockText = fmtDur(this.remainingMs);
    },
    pause() { this.running = false; this.status = 'Paused.'; },
    reset() {
      this.running = false; this.remainingMs = 0;
      this.clockText = '00:00.0'; this.status = 'Reset.';
    },
  };
}

// ---- checks ----------------------------------------------------------------
let pass = 0, fail = 0;
function eq(label, actual, expected) {
  const ok = Object.is(actual, expected);
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)}${ok ? '' : ` expected ${JSON.stringify(expected)}`}`);
}

// Formatting (fmtDur verbatim): ceil to whole seconds, MM:SS under 1h,
// H:MM:SS from 1h, hours unpadded and never split into days.
eq('fmtDur 0ms', fmtDur(0), '00:00');
eq('fmtDur negative clamps to 0 (finish branch fires first in ticks)', fmtDur(-5000), '00:00');
eq('fmtDur 1ms ceils to 00:01', fmtDur(1), '00:01');
eq('fmtDur 400ms ceils to 00:01', fmtDur(400), '00:01');
eq('fmtDur 1000ms', fmtDur(1000), '00:01');
eq('fmtDur 1001ms ceils to 00:02', fmtDur(1001), '00:02');
eq('fmtDur 90.4s ceils to 01:31', fmtDur(90_400), '01:31');
eq('fmtDur 30s', fmtDur(30_000), '00:30');
eq('fmtDur 59s', fmtDur(59_000), '00:59');
eq('fmtDur 60s flips to 01:00 (still MM:SS)', fmtDur(60_000), '01:00');
eq('fmtDur 5min default', fmtDur(300_000), '05:00');
eq('fmtDur 59m59s', fmtDur(3_599_000), '59:59');
eq('fmtDur 60min', fmtDur(3_600_000), '1:00:00');
eq('fmtDur 90min', fmtDur(5_400_000), '1:30:00');
eq('fmtDur 2h3m', fmtDur(7_380_000), '2:03:00');
eq('fmtDur 999min (minutes field max attr)', fmtDur(999 * 60_000), '16:39:00');
eq('fmtDur 999m59s (both field max attrs)', fmtDur((999 * 60 + 59) * 1000), '16:39:59');
eq('fmtDur 1440min = 24h folds, no days', fmtDur(1440 * 60_000), '24:00:00');
eq('fmtDur 1500min >24h', fmtDur(1500 * 60_000), '25:00:00');
eq('fmtDur 10000min', fmtDur(10_000 * 60_000), '166:40:00');

// Duration parse: (mins*60+secs)*1000, Math.max(0,...) floor only, no upper
// clamp and no field-to-field carry normalisation in code.
eq('parse 5m0s default', parseDuration('5', '0'), 300_000);
eq('parse 0m30s', parseDuration('0', '30'), 30_000);
eq('parse 1m30s', parseDuration('1', '30'), 90_000);
eq('parse 0m0s zero', parseDuration('0', '0'), 0);
eq('parse empty/empty (|| 0)', parseDuration('', ''), 0);
eq('parse 0m90s sums without normalisation, fmt folds', fmtDur(parseDuration('0', '90')), '01:30');
eq('parse negative minutes floored by Math.max(0,..)', parseDuration('-5', '30'), 30_000);
eq('parse negative seconds floored', parseDuration('1', '-30'), 60_000);
eq('parse fractional fields keep fraction, fmtDur ceils total', fmtDur(parseDuration('1.5', '30.5')), '02:01');

// Tick / finish with injected now on a 10s timer started at t=0 (end=10000).
{
  const t = makeTimer({ mins: '0', secs: '10' });
  const end = t.start(0);
  eq('start status', t.status, 'Timer running.');
  eq('start clock at t=0', t.clockText, '00:10');
  t.frame(end, 9999);
  eq('1ms left still 00:01 (ceil, not early zero)', t.clockText, '00:01');
  t.frame(end, 10_000);
  eq('exact zero finishes: status', t.status, 'Time is up!');
  eq('exact zero finishes: clock literal', t.clockText, '00:00');
  eq('finish beeps modelled (880Hz x2, 0.4s, 450ms apart in code)', t.beeps.length, 2);
  eq('running cleared by finish', t.running, false);
}

// Zero duration refusal: status only, clock untouched, loop never starts.
{
  const t = makeTimer({ mins: '0', secs: '0' });
  t.start(0);
  eq('zero duration status verbatim', t.status, 'Set a duration first.');
  eq('zero duration clock unchanged resting text', t.clockText, '00:00.0');
  eq('zero duration not running', t.running, false);
}

// Pause -> Start Timer does NOT bank remaining: fields are re-read and the
// full duration restarts. 60s timer, tick at t=10s shows 00:50, pause,
// resume at t=30s with fields unchanged -> shows 01:00 again (not 00:50).
{
  const t = makeTimer({ mins: '1', secs: '0' });
  let end = t.start(0);
  t.frame(end, 10_000);
  eq('t=10s shows 00:50', t.clockText, '00:50');
  t.pause();
  eq('pause status', t.status, 'Paused.');
  eq('pause keeps last drawn clock', t.clockText, '00:50');
  eq('pause leaves remainingMs at last tick value', t.remainingMs, 50_000);
  end = t.start(30_000); // resume press: !running branch re-reads fields
  eq('resume-after-pause restarts FULL duration (not banked)', t.clockText, '01:00');
  t.frame(end, 40_000);
  eq('10s after resume shows 00:50 again', t.clockText, '00:50');
}

// Pause -> edit fields to the shown remaining -> Start uses edited fields.
{
  const t = makeTimer({ mins: '1', secs: '0' });
  let end = t.start(0);
  t.frame(end, 10_000);
  t.pause();
  t.fields = { mins: '0', secs: '50' };
  end = t.start(30_000);
  eq('edited fields before resume are what restart', t.clockText, '00:50');
}

// Start while running: fields NOT re-read; end rebuilt from remainingMs as
// of the last tick frame. Last frame at t=10s (remaining 50000), press at
// t=12s -> new end 62000 -> clock still reads 00:50 at press instant.
{
  const t = makeTimer({ mins: '1', secs: '0' });
  let end = t.start(0);
  t.frame(end, 10_000);
  t.fields = { mins: '5', secs: '0' }; // changed mid-run: ignored while running
  end = t.start(12_000);
  eq('start-while-running ignores field edits, keeps last-tick remaining', t.clockText, '00:50');
  t.frame(end, 22_000);
  eq('start-while-running: 10s later 00:40', t.clockText, '00:40');
  eq('start-while-running: end pushed to lastFrameRemaining+pressTime', end, 62_000);
}

// Reset: clock 00:00.0 + 'Reset.', remainingMs 0, fields left alone, and a
// following Start re-reads fields from scratch (same full duration).
{
  const t = makeTimer({ mins: '2', secs: '30' });
  const end = t.start(0);
  t.frame(end, 60_000);
  eq('2m30s at t=60s shows 01:30', t.clockText, '01:30');
  t.reset();
  eq('reset clock literal', t.clockText, '00:00.0');
  eq('reset status', t.status, 'Reset.');
  eq('reset remainingMs', t.remainingMs, 0);
  eq('reset leaves fields untouched', `${t.fields.mins}:${t.fields.secs}`, '2:30');
  t.start(100_000);
  eq('start after reset reads fields again', t.clockText, '02:30');
}

// Pause before any start / after finish still just sets 'Paused.' (handler
// is unconditional for this slug); display text is left as-is.
{
  const t = makeTimer({ mins: '0', secs: '5' });
  t.pause();
  eq('pause before start status', t.status, 'Paused.');
  eq('pause before start clock', t.clockText, '00:00.0');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
