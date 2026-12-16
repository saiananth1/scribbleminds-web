export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Color Tint\s*&\s*Shade Scale Generator/i.test(h), `right heading present: ${h.trim()}`);

  const colorCount = await t.page.locator('input[name="base"][type="color"]').count();
  t.assert(colorCount > 0, 'brand base hex color input (name=base) present');
  const btnCount = await t.page.getByRole('button', { name: 'Generate Palette' }).count();
  t.assert(btnCount > 0, 'Generate Palette primary button present');
  const initialVal = await t.page.locator('input[name="base"]').first().inputValue().catch(() => '');
  t.note(`initial base value: ${initialVal}`);

  // PRIMARY real use case: custom brand colour (distinct from default #2251ff)
  const custom = '#e63946';
  let filled = false;
  try {
    await t.fill('base', custom);
    filled = true;
  } catch (e) {
    t.note(`t.fill failed: ${String(e).slice(0, 200)}`);
  }
  let valAfter = await t.page.locator('input[name="base"]').first().inputValue().catch(() => '');
  t.note(`value after t.fill: ${valAfter}`);
  if (valAfter.toLowerCase() !== custom) {
    // Fallback: set the color input like a picker choice and fire events
    await t.page.evaluate((v) => {
      const el = document.querySelector('input[name="base"][type="color"]');
      if (el) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, custom);
    valAfter = await t.page.locator('input[name="base"]').first().inputValue().catch(() => '');
    t.note(`value after evaluate fallback: ${valAfter}`);
  }
  t.assert(valAfter.toLowerCase() === custom, `base color input set to custom ${custom} (got ${valAfter})`);

  // Run the way a customer would
  await t.clickButton('Generate Palette');

  // Poll until output reflects OUR custom input (default output may be pre-rendered)
  const expected500 = '--color-500: #E63946';
  let out = '';
  let sawCustom = false;
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    // also fall back to full page text of output panel if data-wb-output is table-only
    if (!out.includes('#E63946') && !out.includes('#e63946')) {
      const panel = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? el.textContent || '' : '';
      }).catch(() => '');
      if (panel) out = panel;
    }
    if (out.includes(expected500) || out.toUpperCase().includes(expected500.toUpperCase())) { sawCustom = true; break; }
    const err = await t.errorText();
    if (err) { t.note(`error while polling: ${err}`); break; }
    await t.page.waitForTimeout(400);
  }
  t.note(`output excerpt: ${out.slice(0, 600)}`);
  t.assert(sawCustom, `output contains custom base ${expected500}`);
  t.assert(/--color-100:\s*#FBDBDE/i.test(out), 'output contains --color-100 tint #FBDBDE for #e63946');
  t.assert(/--color-300:\s*#F39CA3/i.test(out), 'output contains --color-300 tint #F39CA3 for #e63946');
  t.assert(/--color-700:\s*#96252E/i.test(out), 'output contains --color-700 shade #96252E for #e63946');
  t.assert(/--color-900:\s*#4A1216/i.test(out), 'output contains --color-900 shade #4A1216 for #e63946');
  t.assert(!/--color-500:\s*#2251FF/i.test(out), 'output no longer shows default --color-500 #2251FF');
  const metaText = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  t.note(`meta: ${metaText}`);
  t.assert(/5-step tonal ramp from #E63946/i.test(metaText || out), 'meta line shows 5-step tonal ramp from custom base');

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error (got: ${errFinal})`);

  // Optional download if offered (text/code tools may not offer one) — not required
  const dl = await t.saveDownloads();
  if (dl.length) {
    t.note(`downloads: ${JSON.stringify(dl)}`);
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
  } else {
    t.note('no download offered; verified via output text (code format)');
  }
}
