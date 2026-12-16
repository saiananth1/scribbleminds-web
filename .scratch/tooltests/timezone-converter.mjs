export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/time zone converter/i.test(heading), `heading is Time Zone Converter: ${heading}`);

  // Inventory controls
  const controls = await t.page.evaluate(() => {
    const fields = [...document.querySelectorAll('[data-workbench-tool] input, [data-workbench-tool] select, [data-workbench-tool] textarea')]
      .map((el) => `${el.tagName.toLowerCase()} name=${el.getAttribute('name') || ''} id=${el.id || ''} value=${el.value || ''}`);
    const buttons = [...document.querySelectorAll('[data-workbench-tool] button')].map((b) => (b.textContent || '').trim());
    return { fields, buttons };
  }).catch((e) => ({ fields: [`err:${e}`], buttons: [] }));
  t.note(`controls fields=${JSON.stringify(controls.fields)} buttons=${JSON.stringify(controls.buttons)}`);
  t.assert(controls.fields.some((f) => f.includes('name=input')), 'has input (datetime) field');
  t.assert(controls.fields.some((f) => f.includes('name=fromZone')), 'has fromZone select');
  t.assert(controls.fields.some((f) => f.includes('name=toZone')), 'has toZone select');
  t.assert(controls.buttons.some((b) => /time zone converter/i.test(b)), 'has primary Time Zone Converter button');

  const getCombined = async () => {
    const out = await t.outputText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    const err = await t.errorText().catch(() => '');
    return { out, meta, err, combined: `${meta}\n${out}` };
  };

  const pollFor = async (label, predicate, timeoutMs = 20000) => {
    const start = Date.now();
    let last = { out: '', meta: '', err: '', combined: '' };
    while (Date.now() - start < timeoutMs) {
      last = await getCombined();
      if (predicate(last.combined, last)) {
        t.note(`poll ok ${label} after ${Date.now() - start}ms meta=${last.meta.slice(0, 300)}`);
        return last;
      }
      if (last.err) {
        t.note(`poll error ${label}: ${last.err}`);
        // keep waiting a bit in case transient, but record
      }
      await t.page.waitForTimeout(400);
    }
    t.note(`poll timeout ${label} lastMeta=${last.meta.slice(0, 300)} lastOut=${last.out.slice(0, 500)} err=${last.err}`);
    return last;
  };

  // --- Primary custom conversion ---
  // 2026-01-15T09:00 in America/New_York (EST, UTC-5) = 14:00 UTC = 19:30 Asia/Kolkata (UTC+5:30), Thu 15/01/2026
  await t.fill('input', '2026-01-15T09:00');
  await t.fill('fromZone', 'America/New_York');
  await t.fill('toZone', 'Asia/Kolkata');
  const clicked1 = await t.page.getByRole('button', { name: 'Time Zone Converter' }).count().catch(() => 0);
  t.assert(clicked1 > 0, 'primary run button present for click');
  if (clicked1 > 0) {
    try { await t.clickButton('Time Zone Converter'); t.note('clicked primary button (1)'); }
    catch (e) { t.note(`clickButton(1) failed: ${String(e).slice(0, 200)}`); }
  }

  const r1 = await pollFor('first conversion 19:30', (c) => c.includes('19:30') && c.includes('America/New_York'));
  t.assert(r1.combined.includes('19:30:00'), `first: output contains 19:30:00 in target zone (got: ${r1.combined.slice(0, 600)})`);
  t.assert(r1.combined.includes('2026-01-15T09:00 in America/New_York'), `first: meta echoes custom wall time + from zone (got: ${r1.meta.slice(0, 300)})`);
  t.assert(r1.combined.includes('Asia/Kolkata'), 'first: output mentions Asia/Kolkata');
  t.assert(r1.combined.includes('15/01/2026'), 'first: output date 15/01/2026');
  t.assert(r1.combined.includes('14:00:00') && /UTC/.test(r1.combined), 'first: UTC row is 14:00:00 UTC');
  t.assert(!r1.err, `first: no tool error (err=${r1.err || 'none'})`);

  // --- Second custom conversion crossing midnight ---
  // 2026-01-15T20:00 America/New_York = 2026-01-16T01:00Z = Fri 16/01/2026 06:30 Asia/Kolkata
  await t.fill('input', '2026-01-15T20:00');
  // zones already set, but re-assert them like a customer would leave them
  await t.fill('fromZone', 'America/New_York');
  await t.fill('toZone', 'Asia/Kolkata');
  if (clicked1 > 0) {
    try { await t.clickButton('Time Zone Converter'); t.note('clicked primary button (2)'); }
    catch (e) { t.note(`clickButton(2) failed: ${String(e).slice(0, 200)}`); }
  }
  const r2 = await pollFor('second conversion 06:30 next day', (c) => c.includes('06:30') && c.includes('16/01/2026'));
  t.assert(r2.combined.includes('06:30:00'), `second: output contains 06:30:00 (got: ${r2.combined.slice(0, 600)})`);
  t.assert(r2.combined.includes('16/01/2026'), 'second: output date rolled to 16/01/2026');
  t.assert(r2.combined.includes('2026-01-15T20:00 in America/New_York'), `second: meta echoes second custom input (got: ${r2.meta.slice(0, 300)})`);
  t.assert(r2.combined.includes('2026-01-16 01:00:00 UTC'), `second: UTC row is 2026-01-16 01:00:00 UTC (got: ${r2.combined.slice(0, 600)})`);
  t.assert(!r2.combined.includes('19:30:00'), 'second: stale 19:30 output replaced');
  t.assert(!r2.err, `second: no tool error (err=${r2.err || 'none'})`);

  t.note(`final meta: ${r2.meta}`);
  t.note(`final output: ${r2.out.slice(0, 800)}`);
}
