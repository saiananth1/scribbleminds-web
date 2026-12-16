export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Time Calculator/i.test(heading), `heading is Time Calculator: ${heading}`);

  const controlInfo = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input, select, textarea')].map((el) => ({
      tag: el.tagName,
      name: el.getAttribute('name') || '',
      id: el.id || '',
      type: el.getAttribute('type') || '',
      value: el.value,
      options: el.tagName === 'SELECT' ? [...el.options].map((o) => o.value) : undefined,
    }));
    const labels = [...document.querySelectorAll('label')].map((el) => (el.textContent || '').trim());
    const buttons = [...document.querySelectorAll('button')].map((el) => (el.textContent || '').trim()).filter(Boolean);
    return { inputs, labels, buttons };
  });
  t.note(`controls: ${JSON.stringify(controlInfo)}`);
  t.assert(controlInfo.inputs.some((i) => i.name === 'mode' || i.id === 'mode' || (i.options && i.options.includes('add'))), 'mode select (add/subtract/difference) present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'start' || i.id === 'start'), 'start time input present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'end' || i.id === 'end'), 'end time input present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'hours' || i.id === 'hours'), 'hours input present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'minutes' || i.id === 'minutes'), 'minutes input present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'seconds' || i.id === 'seconds'), 'seconds input present');
  t.assert(controlInfo.buttons.some((b) => /Time Calculator/i.test(b)), `primary action "Time Calculator" button present (buttons=${controlInfo.buttons.join(' | ')})`);

  async function snapshot(label) {
    const output = await t.outputText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    const errs = await t.page.evaluate(() => {
      const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return e ? (e.textContent || '').trim() : '';
    }).catch(() => '');
    t.note(`${label} output: ${output.slice(0, 800)}`);
    t.note(`${label} meta: ${meta}`);
    if (errs) t.note(`${label} alert/error: ${errs}`);
    return { output, meta, err: errs, combined: `${output}\n${meta}` };
  }

  async function pollFor(needle, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    let last = { output: '', meta: '', combined: '' };
    while (Date.now() < deadline) {
      last = await snapshot('poll');
      if (last.combined.includes(needle)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  async function readValues() {
    return t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"], #${n}`);
        return el ? el.value : '';
      };
      return { mode: get('mode'), start: get('start'), end: get('end'), hours: get('hours'), minutes: get('minutes'), seconds: get('seconds') };
    }).catch(() => ({}));
  }

  // ---- PRIMARY real use case: ADD ----
  // Custom realistic input (distinct from defaults 09:30 +2h30m = 12:00:00):
  // Start work 07:20, add 3h 45m 30s  =>  11:05:30
  await t.fill('mode', 'add');
  await t.fill('start', '07:20');
  await t.fill('hours', '3');
  await t.fill('minutes', '45');
  await t.fill('seconds', '30');

  let vals = await readValues();
  t.note(`after add fill: ${JSON.stringify(vals)}`);
  t.assert(vals.start === '07:20', `start set to 07:20 (got ${vals.start})`);
  t.assert(String(vals.hours) === '3', `hours set to 3 (got ${vals.hours})`);
  t.assert(String(vals.minutes) === '45', `minutes set to 45 (got ${vals.minutes})`);
  t.assert(String(vals.seconds) === '30', `seconds set to 30 (got ${vals.seconds})`);
  t.assert(vals.mode === 'add' || vals.mode === '', `mode is add (got "${vals.mode}")`);

  let clicked = false;
  try {
    await t.clickButton(/Time Calculator/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Time Calculator failed: ${String(e.message || e).slice(0, 200)}`);
  }
  t.assert(clicked, 'clicked primary Time Calculator button');

  const addResult = await pollFor('11:05:30');
  t.note(`add final combined: ${addResult.combined.slice(0, 800)}`);
  t.assert(addResult.output.length > 0 || addResult.meta.length > 0, 'add: output/meta produced text');
  t.assert(!/Enter input or click Try sample/i.test(addResult.combined), 'add: placeholder replaced by real result');
  t.assert(addResult.combined.includes('11:05:30'), 'add: 07:20 + 3h45m30s = 11:05:30 in output/meta');
  t.assert(addResult.combined.includes('Result time'), 'add: output labels "Result time"');
  t.assert(!addResult.combined.includes('12:00:00'), 'add: default 12:00:00 not shown (custom input took effect)');
  t.assert(!addResult.err, `add: no tool error (${addResult.err || 'none'})`);

  // ---- SECONDARY real use case: DIFFERENCE ----
  // 07:20 -> 11:05 = 3h 45m 0s, total 225 minutes (distinct from default 09:30->17:45 = 8h15m/495)
  await t.fill('mode', 'difference');
  await t.fill('start', '07:20');
  await t.fill('end', '11:05');

  vals = await readValues();
  t.note(`after difference fill: ${JSON.stringify(vals)}`);
  t.assert(vals.mode === 'difference', `mode set to difference (got ${vals.mode})`);
  t.assert(vals.start === '07:20', `diff start set to 07:20 (got ${vals.start})`);
  t.assert(vals.end === '11:05', `diff end set to 11:05 (got ${vals.end})`);

  clicked = false;
  try {
    await t.clickButton(/Time Calculator/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton (difference) failed: ${String(e.message || e).slice(0, 200)}`);
  }
  t.assert(clicked, 'clicked primary button for difference mode');

  const diffResult = await pollFor('225');
  t.note(`diff final combined: ${diffResult.combined.slice(0, 1000)}`);
  t.assert(diffResult.combined.includes('Difference'), 'difference: output labels Difference');
  t.assert(diffResult.combined.includes('3h 45m 0s') || (diffResult.combined.includes('3') && diffResult.combined.includes('45')), 'difference: 07:20->11:05 = 3h 45m (0s)');
  t.assert(diffResult.combined.includes('225'), 'difference: total minutes is 225');
  t.assert(diffResult.combined.includes('Total minutes'), 'difference: output has Total minutes row');
  t.assert(!diffResult.err, `difference: no tool error (${diffResult.err || 'none'})`);

  // This calculator returns text/table, not a file download.
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
