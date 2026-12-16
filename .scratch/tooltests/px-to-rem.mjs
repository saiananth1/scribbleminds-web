export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /rem/i.test(h), `heading mentions rem converter: ${h}`);

  const pxCount = await t.page.locator('input[name="px"]').count();
  const rootCount = await t.page.locator('input[name="root"]').count();
  t.assert(pxCount > 0, 'px input present');
  t.assert(rootCount > 0, 'root input present');

  const btnCount = await t.page.getByRole('button', { name: /Convert Units/i }).count();
  t.assert(btnCount > 0, 'Convert Units button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Pixels \(px\)/.test(bodyText), 'Pixels (px) label visible');
  t.assert(/Root font-size/.test(bodyText), 'Root font-size label visible');

  async function readOutput() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      return ((o ? (o.innerText || o.textContent || '') : '') + ' ' + (m ? (m.innerText || m.textContent || '') : '')).trim();
    }).catch(() => '');
  }

  // Primary custom case: 36px headline text with a 20px root font-size
  // Expected: 36/20 = 1.8rem, 1.8em, pt = 36*0.75 = 27.00pt
  await t.fill('px', '36');
  await t.fill('root', '20');

  const pxVal = await t.page.locator('input[name="px"]').inputValue().catch(() => '');
  const rootVal = await t.page.locator('input[name="root"]').inputValue().catch(() => '');
  t.note(`pxVal=${pxVal} rootVal=${rootVal}`);
  t.assert(pxVal === '36', 'px field set to 36');
  t.assert(rootVal === '20', 'root field set to 20');

  await t.clickButton(/Convert Units/i);
  await t.page.waitForTimeout(800);

  let out = '';
  for (let i = 0; i < 16; i++) {
    out = await readOutput();
    if (out.includes('1.8rem')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output1: ${out.slice(0, 600)}`);
  const err = await t.errorText();
  t.assert(!err, `no error displayed after first convert: ${err || ''}`);
  t.assert(out.includes('1.8rem'), 'output contains 1.8rem for 36px / 20px root');
  t.assert(out.includes('1.8em'), 'output contains 1.8em for 36px / 20px root');
  t.assert(out.includes('27.00pt') || out.includes('27pt'), 'output contains 27pt (36*0.75)');
  t.assert(out.includes('36px'), 'output/meta references 36px');
  t.assert(!out.includes('Enter input or click Try sample'), 'output replaced placeholder, not stale placeholder');
  t.assert(!out.includes('1.5rem'), 'output is not default 24px/16px result (1.5rem)');

  // Second custom conversion (live recompute): 16px at 16px root = 1rem, 12pt
  await t.fill('px', '16');
  await t.fill('root', '16');
  await t.clickButton(/Convert Units/i);
  await t.page.waitForTimeout(600);

  let out2 = '';
  for (let i = 0; i < 16; i++) {
    out2 = await readOutput();
    if (out2.includes('16px') && out2.includes('1rem')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output2: ${out2.slice(0, 600)}`);
  const err2 = await t.errorText();
  t.assert(!err2, `no error displayed after second convert: ${err2 || ''}`);
  t.assert(out2.includes('1rem'), 'second conversion 16/16 = 1rem');
  t.assert(out2.includes('1em'), 'second conversion 16/16 = 1em');
  t.assert(out2.includes('12.00pt') || out2.includes('12pt'), 'second conversion pt = 12.00pt (16*0.75)');
  t.assert(out2.includes('16px'), 'second output/meta references 16px');
  t.assert(!out2.includes('1.8rem'), 'second conversion replaced first result');
}
