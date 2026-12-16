export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Resolution Calculator/i.test(heading), `heading is Resolution Calculator: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  // Controls present (width / height / diagonal number inputs)
  const widthCount = await t.page.locator('input[name="width"]').count();
  const heightCount = await t.page.locator('input[name="height"]').count();
  const diagonalCount = await t.page.locator('input[name="diagonal"]').count();
  t.assert(widthCount > 0, `width input present (count=${widthCount})`);
  t.assert(heightCount > 0, `height input present (count=${heightCount})`);
  t.assert(diagonalCount > 0, `diagonal input present (count=${diagonalCount})`);
  const runBtnCount = await t.page.locator('[data-wb-run]').count();
  t.assert(runBtnCount > 0, `primary run button present (count=${runBtnCount})`);

  // Custom realistic input: 27" 4K UHD monitor 3840x2160 (not the 1920x1080/24" default)
  await t.fill('width', '3840');
  await t.fill('height', '2160');
  await t.fill('diagonal', '27');

  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const dVal = await t.page.locator('input[name="diagonal"]').first().inputValue().catch(() => '');
  t.assert(wVal === '3840', `width filled 3840 (got ${wVal})`);
  t.assert(hVal === '2160', `height filled 2160 (got ${hVal})`);
  t.assert(dVal === '27', `diagonal filled 27 (got ${dVal})`);
  t.note(`filled width=${wVal} height=${hVal} diagonal=${dVal}`);

  // Run the way a customer would: primary action button
  try {
    await t.clickButton('Resolution Calculator');
    t.note('clicked primary Resolution Calculator button');
  } catch (e) {
    t.note(`clickButton by name failed (${String(e).slice(0, 200)}), falling back to [data-wb-run]`);
    await t.page.locator('[data-wb-run]').first().click();
  }

  // Poll until output reflects OUR custom input (avoid false-positive on default 1920x1080 output)
  let output = '';
  let bodyText = '';
  for (let i = 0; i < 60; i++) {
    output = await t.outputText();
    bodyText = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    const combined = `${output}\n${bodyText}`;
    if (combined.includes('3840') && combined.includes('8.29')) break;
    if (combined.includes('3840') && combined.includes('163.2')) break;
    await t.page.waitForTimeout(500);
  }
  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled kind=${settled.kind}`);
  output = await t.outputText();
  bodyText = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
  const combined = output && output.length > 20 ? output : bodyText;
  t.note(`output(first 500): ${String(combined).slice(0, 500).replace(/\s+/g, ' ')}`);

  // Expected semantics for 3840x2160 @ 27":
  // MP = 3840*2160/1e6 = 8.29, PPI = sqrt(3840^2+2160^2)/27 = 163.2, aspect 16:9, class 4K UHD or above
  t.assert(combined.includes('3840'), 'output contains custom width 3840');
  t.assert(combined.includes('2160'), 'output contains custom height 2160');
  t.assert(combined.includes('8.29'), 'output contains correct megapixels 8.29 MP');
  t.assert(combined.includes('163.2'), 'output contains correct PPI 163.2');
  t.assert(combined.includes('16:9'), 'output contains correct aspect ratio 16:9');
  t.assert(/4K UHD/i.test(combined), 'output class is 4K UHD or above');
  t.assert(combined.includes('27'), 'output contains custom diagonal 27');

  // Ensure we are not looking at the default 1920x1080 @24 result in the wb output area
  if (output) {
    t.assert(!/1920\s*×\s*1080/.test(output), 'wb output is not the default 1920x1080 result');
  } else {
    t.note('no [data-wb-output] text; fell back to body text for assertions');
  }

  const err = await t.errorText();
  t.assert(!err, `no tool error displayed (error="${err}")`);

  // If a download link is offered, capture and verify non-empty; otherwise text result suffices
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download captured and non-empty');
  } else {
    t.note('no download link offered for this calculator; verified via output text');
    const saved = await t.saveDownloads();
    t.note(`downloads (none expected): ${JSON.stringify(saved)}`);
  }

  await t.screenshot().catch(() => {});
}
