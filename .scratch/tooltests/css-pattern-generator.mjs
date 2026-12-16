export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/CSS Pattern Generator/i.test(heading), `heading is CSS Pattern Generator: "${heading.trim()}"`);

  // --- Controls present ---
  const controls = await t.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const sel = q('select[name="pattern"]');
    return {
      hasPattern: !!sel,
      patternOptions: sel ? [...sel.options].map(o => o.value) : [],
      foreground: q('input[name="foreground"]')?.getAttribute('type') || '',
      background: q('input[name="background"]')?.getAttribute('type') || '',
      sizeType: q('input[name="size"]')?.getAttribute('type') || '',
      sizeValue: q('input[name="size"]')?.value || '',
      runButton: [...document.querySelectorAll('button')].some(b => /CSS Pattern Generator/i.test(b.textContent || '')),
      trySample: [...document.querySelectorAll('button')].some(b => /Try sample/i.test(b.textContent || '')),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.hasPattern, 'pattern select present');
  t.assert(['stripes','checkerboard','dots','grid'].every(v => controls.patternOptions.includes(v)), `pattern options include stripes/checkerboard/dots/grid: ${controls.patternOptions.join(',')}`);
  t.assert(controls.foreground === 'color', `foreground is a color input: ${controls.foreground}`);
  t.assert(controls.background === 'color', `background is a color input: ${controls.background}`);
  t.assert(controls.sizeType === 'number', `size is a number input: ${controls.sizeType}`);
  t.assert(controls.runButton, 'primary "CSS Pattern Generator" button present');

  async function setField(name, value) {
    // Preferred: harness fill by name (handles SELECT via selectOption).
    try { await t.fill(name, value); } catch (e) { t.note(`t.fill(${name}) threw: ${String(e).slice(0,200)}`); }
    const current = await t.page.evaluate((n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '';
    }, name).catch(() => '');
    if (String(current).toLowerCase() !== String(value).toLowerCase()) {
      // Fallback for color inputs: set value + dispatch input/change like a picker would.
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`[name="${n}"]`);
        if (!el) return;
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, [name, String(value)]);
      await t.page.waitForTimeout(300);
      const after = await t.page.evaluate((n) => document.querySelector(`[name="${n}"]`)?.value || '', name).catch(() => '');
      t.note(`setField fallback ${name}=${value} current=${current} after=${after}`);
    }
    return current;
  }

  async function clickPrimaryIfPresent(label) {
    const btn = t.page.getByRole('button', { name: /CSS Pattern Generator/i }).first();
    const count = await btn.count().catch(() => 0);
    if (count > 0) {
      try { await btn.click({ timeout: 5000 }); t.note(`clicked primary button for ${label}`); }
      catch (e) { t.note(`primary button click failed for ${label}: ${String(e).slice(0,200)}`); }
    } else {
      t.note(`no primary button found for ${label} (live-run only)`);
    }
  }

  async function pollOutput(needles, timeoutMs = 15000) {
    const started = Date.now();
    let out = '';
    while (Date.now() - started < timeoutMs) {
      out = await t.outputText().catch(async () =>
        t.page.evaluate(() => document.querySelector('[data-wb-output]')?.textContent || '').catch(() => ''));
      const low = (out || '').toLowerCase();
      if (needles.every(n => low.includes(n.toLowerCase()))) return out;
      await t.page.waitForTimeout(400);
    }
    return out || '';
  }

  // --- PRIMARY CUSTOM USE CASE 1: rose dots on cream, size 36 ---
  // defaults are stripes / #2251ff / #ffffff / 24, so all of these are custom.
  await setField('pattern', 'dots');
  await setField('foreground', '#e11d48');
  await setField('background', '#fef3c7');
  await setField('size', '36');
  await clickPrimaryIfPresent('dots');

  const out1 = await pollOutput(['#e11d48', '#fef3c7', 'radial-gradient(circle', '36px 36px']);
  t.note(`output1: ${JSON.stringify((out1 || '').slice(0, 500))}`);
  t.assert(out1.includes('#e11d48'), 'dots output contains custom foreground #e11d48');
  t.assert(out1.includes('#fef3c7'), 'dots output contains custom background #fef3c7');
  t.assert(/radial-gradient\(circle, #e11d48 6px, transparent 9px\)/i.test(out1), 'dots output has radial-gradient(circle, #e11d48 6px, transparent 9px) for size 36');
  t.assert(out1.includes('background-size: 36px 36px'), 'dots output has background-size: 36px 36px');
  t.assert(out1.includes('background-color: #fef3c7'), 'dots output has background-color: #fef3c7');
  t.assert(out1.includes('.pattern'), 'dots output wrapped in .pattern selector');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after dots generation${err1 ? ': ' + err1 : ''}`);

  // --- CUSTOM USE CASE 2: switch pattern type to checkerboard, teal on ice, size 20 ---
  await setField('pattern', 'checkerboard');
  await setField('foreground', '#0f766e');
  await setField('background', '#ecfeff');
  await setField('size', '20');
  await clickPrimaryIfPresent('checkerboard');

  const out2 = await pollOutput(['#0f766e', '#ecfeff', 'repeating-conic-gradient', '40px 40px']);
  t.note(`output2: ${JSON.stringify((out2 || '').slice(0, 500))}`);
  t.assert(out2.includes('#0f766e'), 'checkerboard output contains custom foreground #0f766e');
  t.assert(out2.includes('#ecfeff'), 'checkerboard output contains custom background #ecfeff');
  t.assert(/repeating-conic-gradient\(#0f766e 0% 25%, #ecfeff 0% 50%\) 0 0 \/ 40px 40px/i.test(out2), 'checkerboard output has repeating-conic-gradient(#0f766e 0% 25%, #ecfeff 0% 50%) 0 0 / 40px 40px (size 20 x2)');
  t.assert(!/radial-gradient/.test(out2), 'checkerboard output no longer shows dots radial-gradient (pattern switch worked)');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after checkerboard generation${err2 ? ': ' + err2 : ''}`);

  await t.screenshot().catch(() => {});
}
