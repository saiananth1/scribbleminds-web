export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CSS Box Shadow Generator/i.test(heading), `heading is CSS Box Shadow Generator: "${heading.trim()}"`);

  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  }).catch(() => ({ names: [], labels: [], btns: [] }));
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('x'), 'has x (Offset X) field');
  t.assert(fields.names.includes('y'), 'has y (Offset Y) field');
  t.assert(fields.names.includes('blur'), 'has blur field');
  t.assert(fields.names.includes('spread'), 'has spread field');
  t.assert(fields.names.includes('color'), 'has color field');
  t.assert(fields.names.includes('opacity'), 'has opacity field');
  t.assert(fields.labels.some((l) => /Offset X/i.test(l)), 'label Offset X present');
  t.assert(fields.labels.some((l) => /Offset Y/i.test(l)), 'label Offset Y present');
  t.assert(fields.labels.some((l) => /Blur/i.test(l)), 'label Blur present');
  t.assert(fields.labels.some((l) => /Spread/i.test(l)), 'label Spread present');
  t.assert(fields.labels.some((l) => /Shadow color/i.test(l)), 'label Shadow color present');
  t.assert(fields.labels.some((l) => /Opacity/i.test(l)), 'label Opacity present');
  t.assert(fields.btns.some((b) => /Generate Shadow/i.test(b)), 'Generate Shadow button present');

  async function readOutput() {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out || !/box-shadow/i.test(out)) {
      try { out = (await t.page.evaluate(() => document.body.innerText || '')) || out; } catch {}
    }
    return out.replace(/\s+/g, ' ');
  }
  async function waitForText(needle, timeoutMs = 12000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(250);
    }
    return out;
  }

  // PRIMARY real use case: warm elevated card shadow, custom values distinct from defaults (0,12,28,-4,#051c2c,0.22)
  // x=8 y=18 blur=40 spread=2 color=#ff5733 (255,87,51) opacity=0.35
  const expected1 = 'box-shadow: 8px 18px 40px 2px rgba(255, 87, 51, 0.35);';
  await t.fill('x', '8');
  await t.fill('y', '18');
  await t.fill('blur', '40');
  await t.fill('spread', '2');
  await t.fill('color', '#ff5733');
  await t.fill('opacity', '0.35');

  const vals1 = await t.page.evaluate(() => ({
    x: document.querySelector('input[name="x"]')?.value,
    y: document.querySelector('input[name="y"]')?.value,
    blur: document.querySelector('input[name="blur"]')?.value,
    spread: document.querySelector('input[name="spread"]')?.value,
    color: document.querySelector('input[name="color"]')?.value,
    opacity: document.querySelector('input[name="opacity"]')?.value,
  })).catch(() => ({}));
  t.note(`filled1: ${JSON.stringify(vals1)}`);
  t.assert(vals1.x === '8' && vals1.y === '18' && vals1.blur === '40' && vals1.spread === '2', 'custom numeric values entered in fields');
  t.assert((vals1.color || '').toLowerCase() === '#ff5733', `custom color entered: ${vals1.color}`);
  t.assert(vals1.opacity === '0.35', `custom opacity entered: ${vals1.opacity}`);

  await t.clickButton(/Generate Shadow/i);
  const settled1 = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled1: ${settled1.kind} ${settled1.error || ''}`);
  let out1 = await waitForText(expected1, 12000);
  t.note(`output1 excerpt: ${out1.slice(0, 900)}`);
  const raw1 = await t.outputText().catch(() => '');
  t.note(`raw output1: ${(raw1 || '').slice(0, 500)}`);

  t.assert(settled1.kind !== 'error', `no tool error on first generate (settled=${settled1.kind})`);
  t.assert(!((await t.errorText())), `no error text after first generate${(await t.errorText()) ? ': ' + (await t.errorText()) : ''}`);
  t.assert(out1.includes(expected1), `output contains exact expected "${expected1}"`);
  t.assert(/box-shadow:/i.test(out1), 'output contains box-shadow declaration');
  t.assert(/8px 18px 40px 2px/.test(out1), 'output contains 8px 18px 40px 2px offsets/blur/spread');
  t.assert(/rgba\(255,\s*87,\s*51,\s*0\.35\)/.test(out1), 'output contains rgba(255, 87, 51, 0.35) from #ff5733 at 0.35 opacity');
  t.assert(!out1.includes('box-shadow: 0px 12px 28px -4px'), 'result is not the default shadow');

  // SECOND real use case: negative X, tighter blur, blue shadow
  // x=-6 y=24 blur=16 spread=0 color=#1a73e8 (26,115,232) opacity=0.5
  const expected2 = 'box-shadow: -6px 24px 16px 0px rgba(26, 115, 232, 0.5);';
  await t.fill('x', '-6');
  await t.fill('y', '24');
  await t.fill('blur', '16');
  await t.fill('spread', '0');
  await t.fill('color', '#1a73e8');
  await t.fill('opacity', '0.5');
  const vals2 = await t.page.evaluate(() => ({
    x: document.querySelector('input[name="x"]')?.value,
    color: document.querySelector('input[name="color"]')?.value,
    opacity: document.querySelector('input[name="opacity"]')?.value,
  })).catch(() => ({}));
  t.note(`filled2: ${JSON.stringify(vals2)}`);
  await t.clickButton(/Generate Shadow/i);
  await t.waitSettled(15000).catch(() => {});
  let out2 = await waitForText(expected2, 12000);
  t.note(`output2 excerpt: ${out2.slice(0, 900)}`);
  t.assert(out2.includes(expected2), `second output contains exact expected "${expected2}"`);
  t.assert(/rgba\(26,\s*115,\s*232,\s*0\.5\)/.test(out2), 'second output contains rgba(26, 115, 232, 0.5)');
  t.assert(!((await t.errorText())), 'no error text after second generate');

  // Downloads are not expected for this text/CSS tool, but capture if present
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  const dl = await t.saveDownloads().catch(() => []);
  if (dl.length) t.note(`downloads: ${JSON.stringify(dl)}`);
}
