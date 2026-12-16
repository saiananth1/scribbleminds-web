export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/regex patterns/i.test(heading), `heading is Regex Patterns (got: ${heading.trim()})`);

  // Verify the expected controls are present before filling them.
  const inputCount = await t.page.locator('[name="input"]').count();
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.note(`input count: ${inputCount}, textarea count: ${textareaCount}`);
  t.assert(inputCount >= 1, 'input field present');
  t.assert(textareaCount >= 1, 'input is a textarea');

  const runBtnCount = await t.page.getByRole('button', { name: /Regex Patterns/i }).count();
  t.assert(runBtnCount >= 1, 'Regex Patterns primary button present');

  async function pollOutput(predicate, timeoutMs = 20000) {
    let output = '';
    let body = '';
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await t.page.waitForTimeout(500);
      output = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '') : '';
      }).catch(() => '');
      body = await t.page.locator('body').innerText().catch(() => '');
      if (predicate(output, body)) break;
    }
    return { output, body };
  }

  // Primary custom scenario (not just Try sample): a developer searching
  // the library for an email-validation pattern.
  await t.fill('input', 'email');
  const inputVal = await t.page.locator('[name="input"]').first().inputValue();
  t.assert(inputVal === 'email', `search value applied (got: ${inputVal})`);

  await t.clickButton('Regex Patterns');

  // Poll until output reflects OUR custom query (waitSettled can false-positive on placeholder).
  const emailPattern = '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}';
  const first = await pollOutput(
    (output, body) => output.includes(emailPattern) && /1 pattern\(s\)/.test(body)
  );
  const output = first.output;
  const body = first.body;
  const err = await t.errorText();
  t.note(`output(first 500): ${(output || '').slice(0, 500)}`);
  t.note(`error: ${err || '(none)'}`);

  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(body.includes('1 pattern(s)'), 'meta reports 1 pattern(s) for email search');
  t.assert(output.includes('Email:'), 'output lists Email pattern');
  t.assert(output.includes(emailPattern), 'output contains exact Email regex pattern');
  t.assert(output.includes('Standard email addresses.'), 'output contains Email use description');
  t.assert(
    output.includes(`Email: ${emailPattern} — Standard email addresses.`),
    'output line is exactly "Email: <pattern> — Standard email addresses."'
  );
  // Filtering proof: unrelated patterns from the full library are gone.
  t.assert(!output.includes('UUID:'), 'filtered output excludes UUID pattern');
  t.assert(!output.includes('IPv4:'), 'filtered output excludes IPv4 pattern');

  // Second realistic search on the same page: UUIDs.
  await t.fill('input', 'uuid');
  await t.clickButton('Regex Patterns');
  const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  const second = await pollOutput(
    (out, b) => out.includes(uuidPattern) && /1 pattern\(s\)/.test(b) && !out.includes('Email:')
  );
  const output2 = second.output;
  const body2 = second.body;
  const err2 = await t.errorText();
  t.note(`uuid output(first 500): ${(output2 || '').slice(0, 500)}`);
  t.note(`uuid error: ${err2 || '(none)'}`);

  t.assert(!err2, `no tool error on uuid search${err2 ? `: ${err2}` : ''}`);
  t.assert(body2.includes('1 pattern(s)'), 'meta reports 1 pattern(s) for uuid search');
  t.assert(output2.includes(`UUID: ${uuidPattern} — UUID any version.`), 'uuid output line is exact');
  t.assert(!output2.includes('Email:'), 'uuid filtered output excludes Email pattern');
}
