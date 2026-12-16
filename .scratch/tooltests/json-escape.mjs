export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/json/i.test(heading) && /escape/i.test(heading), `heading mentions JSON Escape: "${heading}"`);

  // Controls: raw-string textarea and primary Escape String button, plus Try sample.
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name="input"] present (count=${textareaCount})`);
  const escapeBtn = t.page.getByRole('button', { name: /Escape String/i });
  t.assert((await escapeBtn.count()) > 0, 'Escape String button present');
  const sampleBtn = t.page.getByRole('button', { name: /Try sample/i });
  t.note(`trySampleCount=${await sampleBtn.count()}`);

  // PRIMARY real use case with OWN realistic custom input (distinct from sample):
  // multiline, quotes, backslashes, tab — typical for embedding text in JSON.
  const custom = 'Order #4821: Alice said "ship to 12\\Main Street"\nSecond line:\tC:\\Users\\alice\\invoice.pdf\nNotes: 50% off & free returns';
  const expected = JSON.stringify(custom);
  t.note(`custom=${JSON.stringify(custom)} expected=${expected}`);

  // Fill by field name; fall back to first textarea if needed.
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(custom);
  }
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === custom, `textarea value equals custom input (len=${filledVal.length})`);

  // Run the way a customer would: click primary action.
  await t.clickButton(/Escape String/i);

  // Poll until output reflects OUR custom input (placeholder can false-positive waitSettled).
  let output = '';
  let matched = false;
  for (let i = 0; i < 40; i++) {
    output = await t
      .page.locator('[data-wb-output]')
      .first()
      .textContent()
      .then((s) => (s || '').trim())
      .catch(() => '');
    if (output === expected) {
      matched = true;
      break;
    }
    // Brief settle helper between polls
    await t.page.waitForTimeout(400);
  }
  t.note(`output=${output}`);

  t.assert(output.length > 0, 'output non-empty after Escape String');
  t.assert(!/Enter input or click Try sample/i.test(output), 'output is not the initial placeholder');
  t.assert(matched || output === expected, `output exactly equals JSON.stringify(custom): ${expected}`);
  t.assert(output.includes('\\n'), 'output contains escaped newline \\n for line break');
  t.assert(output.includes('\\"ship to 12\\\\Main Street\\"'), 'output contains escaped quotes and backslash in "ship to 12\\Main Street"');
  t.assert(output.includes('\\t'), 'output contains escaped tab \\t');
  t.assert(output.includes('C:\\\\Users\\\\alice\\\\invoice.pdf'), 'output contains escaped Windows path C:\\Users\\alice\\invoice.pdf');

  // Semantic round-trip: parsing the output must yield exactly the custom raw text.
  let roundTripOk = false;
  try {
    roundTripOk = JSON.parse(output) === custom;
  } catch {}
  t.assert(roundTripOk, 'JSON.parse(output) round-trips to custom input');

  // No visible error
  let errText = '';
  try {
    errText = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '').trim() : '';
    });
  } catch {}
  t.note(`errorText=${errText}`);
  t.assert(!errText, `no tool error displayed${errText ? `: ${errText}` : ''}`);

  // Also exercise waitSettled for harness compatibility (should already be output, not error)
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled=${settled.kind}`);
  t.assert(settled.kind !== 'error', 'waitSettled did not report error');
}
