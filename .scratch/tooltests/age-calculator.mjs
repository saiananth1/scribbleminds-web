export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Age Calculator/i.test(heading), `heading is Age Calculator: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 500).replace(/\n+/g, ' | ')}`);
  t.assert(/Date of birth/i.test(bodyText), 'Date of birth label/control present');
  t.assert(/Calculate Age/i.test(bodyText), 'Calculate Age primary action present');

  const dateCount = await t.page.locator('input[type="date"]').count();
  t.assert(dateCount >= 1, `at least 1 date input present (found ${dateCount})`);
  t.note(`date inputs count=${dateCount}`);

  // PRIMARY real use case (custom, not default 1995-06-15, not Try sample):
  // Born 1990-03-15. Expected age computed independently below with the
  // same calendar arithmetic (UTC y/m/d borrow, total days lived).
  const DOB = '1990-03-15';
  const dob = new Date(`${DOB}T00:00:00Z`);
  const now = new Date();
  // Capture browser-side "now" so the expectation matches what the tool sees.
  const browserNowIso = await t.page.evaluate(() => new Date().toISOString()).catch(() => now.toISOString());
  t.note(`browser now: ${browserNowIso}`);
  const ref = new Date(browserNowIso);
  let years = ref.getUTCFullYear() - dob.getUTCFullYear();
  let months = ref.getUTCMonth() - dob.getUTCMonth();
  let days = ref.getUTCDate() - dob.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  const totalDays = Math.floor((ref.getTime() - dob.getTime()) / 86400000);
  const totalWeeks = Math.floor(totalDays / 7);
  const expectedShort = `${years}y ${months}m ${days}d`;
  const expectedLong = `${years} years, ${months} months, ${days} days`;
  t.note(`expected for ${DOB} on ${ref.toISOString().slice(0, 10)}: ${expectedLong} (${expectedShort}), totalDays=${totalDays}, totalWeeks=${totalWeeks}`);
  t.assert(years > 0, `sanity: expected years > 0 (got ${years})`);

  // Fill the birth date the way a customer would.
  let filled = false;
  try {
    await t.fill('birthDate', DOB);
    filled = true;
  } catch (e) {
    t.note(`t.fill('birthDate') failed (${String(e.message || e).slice(0, 200)}), falling back to first date input`);
    try {
      await t.page.locator('input[type="date"]').first().fill(DOB);
      filled = true;
    } catch (e2) {
      t.note(`fallback date fill also failed: ${String(e2.message || e2).slice(0, 200)}`);
    }
  }
  t.assert(filled, 'birth date input filled');

  const inputVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="birthDate"], input[type="date"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`birthDate input value after fill: ${inputVal}`);
  t.assert(inputVal === DOB, `birth date set to ${DOB} (got ${inputVal})`);

  // Run the way a customer would: click the primary action.
  let clicked = false;
  try {
    await t.clickButton(/Calculate Age/);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Calculate Age failed: ${String(e.message || e).slice(0, 200)}`);
  }
  t.assert(clicked, 'clicked Calculate Age primary button');

  // Poll for the correct result (workbench may debounce/live-run).
  let output = '';
  let meta = '';
  let fullText = '';
  const normalize = (s) => (s || '').replace(/,/g, '');
  for (let i = 0; i < 40; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    fullText = await t.page.locator('body').innerText().catch(() => '');
    const hay = normalize(`${output}\n${meta}`);
    if (hay.includes(expectedShort) && hay.includes(String(totalDays))) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 600)}`);

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);

  const haystack = normalize(`${output}\n${meta}\n${fullText}`);
  const outNorm = normalize(output);
  t.assert(output.length > 0, 'output panel produced text');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(
    outNorm.includes(expectedShort) || outNorm.includes(expectedLong) || normalize(meta).includes(expectedLong),
    `output/meta contains correct exact age "${expectedShort}" / "${expectedLong}"`
  );
  t.assert(outNorm.includes(String(totalDays)) || normalize(meta).includes(String(totalDays)), `output contains correct total days lived ${totalDays}`);
  t.assert(outNorm.includes(String(totalWeeks)) || /Total Weeks/i.test(output), `output shows total weeks ${totalWeeks} (or Total Weeks row)`);
  t.assert(/Exact Age/i.test(haystack), 'output has Exact Age row/metric');
  t.assert(/Total Days/i.test(haystack), 'output has Total Days row/metric');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // This calculator returns a table/text, not a file download.
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
