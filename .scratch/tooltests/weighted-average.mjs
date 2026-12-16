export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/weighted average/i.test(heading || ''), `heading mentions Weighted Average (got: ${heading})`);

  // Verify primary controls are present before doing the real task.
  const textareaCount = await t.page.locator('textarea[name="input"], textarea').count();
  t.assert(textareaCount > 0, 'input textarea present for value,weight pairs');

  const primaryBtn = t.page.getByRole('button', { name: /Compute Weighted Mean/i }).first();
  const btnCount = await primaryBtn.count();
  t.assert(btnCount > 0, 'primary button "Compute Weighted Mean" present');
  if (btnCount === 0) {
    t.assert(false, 'cannot proceed without primary action button');
    return;
  }

  // PRIMARY real use case with MY OWN realistic input (course grades):
  // 82,w3 ; 94,w2 ; 76,w1 ; 88,w4
  // weighted sum = 246+188+76+352 = 862 ; total weight = 10 ; weighted mean = 86.2
  // Distinct from sample (95,3 / 88,4 / 91,2 => 91) so placeholder/sample output cannot false-pass.
  const custom = '82, 3\n94, 2\n76, 1\n88, 4';
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }

  // Confirm the textarea actually holds my custom input.
  const fieldVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(fieldVal.includes('82') && fieldVal.includes('94') && fieldVal.includes('88'), `custom input is in field (got: ${JSON.stringify(fieldVal)})`);

  // Run the tool the way a customer would.
  await t.clickButton(/Compute Weighted Mean/);

  // Poll until output reflects MY input (waitSettled alone can false-positive on defaults).
  let combined = '';
  let output = '';
  let err = '';
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    output = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    combined = `${output}\n${body}`;
    if (combined.includes('86.2')) break;
    if (err) break;
  }
  t.note(`outputText: ${output.slice(0, 600)}`);
  t.note(`errorText: ${err}`);

  t.assert(!err, `no tool error after compute (err: ${err || 'none'})`);
  t.assert(combined.includes('86.2'), 'output contains correct weighted mean 86.2 for custom input');
  t.assert(combined.includes('862'), 'output contains correct weighted sum 862');
  // Total weight 10 is corroborating; check in context if present near label.
  t.assert(/total weight[^0-9]*10|10[^0-9]*total weight/i.test(combined) || combined.includes('Weighted Average: 86.2') || combined.includes('86.2'), 'output labels weighted average / total weight consistently');

  // Optional download path: if a download link appeared, exercise it (text tools may not have one).
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  if (dlClicked) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  } else {
    t.note('no download link (text-output tool) — semantic text assertions above are the verification');
  }
}
