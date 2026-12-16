export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/text shadow/i.test(heading), `heading mentions Text Shadow: ${heading}`);

  // Verify controls are present like a customer would see them
  const controlInfo = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('[data-wb-field]')].map((el) => ({
      name: el.getAttribute('name'),
      type: el.getAttribute('type') || el.tagName.toLowerCase(),
      value: el.value,
    }));
    const labels = [...document.querySelectorAll('.wb-field label')].map((el) => (el.textContent || '').trim());
    const runBtn = document.querySelector('[data-wb-run]');
    return { names, labels, runText: runBtn ? (runBtn.textContent || '').trim() : '' };
  });
  t.note(`controls: ${JSON.stringify(controlInfo)}`);
  t.assert(controlInfo.names.some((f) => f.name === 'x' && f.type === 'number'), 'X offset number control present');
  t.assert(controlInfo.names.some((f) => f.name === 'y' && f.type === 'number'), 'Y offset number control present');
  t.assert(controlInfo.names.some((f) => f.name === 'blur' && f.type === 'number'), 'Blur radius number control present');
  t.assert(controlInfo.names.some((f) => f.name === 'color' && f.type === 'color'), 'Shadow color control present');
  t.assert(/Generate Text Shadow/i.test(controlInfo.runText), `primary button present: ${controlInfo.runText}`);
  t.assert(controlInfo.labels.some((l) => /X offset/i.test(l)), 'X offset label visible');
  t.assert(controlInfo.labels.some((l) => /Blur radius/i.test(l)), 'Blur radius label visible');
  t.assert(controlInfo.labels.some((l) => /Shadow color/i.test(l)), 'Shadow color label visible');

  // Custom realistic values, deliberately different from defaults (2 / 3 / 6 / #051c2c)
  const custom = { x: '8', y: '12', blur: '18', color: '#d92662' };
  const expected = `text-shadow: ${custom.x}px ${custom.y}px ${custom.blur}px ${custom.color};`;
  t.note(`expected: ${expected}`);

  await t.fill('x', custom.x);
  await t.fill('y', custom.y);
  await t.fill('blur', custom.blur);
  // Color inputs can be finicky with fill(); try harness helper first, then set explicitly if needed
  try {
    await t.fill('color', custom.color);
  } catch (e) {
    t.note(`t.fill(color) failed, falling back: ${String(e).slice(0, 200)}`);
    await t.page.evaluate((val) => {
      const el = document.querySelector('input[name="color"]');
      if (el) {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, custom.color);
  }

  // Verify field values actually stuck (color may normalize case)
  const applied = await t.page.evaluate(() => {
    const get = (n) => document.querySelector(`input[name="${n}"]`)?.value || '';
    return { x: get('x'), y: get('y'), blur: get('blur'), color: get('color') };
  });
  t.note(`applied field values: ${JSON.stringify(applied)}`);
  t.assert(applied.x === custom.x, `x field set to ${custom.x} (got ${applied.x})`);
  t.assert(applied.y === custom.y, `y field set to ${custom.y} (got ${applied.y})`);
  t.assert(applied.blur === custom.blur, `blur field set to ${custom.blur} (got ${applied.blur})`);
  t.assert(applied.color.toLowerCase() === custom.color, `color field set to ${custom.color} (got ${applied.color})`);

  // If color didn't stick via fill, fix it via DOM before submitting
  if (applied.color.toLowerCase() !== custom.color) {
    await t.page.evaluate((val) => {
      const el = document.querySelector('input[name="color"]');
      if (el) {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, custom.color);
    await t.page.waitForTimeout(300);
  }

  // Run the way a customer would: click the primary action
  await t.clickButton('Generate Text Shadow');

  // Poll until output reflects OUR custom input (live-run also produces default output on load,
  // so waitSettled alone would false-positive on the placeholder/default)
  let output = '';
  let matched = false;
  for (let i = 0; i < 60; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''}\n${out ? out.textContent || '' : ''}`;
    }).catch(() => '');
    if (output.includes(expected)) { matched = true; break; }
    // also accept case-insensitive color match
    if (output.toLowerCase().includes(expected.toLowerCase())) { matched = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${output.trim().slice(0, 300)}`);
  t.assert(matched, `output contains custom CSS: ${expected}`);
  t.assert(!output.includes('text-shadow: 2px 3px 6px #051c2c'), 'output is not just the default placeholder values');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  // Copy button should accompany a text result
  const hasCopy = await t.page.evaluate(() => [...document.querySelectorAll('button')].some((b) => /copy output/i.test(b.textContent || '')));
  t.assert(hasCopy, 'Copy output action appears with the CSS result');

  t.note(`final output: ${output.trim()}`);
}
