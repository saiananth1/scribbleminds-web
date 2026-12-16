export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Pomodoro Timer/i.test(h), `heading is Pomodoro Timer: ${h}`);

  const page = t.page;
  const clockSel = '#studio-pomodoro-timer [data-clock]';
  const statusSel = '#studio-pomodoro-timer [data-status]';
  const clockText = async () => (await page.locator(clockSel).textContent().catch(() => ''))?.trim() || '';
  const statusText = async () => (await page.locator(statusSel).textContent().catch(() => ''))?.trim() || '';

  // wait for studio to mount
  await page.waitForSelector('[data-focus]', { timeout: 10000 }).catch(() => {});
  t.assert(await page.locator('[data-focus]').count() > 0, 'Focus (min) input present');
  t.assert(await page.locator('[data-break]').count() > 0, 'Break (min) input present');
  t.assert(await page.getByRole('button', { name: /Start Timer/i }).count() > 0, 'Start Timer button present');
  t.assert(await page.getByRole('button', { name: /^Pause$/i }).count() > 0, 'Pause button present');
  t.assert(await page.getByRole('button', { name: /^Reset$/i }).count() > 0, 'Reset button present');

  t.note(`initial clock=${await clockText()} status=${await statusText()}`);
  t.assert((await clockText()) === '00:00.0', `initial clock 00:00.0 (got ${await clockText()})`);

  const focusVal = await page.locator('[data-focus]').inputValue().catch(() => '');
  const breakVal = await page.locator('[data-break]').inputValue().catch(() => '');
  t.note(`defaults focus=${focusVal} break=${breakVal}`);
  t.assert(focusVal === '25', `default focus 25 (got ${focusVal})`);
  t.assert(breakVal === '5', `default break 5 (got ${breakVal})`);

  // CUSTOM input: 1 min focus, 2 min break (not defaults) so tick-down is observable quickly
  await page.locator('[data-focus]').fill('1');
  await page.locator('[data-break]').fill('2');
  t.assert((await page.locator('[data-focus]').inputValue()) === '1', 'custom focus set to 1');
  t.assert((await page.locator('[data-break]').inputValue()) === '2', 'custom break set to 2');

  // START
  await t.clickButton(/Start Timer/i);
  // poll until clock reflects custom 1-min focus
  let c1 = '';
  for (let i = 0; i < 20; i++) {
    c1 = await clockText();
    if (c1 !== '00:00.0') break;
    await page.waitForTimeout(250);
  }
  const s1 = await statusText();
  t.note(`after start clock=${c1} status=${s1}`);
  t.assert(c1 === '01:00', `clock shows custom 1-min focus 01:00 after start (got ${c1})`);
  t.assert(/Focus/i.test(s1) && /cycle 1/i.test(s1), `status shows Focus cycle 1 (got ${s1})`);

  // wait for tick down (ceil seconds) - poll until != 01:00
  let c2 = c1;
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(400);
    c2 = await clockText();
    if (c2 !== '01:00') break;
  }
  t.note(`after ~ticking clock=${c2} status=${await statusText()}`);
  t.assert(/^00:(59|58)$/.test(c2), `clock ticked down from 01:00 to 00:59/58 (got ${c2})`);

  // PAUSE - clock must freeze
  await t.clickButton(/^Pause$/i);
  await page.waitForTimeout(300);
  const pausedClock = await clockText();
  const pausedStatus = await statusText();
  t.note(`paused clock=${pausedClock} status=${pausedStatus}`);
  t.assert(/Paused/i.test(pausedStatus), `status Paused after Pause (got ${pausedStatus})`);
  await page.waitForTimeout(1700);
  const pausedClock2 = await clockText();
  t.note(`paused+1.7s clock=${pausedClock2}`);
  t.assert(pausedClock2 === pausedClock, `clock frozen while paused (${pausedClock} -> ${pausedClock2})`);

  // RESET
  await t.clickButton(/^Reset$/i);
  await page.waitForTimeout(300);
  const rc = await clockText();
  const rs = await statusText();
  t.note(`after reset clock=${rc} status=${rs}`);
  t.assert(rc === '00:00.0', `clock reset to 00:00.0 (got ${rc})`);
  t.assert(/Reset/i.test(rs), `status Reset after Reset (got ${rs})`);

  // SECOND custom run after reset: classic 25 min focus must show 25:00 then tick to 24:59
  await page.locator('[data-focus]').fill('25');
  await page.locator('[data-break]').fill('5');
  await t.clickButton(/Start Timer/i);
  let c3 = '';
  for (let i = 0; i < 20; i++) {
    c3 = await clockText();
    if (c3 !== '00:00.0') break;
    await page.waitForTimeout(250);
  }
  t.note(`second run clock=${c3} status=${await statusText()}`);
  t.assert(c3 === '25:00', `second run clock 25:00 for 25-min focus (got ${c3})`);
  let c4 = c3;
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(400);
    c4 = await clockText();
    if (c4 !== '25:00') break;
  }
  t.note(`second run ticked clock=${c4}`);
  t.assert(c4 === '24:59' || c4 === '24:58', `second run ticked to 24:59/58 (got ${c4})`);

  // cleanup reset
  await t.clickButton(/^Reset$/i);
  await page.waitForTimeout(300);
  t.assert((await clockText()) === '00:00.0', `final reset clock 00:00.0 (got ${await clockText()})`);
  const err = await t.errorText().catch(() => '');
  t.note(`errorText=${err}`);
}
