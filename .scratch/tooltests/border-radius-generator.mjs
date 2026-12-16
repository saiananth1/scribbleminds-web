export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Border Radius/i.test(heading), `heading mentions Border Radius: "${heading}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText.slice(0, 5000)).catch(() => '');
  t.assert(/Top-Left/i.test(bodyText), 'Top-Left (px) field label present');
  t.assert(/Top-Right/i.test(bodyText), 'Top-Right (px) field label present');
  t.assert(/Bottom-Right/i.test(bodyText), 'Bottom-Right (px) field label present');
  t.assert(/Bottom-Left/i.test(bodyText), 'Bottom-Left (px) field label present');

  const btnCount = await t.page.getByRole('button', { name: /Generate Radius/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary "Generate Radius" button present (count=${btnCount})`);

  // Realistic asymmetric card/blob radii (not the 16/16/16/16 defaults):
  // TL large rounded, TR small, BR very large, BL sharp.
  const expected = {
    tl: '24',
    tr: '8',
    br: '32',
    bl: '4',
  };
  const expectedCss = 'border-radius: 24px 8px 32px 4px;';

  // Inspect fields for diagnostics, then fill via harness fill(name) helper.
  const fieldInfo = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field]')].map((el) => ({
      name: el.name,
      type: el.type || el.tagName,
      value: el.value,
    })),
  ).catch(() => []);
  t.note(`fields before fill: ${JSON.stringify(fieldInfo)}`);

  for (const [name, value] of Object.entries(expected)) {
    let filled = false;
    try {
      await t.fill(name, value);
      filled = true;
    } catch (e) {
      t.note(`t.fill(${name}) failed: ${String(e).slice(0, 200)}`);
    }
    if (!filled) {
      // Fallback by id / data-wb-field name selector
      try {
        await t.page.locator(`[data-wb-field][name="${name}"], input[name="${name}"], input[id="${name}"]`).first().fill(value);
        filled = true;
      } catch (e) {
        t.note(`fallback fill(${name}) failed: ${String(e).slice(0, 200)}`);
      }
    }
    t.assert(filled, `filled field ${name}=${value}`);
  }

  // Verify read-back before running
  for (const [name, value] of Object.entries(expected)) {
    const actual = await t.page.evaluate(
      (n) => {
        const el = document.querySelector(`[data-wb-field][name="${n}"], input[name="${n}"], input[id="${n}"]`);
        return el ? String(el.value) : null;
      },
      name,
    ).catch(() => null);
    t.assert(actual === value, `field ${name} read-back is ${value} (got ${actual})`);
  }

  // Run the way a customer would: click the primary action button.
  // (Tool may also live-update; clicking explicitly is still the primary flow.)
  try {
    await t.clickButton(/Generate Radius/i);
    t.note('clicked Generate Radius');
  } catch (e) {
    t.note(`clickButton(Generate Radius) failed, trying raw locator: ${String(e).slice(0, 200)}`);
    await t.page.locator('[data-wb-run], button[type="submit"]').first().click();
  }

  // Wait until the output stage contains the exact expected CSS.
  let output = '';
  try {
    await t.page.waitForFunction(
      (exp) => {
        const out = document.querySelector('[data-wb-output]');
        return out && (out.textContent || '').includes(exp);
      },
      expectedCss,
      { timeout: 15000 },
    );
  } catch (e) {
    t.note(`waitForFunction for expected CSS timed out: ${String(e).slice(0, 200)}`);
  }

  // Also let harness settled check observe output/error state
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled: ${settled.kind} ${settled.error ? 'error=' + settled.error : ''}`);

  output = await t.outputText();
  if (!output) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
  }
  t.note(`output: ${output.slice(0, 300)}`);

  t.assert(output.includes(expectedCss), `output contains exact expected "${expectedCss}" (got: "${output.trim().slice(0, 200)}")`);
  t.assert(!output.includes('border-radius: 16px 16px 16px 16px'), 'output is not the default 16px uniform radius (custom values took effect)');

  const errorText = await t.errorText().catch(() => '');
  t.assert(!errorText, `no tool error shown (got: "${errorText}")`);

  // This CSS tool has no file download in its processor (text + Copy only);
  // opportunistically check a download link if one appears, otherwise note it.
  const clickedDownload = await t.clickDownloadLink().catch(() => false);
  if (clickedDownload) {
    const downloads = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(downloads)}`);
    t.assert(downloads.length > 0 && downloads.every((d) => d.bytes > 0), 'download captured and non-empty');
  } else {
    t.note('no download link present (expected for CSS text generator; output text verified above)');
  }
}
