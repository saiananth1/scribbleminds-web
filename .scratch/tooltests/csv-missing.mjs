export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/CSV Missing/i.test(h || ''), `heading is CSV Missing: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `input textarea[name=input] present (${textareaCount})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.note(`file inputs: ${fileCount}`);
  const btn = t.page.getByRole('button', { name: 'CSV Missing' });
  t.assert(await btn.count() > 0, 'primary action button "CSV Missing" present');

  // Custom realistic customer data (NOT the sample):
  // customerName: 0 empty / 4 filled / 0.0%
  // email: 1 empty / 3 filled / 25.0%  (Jonas Weber)
  // phone: 1 empty / 3 filled / 25.0%  (Priya Nair)
  // city: 2 empty / 2 filled / 50.0%   (Priya Nair, Tom Becker)
  // total: 4 empty cell(s) across 4 row(s)
  const csv = [
    'customerName,email,phone,city',
    'Maya Patel,maya@example.com,555-0101,London',
    'Jonas Weber,,555-0102,Berlin',
    'Priya Nair,priya@example.com,,',
    'Tom Becker,tom@example.com,555-0104,',
  ].join('\n');

  await t.fill('input', csv);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue();
  t.assert(filled.includes('Maya Patel'), 'custom CSV was entered in textarea');

  await t.clickButton('CSV Missing');

  // Poll until output reflects OUR custom input (avoids placeholder false-positives)
  let out = '';
  let bodyText = '';
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    out = await t.outputText().catch(() => '');
    bodyText = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    const combined = out + '\n' + bodyText;
    if (combined.includes('customerName') && combined.includes('4 empty cell')) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText: ${out.slice(0, 1200)}`);

  const combined = `${out}\n${bodyText}`;
  t.assert(/4 empty cell\(s\) across 4 row\(s\)/.test(combined), 'meta reports 4 empty cells across 4 rows');
  t.assert(combined.includes('customerName'), 'output lists customerName column');
  t.assert(combined.includes('email'), 'output lists email column');
  t.assert(combined.includes('phone'), 'output lists phone column');
  t.assert(combined.includes('city'), 'output lists city column');
  t.assert(combined.includes('50.0%'), 'city missing % is 50.0% (2/4 empty)');
  t.assert(combined.includes('25.0%'), 'email/phone missing % is 25.0% (1/4 empty)');
  t.assert(combined.includes('0.0%'), 'customerName missing % is 0.0% (0/4 empty)');
  t.assert(combined.includes('Missing %') || combined.includes('Missing'), 'output shows Missing % column header');

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error shown: ${errFinal || ''}`);

  // Download link is optional for this text/table tool; check only if present, don't fake it.
  const hasDownload = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || ''));
  }).catch(() => false);
  t.note(`download link present: ${hasDownload}`);
  if (hasDownload) {
    const clicked = await t.clickDownloadLink();
    t.note(`clicked download: ${clicked}`);
    const saved = await t.saveDownloads();
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(saved)}`);
  }
}
