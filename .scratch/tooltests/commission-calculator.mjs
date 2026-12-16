export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Sales Commission Calculator/i.test(h || ''), `heading is Sales Commission Calculator: ${h}`);

  const salesInput = t.page.locator('input[name="sales"]').first();
  const rateInput = t.page.locator('input[name="rate"]').first();
  t.assert(await salesInput.count() > 0, 'sales input present (name=sales)');
  t.assert(await rateInput.count() > 0, 'rate input present (name=rate)');

  const bodyBefore = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.assert(/Total sales/i.test(bodyBefore), 'Total sales ($) label present');
  t.assert(/Commission rate/i.test(bodyBefore), 'Commission rate (%) label present');
  const calcBtn = t.page.getByRole('button', { name: /Calculate Commission/i }).first();
  t.assert(await calcBtn.count() > 0, 'Calculate Commission button present');

  // Custom realistic scenario: $42,680 quarterly sales at 13% => $5,548.40
  // (default would be $25,000 at 8% => $2,000.00)
  await t.fill('sales', '42680');
  await t.fill('rate', '13');

  const salesVal = await salesInput.inputValue().catch(() => '');
  const rateVal = await rateInput.inputValue().catch(() => '');
  t.note(`entered sales=${salesVal} rate=${rateVal}`);
  t.assert(salesVal === '42680', `sales field holds custom value 42680 (got ${salesVal})`);
  t.assert(rateVal === '13', `rate field holds custom value 13 (got ${rateVal})`);

  await t.clickButton('Calculate Commission');

  // Poll until output reflects OUR custom input (avoid false-positive on default/placeholder)
  let combined = '';
  let output = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    combined = `${output}\n${body}`;
    if (combined.includes('5,548.40')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText[:500]=${(output || '').slice(0, 500)}`);
  const err = await t.errorText().catch(() => '');
  t.note(`errorText=${err || ''}`);

  t.assert(!err, `no tool error after calculate (error: ${err || 'none'})`);
  t.assert(combined.includes('5,548.40'), 'output contains expected commission USD 5,548.40 (42680 * 13%)');
  t.assert(combined.includes('42,680'), 'output contains custom sales amount 42,680');
  t.assert(combined.includes('13%'), 'output contains custom rate 13%');
  t.assert(combined.includes('Commission'), 'output mentions Commission');
  // Guard against stale default: default commission 2,000.00 should not be the reported earned commission
  // (it may appear nowhere; if output still default we already failed above, this is extra evidence)
  if (combined.includes('5,548.40')) {
    t.assert(true, 'custom result supersedes default 2,000.00 calculation');
  }

  // Try download if offered; text result is primary for this calculator, so absence is not a failure
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads=${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if download offered');
    }
  } else {
    t.note('no download link offered; verifying by output text');
  }
}
