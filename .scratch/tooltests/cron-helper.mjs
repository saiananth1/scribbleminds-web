export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/cron/i.test(heading), `heading mentions cron: "${heading}"`);

  // Controls present: input field, Try sample, primary action
  const inputCount = await t.page.locator('input[name="input"]').count();
  t.assert(inputCount > 0, 'cron expression input field present (name=input)');
  const explainCount = await t.page.getByRole('button', { name: /Explain Cron/i }).count();
  t.assert(explainCount > 0, 'Explain Cron primary button present');
  const sampleCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(sampleCount > 0, 'Try sample button present');

  const labelText = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.assert(/5-field cron expression/i.test(labelText), 'label mentions 5-field cron expression');

  // PRIMARY real use case with OWN realistic input (distinct from sample */15 9-18 * * 1-5)
  // Every 20 minutes, 09:00-17:59, on Mondays - e.g. Monday morning report polling during work hours.
  const expr = '*/20 9-17 * * 1';
  await t.fill('input', expr);
  const filled = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === expr, `input filled with custom expression: "${filled}"`);

  // Run the way a customer would
  await t.clickButton(/Explain Cron/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled: ${settled.kind} ${settled.kind === 'error' ? settled.error : ''}`);
  t.assert(settled.kind !== 'error', `no tool error after Explain Cron (kind=${settled.kind})`);

  // Poll briefly for rendered output (table + meta outside [data-wb-output])
  let bodyText = '';
  for (let i = 0; i < 20; i++) {
    bodyText = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    if (bodyText.includes('Every 20') && bodyText.includes('9-17')) break;
    await t.page.waitForTimeout(300);
  }
  const outputText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    return `${meta ? meta.textContent || '' : ''} | ${out ? out.innerText || out.textContent || '' : ''}`;
  }).catch(() => '');
  t.note(`output/meta: ${outputText.replace(/\s+/g, ' ').slice(0, 600)}`);
  const combined = `${bodyText}\n${outputText}`;
  const norm = combined.replace(/\s+/g, ' ');

  t.assert(/Cron expression:\s*\*\/20 9-17 \* \* 1/.test(norm), 'meta shows Cron expression: */20 9-17 * * 1');
  t.assert(norm.includes('Minute (0-59)'), 'table has Minute (0-59) row');
  t.assert(norm.includes('Every 20'), 'minute */20 described as "Every 20"');
  t.assert(norm.includes('Hour (0-23)'), 'table has Hour (0-23) row');
  t.assert(norm.includes('9-17'), 'hour range 9-17 shown');
  t.assert(norm.includes('Day of Month (1-31)'), 'table has Day of Month (1-31) row');
  t.assert(norm.includes('Month (1-12)'), 'table has Month (1-12) row');
  t.assert(norm.includes('Day of Week (0-6)'), 'table has Day of Week (0-6) row');
  // Day-of-week field value 1 and * fields -> Every (check at least two Every entries in output region)
  const everyCount = (outputText.match(/Every/g) || []).length;
  t.assert(everyCount >= 2, `* fields described as Every (count=${everyCount})`);
  t.assert(outputText.trim().length > 20, 'output/meta non-empty after run');

  const err = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error]');
    return e && !e.hidden ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!err, `no visible workbench error: "${err}"`);
}
