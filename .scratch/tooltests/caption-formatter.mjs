export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/caption/i.test(heading), `heading mentions Caption: ${heading.trim()}`);

  // Controls present: Format Caption button + a textarea/input for the draft
  const formatBtnCount = await t.page.getByRole('button', { name: /Format Caption/i }).count();
  t.assert(formatBtnCount > 0, 'Format Caption button present');
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `at least one textarea present (count=${textareaCount})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Draft caption/i.test(bodyText), 'Draft caption label present');

  // Custom realistic Instagram/LinkedIn caption with intentional blank lines.
  // Trailing spaces on a line test the trim step; blank lines should become U+2800.
  const custom = 'Golden hour hike at Juniper Ridge   \n\n\nLink in bio for the trail map and sunrise timing.\n\n#Hiking #JuniperRidge #GoldenHour';
  const marker = 'Golden hour hike at Juniper Ridge';

  // Fill by name="input" if available, otherwise first textarea.
  const named = t.page.locator('textarea[name="input"], input[name="input"]').first();
  if ((await named.count()) > 0) {
    await named.fill(custom);
    t.note('filled via named input field');
  } else {
    await t.fillFirstTextarea(custom);
    t.note('filled via first textarea');
  }

  // Run the way a customer would
  await t.clickButton(/Format Caption/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let spacerCount = 0;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    if (output.includes(marker) && output.includes('#JuniperRidge')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 500 chars JSON): ${JSON.stringify(output.slice(0, 500))}`);

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  // Semantic verification of the transform:
  // lines are trimmed, empty lines -> U+2800 BRAILLE PATTERN BLANK
  const expectedLines = custom.split('\n').map((l) => l.trim());
  const expected = expectedLines.map((l) => (l === '' ? '⠀' : l)).join('\n');
  spacerCount = (output.match(/⠀/g) || []).length;

  t.assert(output.includes(marker), 'output contains custom first line (trimmed)');
  t.assert(output.includes('Link in bio for the trail map and sunrise timing.'), 'output contains custom middle line');
  t.assert(output.includes('#Hiking #JuniperRidge #GoldenHour'), 'output contains custom hashtag line');
  t.assert(spacerCount >= 3, `blank lines replaced with U+2800 spacers (found ${spacerCount}, expected >=3)`);
  t.assert(output.includes(expected), 'output exactly contains expected formatted caption with preserved spacing');
  // Negative: trailing spaces from input line should be trimmed in output line
  t.assert(!output.includes('Juniper Ridge   '), 'input trailing spaces were trimmed');
  t.assert(output.length > 20, `output non-empty (length=${output.length})`);

  // Optional download if offered; text-only tools may not have one
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link offered (text output tool) - verified via output text');
  }
}
