export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(heading && heading.includes('Neumorphism'), `heading mentions Neumorphism: ${heading}`);
  t.assert(heading && heading.includes('Soft-UI'), `heading mentions Soft-UI: ${heading}`);

  // Controls present with expected names/types/defaults
  const bgCount = await t.page.locator('input[name="background"]').count();
  const distCount = await t.page.locator('input[name="distance"]').count();
  t.assert(bgCount === 1, `background (surface hex) control present (count=${bgCount})`);
  t.assert(distCount === 1, `distance (elevation) control present (count=${distCount})`);

  const fieldInfo = await t.page.evaluate(() => {
    const bg = document.querySelector('input[name="background"]');
    const dist = document.querySelector('input[name="distance"]');
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    return {
      bgType: bg ? bg.getAttribute('type') : null,
      bgValue: bg ? bg.value : null,
      distType: dist ? dist.getAttribute('type') : null,
      distValue: dist ? dist.value : null,
      hasGenerate: btns.some((x) => x === 'Generate Neumorphism'),
      placeholder: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
    };
  });
  t.note(`fields=${JSON.stringify(fieldInfo)}`);
  t.assert(fieldInfo.bgType === 'color', `background is a color control (type=${fieldInfo.bgType})`);
  t.assert(fieldInfo.distType === 'number', `distance is a number control (type=${fieldInfo.distType})`);
  t.assert(fieldInfo.hasGenerate, 'primary action button "Generate Neumorphism" present');
  // Tool live-renders default CSS on load (#e0e5ec / 10px) rather than a placeholder
  t.assert(fieldInfo.placeholder.includes('#e0e5ec') && fieldInfo.placeholder.includes('10px 10px 20px'), 'initial output is default CSS (#e0e5ec, 10px/20px) before custom run');
  t.assert(!fieldInfo.placeholder.toLowerCase().includes('#cfd8ff'), 'initial output does not yet contain custom bg');

  // --- Custom realistic inputs (distinct from defaults #e0e5ec / 10) ---
  const customBg = '#cfd8ff';
  const customDist = '18';

  try {
    await t.fill('background', customBg);
  } catch (e) {
    t.note(`fill(background) failed, falling back to picker-equivalent set: ${String(e).slice(0, 200)}`);
  }
  await t.fill('distance', customDist);

  let vals = await t.page.evaluate(() => ({
    bg: document.querySelector('input[name="background"]')?.value || '',
    dist: document.querySelector('input[name="distance"]')?.value || '',
  }));
  if (vals.bg.toLowerCase() !== customBg || vals.dist !== customDist) {
    // Color pickers can't always be filled headlessly; set value + fire the
    // same input/change events a native picker fires on selection.
    await t.page.evaluate(([bg, dist]) => {
      const bgEl = document.querySelector('input[name="background"]');
      const distEl = document.querySelector('input[name="distance"]');
      if (bgEl) {
        bgEl.value = bg;
        bgEl.dispatchEvent(new Event('input', { bubbles: true }));
        bgEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (distEl) {
        distEl.value = dist;
        distEl.dispatchEvent(new Event('input', { bubbles: true }));
        distEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, [customBg, customDist]);
    vals = await t.page.evaluate(() => ({
      bg: document.querySelector('input[name="background"]')?.value || '',
      dist: document.querySelector('input[name="distance"]')?.value || '',
    }));
  }
  t.note(`values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.bg.toLowerCase() === customBg, `background set to custom ${customBg} (got ${vals.bg})`);
  t.assert(vals.dist === customDist, `distance set to custom ${customDist} (got ${vals.dist})`);

  // --- Run the primary action ---
  await t.clickButton('Generate Neumorphism');

  // Poll until output reflects OUR custom input (placeholder would false-positive waitSettled)
  const expectedBlur = 36; // distance*2
  let out = '';
  let bodyText = '';
  let matched = false;
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    const lower = out.toLowerCase();
    if (lower.includes(customBg) && lower.includes(`18px 18px ${expectedBlur}px`)) { matched = true; break; }
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const bl = bodyText.toLowerCase();
    if (bl.includes(customBg) && bl.includes(`18px 18px ${expectedBlur}px`)) { matched = true; break; }
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  if (!out) out = await t.outputText();
  t.note(`outputText=${JSON.stringify(out.slice(0, 500))}`);
  t.assert(matched, 'output reflects custom input (#cfd8ff + 18px/36px shadow)');

  const combined = `${out}\n${await t.page.evaluate(() => document.body.textContent || '').catch(() => '')}`.toLowerCase();
  t.assert(combined.includes(`background: ${customBg}`), `output CSS has "background: ${customBg};"`);
  t.assert(combined.includes('border-radius: 16px'), 'output CSS has "border-radius: 16px;"');
  t.assert(
    combined.includes(`box-shadow: 18px 18px ${expectedBlur}px rgba(0, 0, 0, 0.14), -18px -18px ${expectedBlur}px rgba(255, 255, 255, 0.8)`),
    `output CSS box-shadow is 18px 18px 36px dark + -18px -18px 36px light`
  );
  t.assert(combined.includes('soft neumorphism (18px elevation)'), 'meta shows "Soft neumorphism (18px elevation)"');
  t.assert(!out.includes('Enter input or click Try sample'), 'placeholder replaced by generated CSS');

  const errText = await t.errorText();
  t.assert(!errText, `no tool error shown (error="${errText}")`);

  const dl = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(dl)}`);
  // Text-code tools may offer a copy/download; text assertion above is the semantic check.
  t.assert(out.length > 0, `non-empty CSS output text (len=${out.length})`);
}
