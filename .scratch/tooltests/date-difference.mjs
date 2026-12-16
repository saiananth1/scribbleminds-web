export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/date difference/i.test(heading || ''), `heading is Date Difference Calculator: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Start date/i.test(bodyText), 'Start date label/control present');
  t.assert(/End date/i.test(bodyText), 'End date label/control present');
  t.assert(/Compare Dates/i.test(bodyText), 'Compare Dates primary action present');

  const dateCount = await t.page.locator('input[type="date"]').count();
  t.assert(dateCount >= 2, `at least 2 date inputs present (found ${dateCount})`);
  t.note(`date inputs count=${dateCount}`);

  // PRIMARY real use case (custom, not Try sample):
  // Two-week sprint / contract period Mon 2025-01-06 to Mon 2025-01-20.
  // Expected: 14 calendar days diff, 2.00 weeks, 11 working days inclusive, 4 weekend days.
  const START = '2025-01-06';
  const END = '2025-01-20';
  try {
    await t.fill('start', START);
    await t.fill('end', END);
  } catch (e) {
    t.note(`t.fill by name failed (${e.message}), falling back to date inputs by order`);
    await t.page.locator('input[type="date"]').nth(0).fill(START);
    await t.page.locator('input[type="date"]').nth(1).fill(END);
  }

  const values = await t.page.evaluate(() => {
    const s = document.querySelector('input[name="start"]');
    const e = document.querySelector('input[name="end"]');
    return { start: s ? s.value : '', end: e ? e.value : '' };
  }).catch(() => ({ start: '', end: '' }));
  t.note(`input values start=${values.start} end=${values.end}`);
  t.assert(values.start === START, `start date set to ${START} (got ${values.start})`);
  t.assert(values.end === END, `end date set to ${END} (got ${values.end})`);

  // Run the way a customer would
  let clicked = false;
  try {
    await t.clickButton(/Compare Dates/);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Compare Dates failed: ${e.message}`);
  }
  t.assert(clicked, 'clicked Compare Dates primary button');

  // Poll for real output (placeholder text initially in [data-wb-output])
  let output = '';
  let fullText = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    fullText = await t.page.locator('body').innerText().catch(() => '');
    if (/Calendar days/i.test(output) && /14/.test(output)) break;
    if (/Calendar days/i.test(fullText) && /14/.test(fullText) && !/Enter input or click Try sample/i.test(output)) {
      // output element may be table elsewhere; keep polling a bit for output capture
      if (i > 4) break;
    }
  }
  t.note(`outputText: ${output.slice(0, 600)}`);
  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);

  const haystack = `${output}\n${fullText}`;
  t.assert(output.length > 0, 'output panel produced text');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(/Calendar days/i.test(haystack) && /\b14\b/.test(haystack), 'output shows 14 calendar days for 2025-01-06 to 2025-01-20');
  t.assert(/2\.00\s*weeks/i.test(haystack) || /\b2\s*weeks\b/i.test(haystack), 'output shows 2.00 weeks');
  t.assert(/Working days|weekday/i.test(haystack) && /\b11\b/.test(haystack), 'output shows 11 working/weekday days (inclusive Mon-Fri)');
  t.assert(/Weekend days/i.test(haystack) && /\b4\b/.test(haystack), 'output shows 4 weekend days');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // Optional download check: this calculator returns rows/text, not a file.
  // Try clicking a download link if one appears, but do not require it.
  const hadDownloadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${hadDownloadLink}`);
  if (hadDownloadLink) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if present');
  }
}
