export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/relative time/i.test(heading || ''), `heading mentions Relative Time: ${heading}`);

  // Verify controls present before running
  const hasInput = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea')];
    return els.some((el) => (el.getAttribute('name') || '') === 'input' || (el.id || '').includes('input'));
  }).catch(() => false);
  // Fallback: any visible text input
  const firstInputCount = await t.page.locator('input[type="text"], input:not([type])').count().catch(() => 0);
  t.assert(hasInput || firstInputCount > 0, 'date/timestamp input control present');
  t.note(`hasInput=${hasInput} textInputs=${firstInputCount}`);

  const hasAction = await t.page.getByRole('button', { name: /Format Relative/i }).count().catch(() => 0);
  t.assert(hasAction > 0, 'primary "Format Relative" button present');

  if (!(hasInput || firstInputCount > 0) || hasAction === 0) {
    const body = await t.page.evaluate(() => document.body.innerText.slice(0, 1500)).catch(() => '');
    t.note(`page body preview: ${body}`);
  }

  // Helper to fill the input robustly
  async function fillInput(value) {
    try {
      await t.fill('input', value);
      const v = await t.page.locator('input[name="input"], textarea[name="input"]').first().inputValue().catch(async () => {
        return await t.page.locator('input[type="text"], input:not([type])').first().inputValue().catch(() => '');
      });
      if (v === value) return true;
      t.note(`fill('input') value mismatch: got ${JSON.stringify(v)}`);
    } catch (e) {
      t.note(`fill('input') failed: ${e.message}`);
    }
    await t.fillFirstInput(value);
    return true;
  }

  async function pollFor(expected, label, timeoutMs = 15000) {
    const started = Date.now();
    let lastOut = '';
    let lastBody = '';
    while (Date.now() - started < timeoutMs) {
      lastOut = await t.outputText().catch(() => '');
      if (lastOut && lastOut.includes(expected)) {
        t.note(`${label}: poll matched in ${Date.now() - started}ms output=${JSON.stringify(lastOut)}`);
        return lastOut;
      }
      // Also check whole page text in case output is in a different container
      lastBody = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '') : document.body.innerText;
      }).catch(() => '');
      if (lastBody && lastBody.includes(expected)) {
        // Ensure it's not just the input placeholder echoing; outputText path takes precedence,
        // but body match after clicking is acceptable evidence if data-wb-output updated.
        // Require data-wb-output presence OR body contains expected and not just input value.
        t.note(`${label}: body matched in ${Date.now() - started}ms`);
        // Prefer returning body for assertion, but note outputText
        t.note(`${label}: outputText=${JSON.stringify(lastOut)} bodySnippet=${JSON.stringify(lastBody.slice(0, 300))}`);
        return lastBody;
      }
      const err = await t.errorText().catch(() => '');
      if (err) t.note(`${label}: error seen: ${err}`);
      await t.page.waitForTimeout(400);
    }
    t.note(`${label}: timeout after ${timeoutMs}ms lastOut=${JSON.stringify(lastOut)} lastBody=${JSON.stringify((lastBody || '').slice(0, 500))}`);
    return lastOut || lastBody || '';
  }

  // Case 1: exactly 3 days ago -> "3 days ago"
  const now = Date.now();
  const threeDaysAgo = new Date(now - 3 * 86400 * 1000).toISOString();
  t.note(`case1 input (3 days ago): ${threeDaysAgo}`);
  await fillInput(threeDaysAgo);

  // Click primary action like a customer
  try {
    await t.clickButton(/Format Relative/i);
  } catch (e) {
    t.note(`clickButton Format Relative failed: ${e.message}, trying text match`);
    await t.page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const b = btns.find((x) => /format relative/i.test(x.textContent || ''));
      if (b) b.click();
    });
  }

  const out1 = await pollFor('3 days ago', 'case1');
  t.assert(/3 days ago/i.test(out1), `case1 output contains "3 days ago" for ${threeDaysAgo} (got: ${JSON.stringify(out1.slice(0, 300))})`);

  // Case 2: 2 days in future -> "in 2 days" (Intl numeric:auto)
  const twoDaysAhead = new Date(Date.now() + 2 * 86400 * 1000).toISOString();
  t.note(`case2 input (2 days ahead): ${twoDaysAhead}`);
  await fillInput(twoDaysAhead);
  try {
    await t.clickButton(/Format Relative/i);
  } catch (e) {
    t.note(`case2 click failed: ${e.message}`);
    await t.page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const b = btns.find((x) => /format relative/i.test(x.textContent || ''));
      if (b) b.click();
    });
  }
  const out2 = await pollFor('in 2 days', 'case2');
  t.assert(/in 2 days/i.test(out2), `case2 output contains "in 2 days" for ${twoDaysAhead} (got: ${JSON.stringify(out2.slice(0, 300))})`);

  const finalErr = await t.errorText().catch(() => '');
  t.note(`finalError: ${JSON.stringify(finalErr)}`);
  t.assert(!finalErr || /in 2 days/i.test(out2), `no blocking error at end (err=${JSON.stringify(finalErr)})`);
}
