export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/regex escape/i.test(heading), `heading mentions Regex Escape: "${heading.trim()}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name="input"] present (count=${textareaCount})`);
  const runBtnCount = await t.page.getByRole('button', { name: /Regex Escape/i }).count();
  t.assert(runBtnCount > 0, 'Regex Escape primary button present');
  const sampleBtn = t.page.getByRole('button', { name: /Try sample/i });
  t.note(`trySampleCount=${await sampleBtn.count()}`);

  // PRIMARY real use case with OWN realistic custom input (distinct from sample):
  // Developer wants to search literally for an invoice filename / amount in a regex.
  const custom = 'Invoice #1042: total $1,299.50 (USD) - file.report(2024).pdf? [draft] a+b ^start$ {v2} | C:\\Users\\alice\\data.csv';
  const expected = custom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  t.note(`custom=${custom}`);
  t.note(`expected=${expected}`);

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(custom);
  }
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === custom, `textarea value equals custom input (len=${filledVal.length})`);

  // Run the way a customer would
  await t.clickButton(/Regex Escape/i);

  async function pollFor(exp) {
    let output = '';
    for (let i = 0; i < 50; i++) {
      output = await t.page.locator('[data-wb-output]').first().textContent().then((s) => (s || '').trim()).catch(() => '');
      if (output === exp) break;
      await t.page.waitForTimeout(400);
    }
    return output;
  }

  const output = await pollFor(expected);
  t.note(`output=${output}`);

  t.assert(output.length > 0, 'output non-empty after Regex Escape');
  t.assert(!/Enter input or click Try sample/i.test(output), 'output is not the initial placeholder');
  t.assert(output === expected, `output exactly equals escaped custom: ${expected}`);
  t.assert(output.includes('\\$1,299\\.50'), 'output contains escaped $1,299.50');
  t.assert(output.includes('\\(USD\\)'), 'output contains escaped (USD)');
  t.assert(output.includes('file\\.report\\(2024\\)\\.pdf\\?'), 'output contains escaped filename file.report(2024).pdf?');
  t.assert(output.includes('\\[draft\\]'), 'output contains escaped [draft]');
  t.assert(output.includes('a\\+b'), 'output contains escaped a+b');
  t.assert(output.includes('\\^start\\$'), 'output contains escaped ^start$');
  t.assert(output.includes('\\{v2\\}'), 'output contains escaped {v2}');
  t.assert(output.includes('\\|'), 'output contains escaped |');
  t.assert(output.includes('C:\\\\Users\\\\alice\\\\data\\.csv'), 'output contains escaped Windows path');

  // Semantic round-trip: removing the escaping backslashes yields the original
  let roundTrip = '';
  try { roundTrip = output.replace(/\\(.)/g, '$1'); } catch {}
  t.assert(roundTrip === custom, 'unescape(output) round-trips to custom input');

  // Also verify new RegExp(expected) matches the literal custom string and not a variant
  let regexMatchesLiteral = false;
  try { regexMatchesLiteral = new RegExp(output).test(custom); } catch {}
  t.assert(regexMatchesLiteral, 'new RegExp(output) matches literal custom input');

  let errText = '';
  try { errText = await t.errorText(); } catch {}
  t.note(`errorText=${errText}`);
  t.assert(!errText, `no tool error displayed${errText ? `: ${errText}` : ''}`);

  // Second quick custom check on same page
  const custom2 = 'a.b*c+d?';
  const expected2 = custom2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // a\.b\*c\+d\?
  await t.fill('input', custom2);
  await t.clickButton(/Regex Escape/i);
  const output2 = await pollFor(expected2);
  t.note(`output2=${output2} expected2=${expected2}`);
  t.assert(output2 === expected2, `second input escaped exactly: ${expected2}`);
  t.assert(output2 === 'a\\.b\\*c\\+d\\?', 'second output is a\\.b\\*c\\+d\\?');
}
