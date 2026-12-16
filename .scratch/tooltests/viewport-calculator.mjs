export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Viewport/i.test(h), `heading mentions Viewport: ${h}`);

  const widthCount = await t.page.locator('input[name="width"]').count();
  const heightCount = await t.page.locator('input[name="height"]').count();
  const dprCount = await t.page.locator('input[name="dpr"]').count();
  t.assert(widthCount > 0, `width field present (count=${widthCount})`);
  t.assert(heightCount > 0, `height field present (count=${heightCount})`);
  t.assert(dprCount > 0, `dpr field present (count=${dprCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Viewport Unit Calculator/i }).count();
  t.assert(btnCount > 0, `primary Viewport Unit Calculator button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Width/.test(bodyBefore), 'Width label visible');
  t.assert(/Height/.test(bodyBefore), 'Height label visible');
  t.assert(/Dpr/.test(bodyBefore), 'Dpr label visible');

  async function readOutput() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const parts = [];
      if (m) parts.push(m.innerText || m.textContent || '');
      if (o) parts.push(o.innerText || o.textContent || '');
      return parts.join('\n').trim();
    }).catch(() => '');
  }

  // PRIMARY custom case: iPhone-style portrait viewport 390x844 at DPR 3
  // Expected (from dev-extras logic):
  //  CSS viewport 390 x 844 px, meta "390 x 844 CSS px / portrait"
  //  Physical pixels 1170 x 2532 px (390*3, 844*3)
  //  Aspect ratio 390:844, orientation portrait, breakpoint base (<640px), DPR 3
  await t.fill('width', '390');
  await t.fill('height', '844');
  await t.fill('dpr', '3');

  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const dVal = await t.page.locator('input[name="dpr"]').first().inputValue().catch(() => '');
  t.note(`filled width=${wVal} height=${hVal} dpr=${dVal}`);
  t.assert(String(wVal) === '390', `width field holds 390 (got "${wVal}")`);
  t.assert(String(hVal) === '844', `height field holds 844 (got "${hVal}")`);
  t.assert(String(dVal) === '3', `dpr field holds 3 (got "${dVal}")`);

  await t.clickButton(/Viewport Unit Calculator/i);
  await t.page.waitForTimeout(800);

  let out = '';
  for (let i = 0; i < 24; i++) {
    out = await readOutput();
    if (out.includes('390') && out.includes('844') && out.includes('1170') && out.includes('2532')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output1: ${out.slice(0, 900)}`);
  const err = await t.errorText();
  t.assert(!err, `no error displayed after first run: ${err || ''}`);
  t.assert(out.includes('390'), 'output contains custom width 390');
  t.assert(out.includes('844'), 'output contains custom height 844');
  t.assert(out.includes('1170'), 'output contains physical width 1170 (390*3)');
  t.assert(out.includes('2532'), 'output contains physical height 2532 (844*3)');
  t.assert(/portrait/i.test(out), 'output contains portrait orientation for 390x844');
  t.assert(out.includes('390:844'), 'output contains aspect ratio 390:844');
  t.assert(/base/.test(out) && /640/.test(out), 'output contains base (<640px) breakpoint for 390px width');
  t.assert(!out.includes('Enter input or click Try sample'), 'output replaced placeholder, not stale placeholder');
  // Default was 1280x800 dpr2 -> physical 2560x1600; ensure not stale default
  t.assert(!out.includes('2560'), 'output is not stale default physical 2560 (1280*2)');

  // Second custom case: desktop 1920x1080 at DPR 1
  // Expected: landscape, 2xl (>=1536px), physical 1920x1080, aspect 1920:1080
  await t.fill('width', '1920');
  await t.fill('height', '1080');
  await t.fill('dpr', '1');
  await t.clickButton(/Viewport Unit Calculator/i);
  await t.page.waitForTimeout(800);

  let out2 = '';
  for (let i = 0; i < 24; i++) {
    out2 = await readOutput();
    if (out2.includes('1920') && out2.includes('1080') && /landscape/i.test(out2) && /2xl/.test(out2)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output2: ${out2.slice(0, 900)}`);
  const err2 = await t.errorText();
  t.assert(!err2, `no error displayed after second run: ${err2 || ''}`);
  t.assert(out2.includes('1920'), 'second output contains width 1920');
  t.assert(out2.includes('1080'), 'second output contains height 1080');
  t.assert(/landscape/i.test(out2), 'second output contains landscape for 1920x1080');
  t.assert(out2.includes('1920:1080'), 'second output contains aspect ratio 1920:1080');
  t.assert(/2xl/.test(out2) && /1536/.test(out2), 'second output contains 2xl (>=1536px) breakpoint');
  t.assert(!out2.includes('2532'), 'second output replaced first physical result (2532 gone)');
  t.assert(!out2.includes('390:844'), 'second output replaced first aspect ratio');
}
