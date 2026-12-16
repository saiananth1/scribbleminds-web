export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(900);

  const h = await t.heading();
  t.note(`h1=${h}`);
  t.assert(h && /countdown/i.test(h), `heading is Countdown: ${h}`);

  const target = t.page.locator('input[data-target]');
  const clock = t.page.locator('[data-clock]');
  const status = t.page.locator('[data-status]');
  t.assert(await target.count() === 1, 'datetime-local Ends-at input present');
  t.assert(await t.page.getByRole('button', { name: 'Start Timer' }).count() >= 1, 'Start Timer button present');
  t.assert(await t.page.getByRole('button', { name: 'Pause' }).count() >= 1, 'Pause button present');
  t.assert(await t.page.getByRole('button', { name: 'Reset' }).count() >= 1, 'Reset button present');
  t.assert(await t.page.locator('.studio h2').first().textContent().then((s) => /countdown/i.test(s || '')).catch(() => false), 'studio heading Countdown');

  const initialClock = (await clock.textContent())?.trim() || '';
  t.assert(initialClock === '00:00.0', `initial clock 00:00.0 (got ${initialClock})`);

  // --- Empty validation (customer clicking Start without a date) ---
  await t.clickButton(/Start Timer/i);
  await t.page.waitForTimeout(400);
  let st = (await status.textContent())?.trim() || '';
  t.assert(/Pick a date and time first/.test(st), `empty target rejected: ${st}`);

  const fmtLocal = (d) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const parseClock = (txt) => {
    const parts = (txt || '').trim().split(':').map((x) => parseInt(x, 10));
    if (parts.some(isNaN)) return NaN;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  };

  // --- Past validation ---
  const pastMs = Date.now() - 3600_000;
  await target.fill(fmtLocal(new Date(pastMs)));
  await t.clickButton(/Start Timer/i);
  await t.page.waitForTimeout(400);
  st = (await status.textContent())?.trim() || '';
  t.assert(/already past/i.test(st), `past target rejected: ${st}`);

  // --- PRIMARY: realistic future countdown ~165s from now ---
  const targetMs = Date.now() + 165_000;
  const targetStr = fmtLocal(new Date(targetMs));
  await target.fill(targetStr);
  const inputVal = await target.inputValue();
  t.assert(inputVal === targetStr, `target input accepts custom value ${targetStr} (got ${inputVal})`);

  await t.clickButton(/Start Timer/i);

  // Poll until clock leaves placeholder (any magnitude), so we can report the actual display
  let firstTotal = NaN;
  let clockTxt = '';
  for (let i = 0; i < 25; i++) {
    clockTxt = (await clock.textContent())?.trim() || '';
    firstTotal = parseClock(clockTxt);
    if (!Number.isNaN(firstTotal) && firstTotal > 0) break;
    await t.page.waitForTimeout(300);
  }
  st = (await status.textContent())?.trim() || '';
  t.note(`after start clock=${clockTxt} status=${st}`);
  t.assert(/Counting down to/i.test(st), `status reports counting down: ${st}`);
  t.assert(firstTotal >= 160 && firstTotal <= 166, `clock shows ~02:45 for +165s target (got ${clockTxt} = ${firstTotal}s)`);
  const expectedRemaining = Math.round((targetMs - Date.now()) / 1000);
  t.assert(Math.abs(firstTotal - expectedRemaining) <= 3, `clock matches target-now (${firstTotal}s vs expected ~${expectedRemaining}s)`);

  // Clock must tick down
  await t.page.waitForTimeout(2300);
  const clock2Txt = (await clock.textContent())?.trim() || '';
  const secondTotal = parseClock(clock2Txt);
  t.assert(secondTotal < firstTotal && secondTotal >= firstTotal - 4, `clock ticked down: ${firstTotal}s -> ${secondTotal}s (${clock2Txt})`);

  // --- Pause freezes clock ---
  await t.clickButton('Pause');
  await t.page.waitForTimeout(300);
  st = (await status.textContent())?.trim() || '';
  const pausedTxt = (await clock.textContent())?.trim() || '';
  t.assert(/Paused/i.test(st), `pause status: ${st}`);
  await t.page.waitForTimeout(1300);
  const stillTxt = (await clock.textContent())?.trim() || '';
  t.assert(stillTxt === pausedTxt, `pause freezes clock (${pausedTxt} still ${stillTxt})`);

  // --- Reset restores placeholder ---
  await t.clickButton('Reset');
  await t.page.waitForTimeout(300);
  st = (await status.textContent())?.trim() || '';
  const resetTxt = (await clock.textContent())?.trim() || '';
  t.assert(/Reset/i.test(st), `reset status: ${st}`);
  t.assert(resetTxt === '00:00.0', `reset clock to 00:00.0 (got ${resetTxt})`);

  // --- Restart with still-future target resumes countdown ---
  await t.clickButton(/Start Timer/i);
  await t.page.waitForTimeout(600);
  const restartTxt = (await clock.textContent())?.trim() || '';
  const restartTotal = parseClock(restartTxt);
  st = (await status.textContent())?.trim() || '';
  t.assert(/Counting down to/i.test(st) && restartTotal > 150 && restartTotal <= 166, `restart resumes countdown (clock=${restartTxt}, status=${st})`);

  // Leave tidy
  await t.clickButton('Pause').catch(() => {});
}
