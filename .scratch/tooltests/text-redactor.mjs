export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/text redactor/i.test(heading), `heading is Text Redactor (got: ${heading})`);

  // Discover controls (real customer view)
  const fields = await t.page.evaluate(() =>
    [...document.querySelectorAll('textarea[data-wb-field], input[data-wb-field], select[data-wb-field]')].map((el) => ({
      tag: el.tagName,
      name: el.getAttribute('name') || '',
      type: el.getAttribute('type') || '',
      id: el.id || '',
    })),
  ).catch(() => []);
  t.note(`wb fields: ${JSON.stringify(fields)}`);
  t.assert(fields.some((f) => f.name === 'input'), 'has input textarea field');
  t.assert(fields.some((f) => f.name === 'replacement'), 'has replacement field');
  t.assert(fields.some((f) => f.name === 'customTerms'), 'has customTerms field');
  t.assert(fields.some((f) => f.name === 'emails'), 'has emails toggle');
  t.assert(fields.some((f) => f.name === 'phones'), 'has phones toggle');
  t.assert(fields.some((f) => f.name === 'ips'), 'has ips toggle');

  const runBtnCount = await t.page.getByRole('button', { name: /redact text/i }).count();
  t.assert(runBtnCount > 0, 'primary "Redact Text" button present');

  // Checkboxes should default on for emails/phones/ips
  for (const name of ['emails', 'phones', 'ips']) {
    const loc = t.page.locator(`input[name="${name}"][type="checkbox"]`);
    if ((await loc.count()) > 0) {
      const checked = await loc.first().isChecked().catch(() => false);
      t.note(`${name} checked=${checked}`);
      t.assert(checked, `${name} toggle checked by default`);
    }
  }

  // Realistic customer text with email, phone, IP and custom terms
  const customInput =
    'Customer Priya Sharma emailed priya.sharma@example.com from 10.24.8.15 about Falcon-Prime launch. Call her at (415) 555-0132 or 415-555-0147 to confirm.';

  async function fillNamed(name, value) {
    const loc = t.page.locator(`textarea[name="${name}"], input[name="${name}"], select[name="${name}"]`);
    const c = await loc.count();
    t.assert(c > 0, `fillable field ${name} present (count ${c})`);
    if (c > 0) {
      await t.fill(name, value);
    } else if (name === 'input') {
      await t.fillFirstTextarea(value);
    }
  }

  await fillNamed('input', customInput);
  await fillNamed('replacement', '[MASKED]');
  await fillNamed('customTerms', 'Falcon-Prime, Priya Sharma');

  // Run the way a customer would: click primary action
  await t.clickButton(/Redact Text/);

  // Poll for redacted output (workbench may also live-run; placeholder may pre-exist)
  let output = '';
  let meta = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(400);
    output = await t.outputText().catch(() => '');
    meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
    if (output && output.includes('[MASKED]')) break;
  }
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled: ${settled.kind} meta=${(meta || '').trim()}`);
  t.note(`output: ${output.slice(0, 500)}`);

  t.assert(output.length > 0, 'output non-empty after Redact Text');
  t.assert(output.includes('[MASKED]'), 'output contains [MASKED] replacement');
  const maskedCount = (output.match(/\[MASKED\]/g) || []).length;
  t.note(`maskedCount=${maskedCount}`);
  t.assert(maskedCount === 6, `exactly 6 masked matches (email+2 phones+IP+2 custom), got ${maskedCount}`);
  t.assert(/Redacted 6 match/i.test(meta || ''), `meta reports Redacted 6 (got: ${(meta || '').trim()})`);

  // Sensitive values must be gone
  t.assert(!output.includes('priya.sharma@example.com'), 'email removed');
  t.assert(!output.includes('555-0132'), 'phone 555-0132 removed');
  t.assert(!output.includes('555-0147'), 'phone 555-0147 removed');
  t.assert(!output.includes('(415)'), 'phone area code removed');
  t.assert(!output.includes('10.24.8.15'), 'IP address removed');
  t.assert(!output.includes('Falcon-Prime'), 'custom term Falcon-Prime removed');
  t.assert(!output.includes('Priya Sharma'), 'custom term Priya Sharma removed');
  t.assert(!/priya/i.test(output), 'no Priya remains');

  // Non-sensitive text preserved
  t.assert(output.includes('Customer'), 'preserves non-sensitive word Customer');
  t.assert(output.includes('emailed'), 'preserves surrounding text');
  t.assert(output.includes('launch'), 'preserves launch text');
  t.assert(output.includes('confirm'), 'preserves confirm text');

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);
  t.assert(!err, 'no tool error shown');
}
