export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading=${JSON.stringify(heading)}`);
  t.assert(/stopwatch/i.test(heading || ''), `page heading is Stopwatch (got: ${heading})`);

  const clockSel = '#studio-stopwatch [data-clock]';
  const statusSel = '#studio-stopwatch [data-status]';
  const lapsSel = '#studio-stopwatch [data-laps]';
  const btn = (a) => t.page.locator(`#studio-stopwatch [data-action="${a}"]`);

  // Controls present
  for (const [action, label] of [['start', 'Start'], ['pause', 'Pause'], ['reset', 'Reset'], ['lap', 'Lap']]) {
    const loc = btn(action);
    const count = await loc.count();
    const text = count ? ((await loc.first().textContent().catch(() => '')) || '').trim() : '';
    const visible = count ? await loc.first().isVisible().catch(() => false) : false;
    t.assert(count === 1 && text === label && visible, `control ${label} present/visible (count=${count} text=${JSON.stringify(text)})`);
  }

  const parseClock = (s) => {
    const m = /^(\d+):([0-5]\d)\.(\d)$/.exec(String(s || '').trim());
    if (!m) return NaN;
    return Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]) * 100;
  };
  const getClockText = async () => ((await t.page.locator(clockSel).textContent().catch(() => '')) || '').trim();
  const getClockMs = async () => parseClock(await getClockText());
  const getStatus = async () => ((await t.page.locator(statusSel).textContent().catch(() => '')) || '').trim();
  const getLaps = async () => {
    const items = t.page.locator(`${lapsSel} > li`);
    const n = await items.count();
    const out = [];
    for (let i = 0; i < n; i++) out.push(((await items.nth(i).textContent().catch(() => '')) || '').trim());
    return out;
  };
  const pollClockAtLeast = async (minMs, timeoutMs = 8000) => {
    const start = Date.now();
    let last = await getClockMs();
    while (Date.now() - start < timeoutMs) {
      last = await getClockMs();
      if (Number.isFinite(last) && last >= minMs) return { ms: last, text: await getClockText() };
      await t.page.waitForTimeout(150);
    }
    return { ms: last, text: await getClockText() };
  };

  // Initial state
  const initialText = await getClockText();
  t.note(`initial clock=${initialText} status=${await getStatus()}`);
  t.assert(initialText === '00:00.0', `initial clock is 00:00.0 (got ${initialText})`);
  t.assert((await getLaps()).length === 0, 'no laps initially');

  // START: clock must advance past 0.9s (poll, not just waitSettled on placeholder)
  await btn('start').click();
  const first = await pollClockAtLeast(900, 8000);
  t.note(`after Start first>=0.9s: ${first.text} (${first.ms}ms) status=${await getStatus()}`);
  t.assert(Number.isFinite(first.ms) && first.ms >= 900, `clock advanced to >=0.9s after Start (got ${first.text})`);
  t.assert(/running/i.test(await getStatus()), `status shows Running after Start (got ${await getStatus()})`);

  // Advance another ~1.2s and check delta
  await t.page.waitForTimeout(1200);
  const secondMs = await getClockMs();
  const secondText = await getClockText();
  t.note(`after +1.2s: ${secondText} (${secondMs}ms)`);
  t.assert(secondMs > first.ms + 800, `clock keeps advancing: ${first.text} -> ${secondText} (delta ${secondMs - first.ms}ms, expected ~1200)`);

  // LAP 1 while running
  await btn('lap').click();
  await t.page.waitForTimeout(300);
  let laps = await getLaps();
  t.note(`after Lap1: ${JSON.stringify(laps)}`);
  t.assert(laps.length === 1, `exactly 1 lap after Lap click (got ${laps.length}: ${JSON.stringify(laps)})`);
  t.assert(laps.length === 1 && /^Lap 1\s*[—-]/.test(laps[0]), `lap1 label correct (got ${laps[0]})`);
  const lap1Ms = laps.length ? parseClock((laps[0].match(/(\d+:[0-5]\d\.\d)\s*$/) || [])[1]) : NaN;
  t.assert(Number.isFinite(lap1Ms) && lap1Ms >= first.ms && lap1Ms <= secondMs + 1200,
    `lap1 time ${lap1Ms}ms plausible vs clock at lap (was ${first.ms}..${secondMs}ms)`);

  // PAUSE freezes clock
  await btn('pause').click();
  await t.page.waitForTimeout(250);
  const paused1Ms = await getClockMs();
  const paused1Text = await getClockText();
  await t.page.waitForTimeout(900);
  const paused2Ms = await getClockMs();
  const paused2Text = await getClockText();
  t.note(`paused: ${paused1Text} -> ${paused2Text} status=${await getStatus()}`);
  t.assert(Math.abs(paused2Ms - paused1Ms) <= 100, `clock frozen while paused (${paused1Text} -> ${paused2Text})`);
  t.assert(/paused/i.test(await getStatus()), `status shows Paused (got ${await getStatus()})`);
  t.assert(paused1Ms >= lap1Ms - 200, `paused time not behind lap1 (paused=${paused1Ms} lap1=${lap1Ms})`);

  // RESUME continues from paused value (does not restart from zero)
  await btn('start').click();
  const resumed = await pollClockAtLeast(paused2Ms + 900, 8000);
  t.note(`after resume >=paused+0.9s: ${resumed.text} (${resumed.ms}ms)`);
  t.assert(resumed.ms >= paused2Ms + 900, `resume continues from paused value: ${paused2Text} -> ${resumed.text}`);
  t.assert(resumed.ms > paused2Ms + 500, 'resumed clock did not reset to near-zero');

  // LAP 2 later than Lap 1
  await btn('lap').click();
  await t.page.waitForTimeout(300);
  laps = await getLaps();
  t.note(`after Lap2: ${JSON.stringify(laps)}`);
  t.assert(laps.length === 2, `exactly 2 laps after second Lap (got ${laps.length})`);
  t.assert(laps.length === 2 && /^Lap 2\s*[—-]/.test(laps[1]), `lap2 label correct (got ${laps[1]})`);
  const lap2Ms = laps.length === 2 ? parseClock((laps[1].match(/(\d+:[0-5]\d\.\d)\s*$/) || [])[1]) : NaN;
  t.assert(Number.isFinite(lap2Ms) && lap2Ms > lap1Ms + 800, `lap2 time ${lap2Ms}ms > lap1 ${lap1Ms}ms by >0.8s`);

  // RESET clears clock and laps
  await btn('reset').click();
  await t.page.waitForTimeout(300);
  const resetText = await getClockText();
  const resetLaps = await getLaps();
  const resetStatus = await getStatus();
  t.note(`after Reset: clock=${resetText} laps=${JSON.stringify(resetLaps)} status=${resetStatus}`);
  t.assert(resetText === '00:00.0', `clock back to 00:00.0 after Reset (got ${resetText})`);
  t.assert(resetLaps.length === 0, `laps cleared after Reset (got ${resetLaps.length})`);
  t.assert(/reset/i.test(resetStatus), `status shows Reset (got ${resetStatus})`);

  // SECOND RUN after Reset works (custom sequence, proves reusable)
  await btn('start').click();
  const secondRun = await pollClockAtLeast(900, 8000);
  t.note(`second run after Reset: ${secondRun.text} (${secondRun.ms}ms) status=${await getStatus()}`);
  t.assert(secondRun.ms >= 900, `stopwatch runs again after Reset to >=0.9s (got ${secondRun.text})`);
  await btn('pause').click();
  await t.page.waitForTimeout(200);
  t.assert(/paused/i.test(await getStatus()), `status Paused at end (got ${await getStatus()})`);
}
