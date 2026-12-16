export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CSS Button Generator/i.test(heading), `heading is CSS Button Generator: "${heading.trim()}"`);

  const controls = await t.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const fields = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return {
      fields,
      labels,
      btns,
      backgroundType: q('input[name="background"]')?.getAttribute('type') || '',
      foregroundType: q('input[name="foreground"]')?.getAttribute('type') || '',
      radiusType: q('input[name="radius"]')?.getAttribute('type') || '',
      paddingYType: q('input[name="paddingY"]')?.getAttribute('type') || '',
      paddingXType: q('input[name="paddingX"]')?.getAttribute('type') || '',
      shadowType: q('input[name="shadow"]')?.getAttribute('type') || '',
      backgroundValue: q('input[name="background"]')?.value || '',
      foregroundValue: q('input[name="foreground"]')?.value || '',
      radiusValue: q('input[name="radius"]')?.value || '',
      paddingYValue: q('input[name="paddingY"]')?.value || '',
      paddingXValue: q('input[name="paddingX"]')?.value || '',
      shadowValue: q('input[name="shadow"]')?.value || '',
    };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls)}`);

  t.assert(controls.fields?.includes('background'), 'has background field');
  t.assert(controls.fields?.includes('foreground'), 'has foreground field');
  t.assert(controls.fields?.includes('radius'), 'has radius field');
  t.assert(controls.fields?.includes('paddingY'), 'has paddingY field');
  t.assert(controls.fields?.includes('paddingX'), 'has paddingX field');
  t.assert(controls.fields?.includes('shadow'), 'has shadow field');
  t.assert(controls.backgroundType === 'color', `background is color input: ${controls.backgroundType}`);
  t.assert(controls.foregroundType === 'color', `foreground is color input: ${controls.foregroundType}`);
  t.assert(controls.radiusType === 'number', `radius is number input: ${controls.radiusType}`);
  t.assert(controls.paddingYType === 'number', `paddingY is number input: ${controls.paddingYType}`);
  t.assert(controls.paddingXType === 'number', `paddingX is number input: ${controls.paddingXType}`);
  t.assert(controls.shadowType === 'number', `shadow is number input: ${controls.shadowType}`);
  t.assert(controls.btns?.some((b) => /CSS Button Generator/i.test(b)), 'primary "CSS Button Generator" button present');

  async function setField(name, value) {
    try { await t.fill(name, value); } catch (e) { t.note(`t.fill(${name}) threw: ${String(e).slice(0, 200)}`); }
    let current = await t.page.evaluate((n) => document.querySelector(`[name="${n}"]`)?.value || '', name).catch(() => '');
    if (String(current).toLowerCase() !== String(value).toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`[name="${n}"]`);
        if (!el) return;
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, [name, String(value)]);
      await t.page.waitForTimeout(300);
      current = await t.page.evaluate((n) => document.querySelector(`[name="${n}"]`)?.value || '', name).catch(() => '');
      t.note(`setField fallback ${name}=${value} after=${current}`);
    }
    return current;
  }

  async function clickPrimaryIfPresent(label) {
    const btn = t.page.getByRole('button', { name: /CSS Button Generator/i }).first();
    const count = await btn.count().catch(() => 0);
    if (count > 0) {
      try { await btn.click({ timeout: 5000 }); t.note(`clicked primary button for ${label}`); }
      catch (e) { t.note(`primary click failed for ${label}: ${String(e).slice(0, 200)}`); }
    } else {
      t.note(`no primary button for ${label} (live-run only)`);
    }
  }

  async function pollOutput(needles, timeoutMs = 15000) {
    const started = Date.now();
    let out = '';
    while (Date.now() - started < timeoutMs) {
      out = await t.outputText().catch(() => '');
      if (!out) {
        out = await t.page.evaluate(() => document.querySelector('[data-wb-output]')?.textContent || '').catch(() => '');
      }
      const low = (out || '').toLowerCase();
      if (needles.every((n) => low.includes(n.toLowerCase()))) return out;
      await t.page.waitForTimeout(400);
    }
    return out || '';
  }

  async function readVals() {
    return t.page.evaluate(() => ({
      background: document.querySelector('input[name="background"]')?.value || '',
      foreground: document.querySelector('input[name="foreground"]')?.value || '',
      radius: document.querySelector('input[name="radius"]')?.value || '',
      paddingY: document.querySelector('input[name="paddingY"]')?.value || '',
      paddingX: document.querySelector('input[name="paddingX"]')?.value || '',
      shadow: document.querySelector('input[name="shadow"]')?.value || '',
    })).catch(() => ({}));
  }

  // PRIMARY CUSTOM USE CASE 1: warm orange checkout CTA, dark text, large pill, generous padding, deep shadow
  // All distinct from defaults (#2251ff / #ffffff / 10 / 12 / 24 / 8)
  // bg #ff6b35, fg #1a1a2e, radius 28, paddingY 16, paddingX 36, shadow 12
  // Expected: padding: 16px 36px; border-radius: 28px; background: #ff6b35; color: #1a1a2e; box-shadow: 0 12px 24px rgba(5, 28, 44, 0.18);
  await setField('background', '#ff6b35');
  await setField('foreground', '#1a1a2e');
  await setField('radius', '28');
  await setField('paddingY', '16');
  await setField('paddingX', '36');
  await setField('shadow', '12');

  const vals1 = await readVals();
  t.note(`filled1: ${JSON.stringify(vals1)}`);
  t.assert((vals1.background || '').toLowerCase() === '#ff6b35', `custom background entered: ${vals1.background}`);
  t.assert((vals1.foreground || '').toLowerCase() === '#1a1a2e', `custom foreground entered: ${vals1.foreground}`);
  t.assert(vals1.radius === '28' && vals1.paddingY === '16' && vals1.paddingX === '36' && vals1.shadow === '12', 'custom numeric values entered (radius/padding/shadow)');

  await clickPrimaryIfPresent('orange CTA');
  const settled1 = await t.waitSettled(8000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled1: ${settled1.kind} ${settled1.error || ''}`);

  const out1 = await pollOutput(['#ff6b35', '#1a1a2e', 'padding: 16px 36px', 'border-radius: 28px', '0 12px 24px']);
  t.note(`output1: ${JSON.stringify((out1 || '').slice(0, 800))}`);

  t.assert(out1.includes('#ff6b35'), 'output1 contains custom background #ff6b35');
  t.assert(out1.includes('#1a1a2e'), 'output1 contains custom foreground #1a1a2e (color:)');
  t.assert(/background:\s*#ff6b35/i.test(out1), 'output1 has background: #ff6b35 declaration');
  t.assert(/color:\s*#1a1a2e/i.test(out1), 'output1 has color: #1a1a2e declaration');
  t.assert(out1.includes('padding: 16px 36px'), 'output1 has padding: 16px 36px');
  t.assert(out1.includes('border-radius: 28px'), 'output1 has border-radius: 28px');
  t.assert(out1.includes('box-shadow: 0 12px 24px rgba(5, 28, 44, 0.18)'), 'output1 has box-shadow: 0 12px 24px rgba(5, 28, 44, 0.18) for shadow 12');
  t.assert(/\.btn\s*\{/.test(out1), 'output1 wrapped in .btn selector');
  t.assert(/\.btn:hover/.test(out1), 'output1 includes .btn:hover state');
  t.assert(!out1.includes('#2251ff'), 'output1 is not default background #2251ff');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after orange CTA${err1 ? ': ' + err1 : ''}`);

  // SECOND CUSTOM USE CASE 2: flat blue secondary button, no shadow, small radius
  // bg #1d4ed8, fg #ffffff, radius 4, paddingY 10, paddingX 20, shadow 0 -> box-shadow: none;
  await setField('background', '#1d4ed8');
  await setField('foreground', '#ffffff');
  await setField('radius', '4');
  await setField('paddingY', '10');
  await setField('paddingX', '20');
  await setField('shadow', '0');

  const vals2 = await readVals();
  t.note(`filled2: ${JSON.stringify(vals2)}`);
  t.assert((vals2.background || '').toLowerCase() === '#1d4ed8', `second background entered: ${vals2.background}`);
  t.assert(vals2.radius === '4' && vals2.paddingY === '10' && vals2.paddingX === '20' && vals2.shadow === '0', 'second numeric values entered');

  await clickPrimaryIfPresent('flat blue');
  await t.waitSettled(8000).catch(() => {});

  const out2 = await pollOutput(['#1d4ed8', 'padding: 10px 20px', 'border-radius: 4px', 'box-shadow: none']);
  t.note(`output2: ${JSON.stringify((out2 || '').slice(0, 800))}`);

  t.assert(out2.includes('#1d4ed8'), 'output2 contains custom background #1d4ed8');
  t.assert(/background:\s*#1d4ed8/i.test(out2), 'output2 has background: #1d4ed8 declaration');
  t.assert(/color:\s*#ffffff/i.test(out2), 'output2 has color: #ffffff declaration');
  t.assert(out2.includes('padding: 10px 20px'), 'output2 has padding: 10px 20px');
  t.assert(out2.includes('border-radius: 4px'), 'output2 has border-radius: 4px');
  t.assert(out2.includes('box-shadow: none'), 'output2 has box-shadow: none for shadow 0');
  t.assert(!out2.includes('#ff6b35'), 'output2 no longer shows first orange background (values switched)');
  t.assert(!out2.includes('0 12px 24px'), 'output2 no longer shows first shadow');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after flat blue${err2 ? ': ' + err2 : ''}`);

  // Text/CSS tool: download not expected, but capture if present like a customer might
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  const dl = await t.saveDownloads().catch(() => []);
  if (dl.length) t.note(`downloads: ${JSON.stringify(dl)}`);

  await t.screenshot().catch(() => {});
}
