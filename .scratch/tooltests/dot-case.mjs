export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/dot\s*case/i.test(heading), `page heading is Dot Case (got: ${heading})`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/dot\.case|convert text/i.test(bodyText), 'page describes dot.case conversion');

  async function pollForOutput(expected, timeoutMs = 20000) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
      // Harness output element
      let out = '';
      if (typeof t.outputText === 'function') {
        out = await t.outputText().catch(() => '');
      }
      if (!out) {
        out = await t.page.evaluate(() => {
          const el = document.querySelector('[data-wb-output]');
          return el ? (el.textContent || '').trim() : '';
        }).catch(() => '');
      }
      last = out || '';
      // Fallback: any readonly output textarea / pre
      if (!last.includes(expected)) {
        const alt = await t.page.evaluate(() => {
          const candidates = [];
          document.querySelectorAll('textarea, pre, code, output').forEach((el) => {
            const v = ('value' in el ? el.value : '') || el.textContent || '';
            if (v && v.trim()) candidates.push(v.trim());
          });
          return candidates.join('\n');
        }).catch(() => '');
        if (alt.includes(expected)) last = alt;
      }
      if (last.includes(expected)) return last;
      const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
      if (err) return `ERROR:${err}`;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // Primary custom case: realistic heading with camelCase words
  const custom1 = 'UserAccount SettingsPanel Overview';
  const expected1 = 'user.account.settings.panel.overview';
  await t.fillFirstTextarea(custom1);
  t.note(`filled first case: ${custom1} -> expect ${expected1}`);

  // Click primary action if present (live workbenches may already run; click is harmless if button exists)
  try {
    const btnCount = await t.page.getByRole('button', { name: /dot case/i }).count();
    t.note(`Dot Case button count: ${btnCount}`);
    if (btnCount > 0) await t.clickButton(/dot case/i);
  } catch (e) {
    t.note(`Dot Case button click skipped/failed: ${String(e).slice(0, 200)}`);
  }

  let out1 = await pollForOutput(expected1, 20000);
  t.note(`output1: ${out1.slice(0, 300)}`);
  t.assert(out1.includes(expected1), `output contains ${expected1}`);
  const settled1 = await t.waitSettled(3000).catch(() => null);
  t.note(`waitSettled1: ${JSON.stringify(settled1).slice(0, 200)}`);

  // Second custom case to prove output reflects new user input, not placeholder/sample
  const custom2 = 'InvoicePaymentReminderForMarch2026';
  const expected2 = 'invoice.payment.reminder.for.march2026';
  await t.fillFirstTextarea(custom2);
  try {
    const btnCount = await t.page.getByRole('button', { name: /dot case/i }).count();
    if (btnCount > 0) await t.clickButton(/dot case/i);
  } catch (e) {
    t.note(`second Dot Case click skipped: ${String(e).slice(0, 200)}`);
  }
  let out2 = await pollForOutput(expected2, 20000);
  t.note(`output2: ${out2.slice(0, 300)}`);
  t.assert(out2.includes(expected2), `second output contains ${expected2}`);

  // Ensure output is not the sample placeholder text transformed
  t.assert(!out2.includes('scribbleminds.runs.locally'), 'output does not contain sample placeholder transform');
}
