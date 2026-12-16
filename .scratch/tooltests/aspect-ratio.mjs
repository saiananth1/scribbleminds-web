export default async function run(t) {
  await t.goto();

  const heading = (await t.heading() || '').trim();
  t.assert(heading.includes('Aspect Ratio'), `heading is Aspect Ratio Calculator: "${heading}"`);

  // Controls present (width/height number fields + primary action)
  const widthCount = await t.page.locator('input[name="width"], textarea[name="width"], select[name="width"]').count();
  const heightCount = await t.page.locator('input[name="height"], textarea[name="height"], select[name="height"]').count();
  t.assert(widthCount > 0, `width field present (count=${widthCount})`);
  t.assert(heightCount > 0, `height field present (count=${heightCount})`);

  const calcBtn = t.page.getByRole('button', { name: /Calculate Ratio/i }).first();
  t.assert(await calcBtn.count() > 0, 'Calculate Ratio primary button present');

  // Label check (real customer would see these labels)
  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Width \(px\)/.test(bodyBefore), 'Width (px) label visible');
  t.assert(/Height \(px\)/.test(bodyBefore), 'Height (px) label visible');

  // PRIMARY real use case with OWN realistic input: a QHD monitor 2560x1440
  // Expected math: gcd(2560,1440)=160 -> 16:9, decimal 1.7778,
  // total 3,686,400 px (3.69 MP), 720p -> 1280x720, 1080p -> 1920x1080
  await t.fill('width', '2560');
  await t.fill('height', '1440');
  t.note('filled custom width=2560 height=1440 (QHD)');

  // Verify the fields actually hold our values before running
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(String(wVal) === '2560', `width field holds 2560 (got "${wVal}")`);
  t.assert(String(hVal) === '1440', `height field holds 1440 (got "${hVal}")`);

  // Run the tool the way a customer would
  await t.clickButton(/Calculate Ratio/);
  await t.page.waitForTimeout(800);

  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''} outputSnippet=${(settled.output || '').slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind})`);

  const body = await t.page.evaluate(() => document.body.innerText || '');
  const out = (settled.output || '') + '\n' + body;
  t.note(`body snippet: ${body.slice(0, 1200)}`);

  // Semantic verification of correctly transformed expected values
  t.assert(out.includes('16:9'), 'output contains simplified ratio 16:9 for 2560x1440');
  t.assert(out.includes('1.7778'), 'output contains decimal ratio 1.7778');
  t.assert(out.includes('3,686,400') || out.includes('3686400'), 'output contains total pixels 3,686,400');
  t.assert(out.includes('3.69') && /MP/.test(out), 'output contains 3.69 MP');
  t.assert(out.includes('1280') && out.includes('720'), 'output contains 720p equivalent 1280 x 720');
  t.assert(out.includes('1920') && out.includes('1080'), 'output contains 1080p equivalent 1920 x 1080');
}
