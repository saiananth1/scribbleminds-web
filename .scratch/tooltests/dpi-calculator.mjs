export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/DPI/i.test(heading), `heading mentions DPI: "${heading.trim()}"`);
  t.assert(/Print/i.test(heading), `heading mentions Print: "${heading.trim()}"`);

  // Verify the primary controls are present (by field name, as rendered by the workbench)
  const fieldCount = await t.page.evaluate(() => {
    const names = ['width', 'height', 'dpi'];
    return names.map((n) => !!document.querySelector(`input[name="${n}"], [data-wb-field][name="${n}"]`));
  }).catch(() => [false, false, false]);
  t.note(`fields width/height/dpi present: ${JSON.stringify(fieldCount)}`);
  t.assert(fieldCount[0], 'Width (px) input present');
  t.assert(fieldCount[1], 'Height (px) input present');
  t.assert(fieldCount[2], 'Print DPI input present');

  const bodyText0 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Width \(px\)/.test(bodyText0), 'label Width (px) visible');
  t.assert(/Height \(px\)/.test(bodyText0), 'label Height (px) visible');
  t.assert(/Print DPI/.test(bodyText0), 'label Print DPI visible');

  const calcBtn = t.page.getByRole('button', { name: /Calculate Print Size/i });
  t.assert((await calcBtn.count()) > 0, 'Calculate Print Size button present');

  async function fillField(name, value) {
    try {
      await t.fill(name, String(value));
      return true;
    } catch (e) {
      t.note(`t.fill(${name}) failed (${e.message}), trying label fallback`);
      // fallback: locate by associated label text
      const labels = { width: /Width \(px\)/i, height: /Height \(px\)/i, dpi: /Print DPI/i };
      await t.page.getByLabel(labels[name]).first().fill(String(value));
      return true;
    }
  }

  async function outputText() {
    if (typeof t.outputText === 'function') {
      const out = await t.outputText().catch(() => '');
      if (out) return out;
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
  }

  // --- Primary realistic customer case: A4 photo/print at 300 DPI ---
  // 2480 x 3508 px @ 300 DPI = 8.27 x 11.69 in = 21.00 x 29.70 cm = 210.0 x 297.0 mm
  await fillField('width', 2480);
  await fillField('height', 3508);
  await fillField('dpi', 300);

  const vals1 = await t.page.evaluate(() => {
    const g = (n) => document.querySelector(`input[name="${n}"]`)?.value ?? '';
    return { width: g('width'), height: g('height'), dpi: g('dpi') };
  }).catch(() => ({}));
  t.note(`filled values: ${JSON.stringify(vals1)}`);
  t.assert(vals1.width === '2480', `width field holds 2480 (got "${vals1.width}")`);
  t.assert(vals1.height === '3508', `height field holds 3508 (got "${vals1.height}")`);
  t.assert(vals1.dpi === '300', `dpi field holds 300 (got "${vals1.dpi}")`);

  await t.clickButton(/Calculate Print Size/i);
  // [data-wb-output] may already hold default results, so waitSettled can return
  // immediately with stale data. Poll for the expected A4-at-300 values instead.
  let out1 = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    out1 = await outputText();
    if (/8\.27/.test(out1) && /11\.69/.test(out1)) break;
  }
  const settled1 = { kind: out1 ? 'output' : 'timeout', error: await t.errorText().catch(() => '') };
  t.note(`settled1: ${settled1.kind} ${settled1.error || ''}`);
  if (!out1) {
    out1 = await t.page.evaluate(() => document.body.innerText || '');
  }
  t.note(`output1: ${out1.slice(0, 600)}`);
  t.assert(settled1.kind !== 'error', `no error on first calculate (settled=${settled1.kind})`);
  t.assert(/8\.27/.test(out1) && /11\.69/.test(out1), 'A4@300 output shows 8.27 x 11.69 inches');
  t.assert(/21\.00/.test(out1) && /29\.70/.test(out1), 'A4@300 output shows 21.00 x 29.70 cm');
  t.assert(/210\.0/.test(out1) && /297\.0/.test(out1), 'A4@300 output shows 210.0 x 297.0 mm');
  t.assert(/300\s*DPI/i.test(out1) || /21\.00/.test(out1), 'output references 300 DPI / metric result');

  // --- Second custom case: same pixels at 150 DPI should double the print size ---
  // 2480 x 3508 px @ 150 DPI = 16.53 x 23.39 in = 42.00 x 59.40 cm = 419.9 x 593.... mm
  await fillField('dpi', 150);
  await t.clickButton(/Calculate Print Size/i);
  let out2 = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    out2 = await outputText();
    if (/16\.53/.test(out2) && /23\.39/.test(out2)) break;
  }
  const settled2 = { kind: out2 ? 'output' : 'timeout', error: await t.errorText().catch(() => '') };
  t.note(`settled2: ${settled2.kind} ${settled2.error || ''}`);
  if (!out2) {
    out2 = await t.page.evaluate(() => document.body.innerText || '');
  }
  t.note(`output2: ${out2.slice(0, 600)}`);
  t.assert(settled2.kind !== 'error', `no error on second calculate (settled=${settled2.kind})`);
  t.assert(/16\.53/.test(out2) && /23\.39/.test(out2), 'A4@150 output shows doubled 16.53 x 23.39 inches');
  // 2480/150*2.54 = 41.99 cm (rounded), 3508/150*2.54 = 59.40 cm
  t.assert(/41\.99/.test(out2) && /59\.40/.test(out2), 'A4@150 output shows 41.99 x 59.40 cm');
}
