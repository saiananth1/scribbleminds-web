export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(900);

  const h = await t.heading();
  t.note(`h1=${h}`);
  t.assert(h && /metronome/i.test(h), `heading is Metronome: ${h}`);

  const studio = t.page.locator('#studio-metronome');
  const clock = studio.locator('[data-clock]');
  const status = studio.locator('[data-status]');
  const bpm = studio.locator('[data-bpm]');
  const bpmOut = studio.locator('[data-bpm-out]');
  const beats = studio.locator('[data-beats]');

  t.assert(await studio.count() === 1, 'metronome studio present');
  t.assert(await bpm.count() === 1, 'BPM range slider present');
  t.assert(await beats.count() === 1, 'Beats per bar input present');
  t.assert(await t.page.getByRole('button', { name: 'Start Metronome' }).count() >= 1, 'Start Metronome button present');
  t.assert(await t.page.getByRole('button', { name: 'Pause' }).count() >= 1, 'Pause button present');
  t.assert(await t.page.getByRole('button', { name: 'Reset' }).count() >= 1, 'Reset button present');

  const initClock = (await clock.textContent())?.trim() || '';
  const initStatus = (await status.textContent())?.trim() || '';
  const initBpm = await bpm.inputValue().catch(() => '');
  const initBeats = await beats.inputValue().catch(() => '');
  const initBpmOut = (await bpmOut.textContent())?.trim() || '';
  t.note(`initial clock=${initClock} status=${initStatus} bpm=${initBpm} bpmOut=${initBpmOut} beats=${initBeats}`);
  t.assert(initClock === '00:00.0', `initial clock placeholder 00:00.0 (got ${initClock})`);
  t.assert(/Ready/i.test(initStatus), `initial status Ready (got ${initStatus})`);
  t.assert(initBpm === '100' && initBpmOut === '100', `default BPM 100 readout (slider=${initBpm} out=${initBpmOut})`);
  t.assert(initBeats === '4', `default beats per bar 4 (got ${initBeats})`);

  // --- PRIMARY custom use case: fast 180 BPM, 3 beats/bar (waltz practice) ---
  // Set slider via evaluate + input event (the way the page listens), then beats.
  await bpm.evaluate((el) => {
    el.value = '180';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await beats.fill('3');
  await t.page.waitForTimeout(300);

  const bpmVal1 = await bpm.inputValue().catch(() => '');
  const bpmOut1 = (await bpmOut.textContent())?.trim() || '';
  const beatsVal1 = await beats.inputValue().catch(() => '');
  t.note(`custom1 bpm=${bpmVal1} out=${bpmOut1} beats=${beatsVal1}`);
  t.assert(bpmVal1 === '180', `BPM slider set to custom 180 (got ${bpmVal1})`);
  t.assert(bpmOut1 === '180', `BPM readout updates to 180 (got ${bpmOut1})`);
  t.assert(beatsVal1 === '3', `Beats per bar set to custom 3 (got ${beatsVal1})`);

  await t.clickButton(/Start Metronome/i);

  // Poll until output reflects OUR custom input (180 BPM / 3), not placeholder.
  let st = '', clk = '';
  let sawBeat1of3 = false;
  for (let i = 0; i < 20; i++) {
    st = (await status.textContent())?.trim() || '';
    clk = (await clock.textContent())?.trim() || '';
    if (st === '180 BPM' && /Beat 1 \/ 3/.test(clk)) { sawBeat1of3 = true; break; }
    await t.page.waitForTimeout(200);
  }
  t.note(`after start180 clock=${clk} status=${st}`);
  t.assert(st === '180 BPM', `status reports custom 180 BPM (got ${st})`);
  t.assert(sawBeat1of3, `clock shows Beat 1 / 3 at start (got ${clk})`);

  // Beats must advance at ~333ms and cycle 1->2->3 within 3-beat bar.
  const seen = new Set();
  if (/Beat/.test(clk)) seen.add(clk);
  const startPoll = Date.now();
  while (Date.now() - startPoll < 2200) {
    const c = (await clock.textContent())?.trim() || '';
    if (/Beat \d+ \/ 3/.test(c)) seen.add(c);
    await t.page.waitForTimeout(120);
  }
  t.note(`beats seen at 180bpm: ${[...seen].join(', ')}`);
  t.assert(seen.has('Beat 1 / 3'), 'saw Beat 1 / 3 during run');
  t.assert(seen.has('Beat 2 / 3'), 'saw Beat 2 / 3 (beat advanced)');
  t.assert(seen.has('Beat 3 / 3'), 'saw Beat 3 / 3 (full 3-beat bar cycled)');
  t.assert([...seen].every((s) => /\/ 3$/.test(s)), 'all beats show / 3 denominator (custom beats honoured, not default 4)');

  // --- Pause (stops metronome) freezes clock ---
  await t.clickButton('Pause');
  await t.page.waitForTimeout(300);
  st = (await status.textContent())?.trim() || '';
  const pausedClk = (await clock.textContent())?.trim() || '';
  t.assert(st === 'Metronome stopped.', `pause status Metronome stopped. (got ${st})`);
  await t.page.waitForTimeout(1100);
  const stillClk = (await clock.textContent())?.trim() || '';
  t.assert(stillClk === pausedClk && /Beat/.test(stillClk), `pause freezes beat clock (${pausedClk} still ${stillClk} after 1.1s at 180bpm)`);

  // --- Reset ---
  await t.clickButton('Reset');
  await t.page.waitForTimeout(300);
  st = (await status.textContent())?.trim() || '';
  clk = (await clock.textContent())?.trim() || '';
  t.note(`after reset clock=${clk} status=${st}`);
  t.assert(st === 'Reset.', `reset status (got ${st})`);
  t.assert(clk === '— BPM', `reset clock to — BPM for metronome (got ${clk})`);

  // --- Second custom run: slow 72 BPM, 4 beats/bar proves restart honours new params ---
  await bpm.evaluate((el) => {
    el.value = '72';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await beats.fill('4');
  await t.page.waitForTimeout(250);
  t.assert((await bpmOut.textContent())?.trim() === '72', `BPM readout updates to custom 72 (got ${(await bpmOut.textContent())?.trim()})`);
  t.assert((await beats.inputValue().catch(() => '')) === '4', 'beats set back to 4 for second run');

  await t.clickButton(/Start Metronome/i);
  let st2 = '', clk2 = '', sawBeat2of4 = false, sawBeat1of4 = false;
  const poll2 = Date.now();
  while (Date.now() - poll2 < 3500) {
    st2 = (await status.textContent())?.trim() || '';
    clk2 = (await clock.textContent())?.trim() || '';
    if (/Beat 1 \/ 4/.test(clk2)) sawBeat1of4 = true;
    if (/Beat 2 \/ 4/.test(clk2)) { sawBeat2of4 = true; break; }
    await t.page.waitForTimeout(150);
  }
  t.note(`second run clock=${clk2} status=${st2} saw1=${sawBeat1of4} saw2=${sawBeat2of4}`);
  t.assert(st2 === '72 BPM', `second run status reports custom 72 BPM (got ${st2})`);
  t.assert(sawBeat1of4, 'second run started at Beat 1 / 4');
  t.assert(sawBeat2of4, `second run advanced to Beat 2 / 4 at 72bpm (~833ms/beat) (got ${clk2})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // Leave tidy
  await t.clickButton('Pause').catch(() => {});
}
