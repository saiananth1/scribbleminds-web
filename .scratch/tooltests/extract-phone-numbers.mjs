export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/extract phone numbers/i.test(h), `heading is Extract Phone Numbers: ${h}`);

  const textareaCount = await t.page.locator('textarea').first().count().catch(() => 0);
  // count() on locator returns number; above first() still works, also count all
  const allTextareas = await t.page.locator('textarea').count().catch(() => 0);
  t.assert(allTextareas >= 1, `textarea control present (count=${allTextareas})`);

  const actionCount = await t.page.getByRole('button', { name: /extract phone numbers/i }).count().catch(() => 0);
  t.assert(actionCount >= 1, `primary action button present (count=${actionCount})`);

  const customInput = [
    'Customer directory update - please call the right person:',
    'Priya Sharma (Sales): +1 (415) 555-0132',
    'Mark Lee (Support): 415-555-0198',
    'London office: +44 20 7946 0018',
    'Warehouse direct dial: (212) 555-0147',
    'Duplicate entry for Mark: 415-555-0198',
    'No number on this line, reference code ABC-123 only.',
  ].join('\n');

  // Try named fill first, fall back to first textarea
  let filled = false;
  try {
    await t.fill('input', customInput);
    filled = true;
  } catch (e) {
    t.note(`fill by name failed, falling back: ${String(e).slice(0, 200)}`);
  }
  if (!filled) {
    await t.fillFirstTextarea(customInput);
  } else {
    // Verify the named fill landed in the first textarea; if not, fill it directly
    const val = await t.page.locator('textarea').first().inputValue().catch(() => '');
    if (!val.includes('415')) {
      await t.fillFirstTextarea(customInput);
    }
  }

  const afterFill = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(afterFill.includes('+1 (415) 555-0132'), 'custom input entered into textarea');
  t.note(`input length: ${afterFill.length}`);

  await t.clickButton(/extract phone numbers/i);
  t.note('clicked Extract Phone Numbers');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let err = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = (await t.outputText().catch(() => '')) || '';
    // Fallback: search body text for our numbers if outputText selector differs
    if (!output.includes('415')) {
      const body = await t.page.locator('body').innerText().catch(() => '');
      // only use body as signal that we should keep checking outputText; do not assert on body yet
      if (body.includes('555-0132') && output) break;
    }
    if (output.includes('555-0132') && output.includes('7946 0018')) break;
    err = await t.errorText().catch(() => '');
    if (err) break;
    await t.page.waitForTimeout(500);
  }

  t.note(`output: ${JSON.stringify(output.slice(0, 500))}`);
  if (err) t.note(`errorText: ${err}`);

  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(output.length > 0, 'output is non-empty');

  t.assert(output.includes('+1 (415) 555-0132'), 'output contains +1 (415) 555-0132');
  t.assert(output.includes('415-555-0198'), 'output contains 415-555-0198');
  t.assert(output.includes('+44 20 7946 0018'), 'output contains +44 20 7946 0018');
  t.assert(output.includes('(212) 555-0147'), 'output contains (212) 555-0147');

  // Semantic checks: surrounding prose / non-phone text should be stripped
  t.assert(!output.includes('Priya'), 'output does not contain non-phone prose (Priya)');
  t.assert(!output.includes('Customer directory'), 'output does not contain heading prose');

  // Deduplication: duplicate 415-555-0198 in input should appear once
  const occurrences = (output.match(/415-555-0198/g) || []).length;
  t.assert(occurrences === 1, `duplicate phone deduped to 1 occurrence (got ${occurrences})`);

  // Exactly the 4 distinct expected numbers should be present (allow format variations in count check via lines)
  const lines = output.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  t.note(`output lines: ${JSON.stringify(lines)}`);
  t.assert(lines.length === 4, `output has exactly 4 extracted numbers (got ${lines.length})`);
}
