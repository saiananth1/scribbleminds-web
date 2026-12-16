export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(!!heading && /fancy/i.test(heading), `heading mentions Fancy: ${heading}`);

  const textareaCount = await t.page.locator('textarea[name="input"], textarea[data-wb-field]').count();
  t.assert(textareaCount >= 1, `has input textarea (count=${textareaCount})`);

  // Primary action button should be present for a customer to click
  const runBtnCount = await t.page.locator('[data-wb-run]').count();
  const runBtnText = runBtnCount ? ((await t.page.locator('[data-wb-run]').first().textContent()) || '').trim() : '';
  t.note(`run button count=${runBtnCount} text=${runBtnText}`);
  t.assert(runBtnCount >= 1, 'has primary action button [data-wb-run]');

  const sampleCount = await t.page.getByRole('button', { name: /try sample/i }).count();
  t.assert(sampleCount >= 1, `has Try sample button (count=${sampleCount})`);

  // --- Build realistic fancy Unicode input programmatically (avoids copy errors) ---
  const toBold = (s) => [...s].map((c) => {
    const code = c.codePointAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
    return c;
  }).join('');

  const toCircled = (s) => [...s].map((c) => {
    const code = c.codePointAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
    return c;
  }).join('');

  const circledDigits = ['\u2460', '\u2461', '\u2462'].join(''); // ①②③
  const fancyInput = [
    toBold('Hello World 2026'),
    `${toCircled('Zebra')} ${circledDigits}`,
    'Café résumé',
    toBold('Qx42Zz9'),
  ].join('\n');

  const expectedLines = [
    'Hello World 2026',
    'Zebra 123',
    'Cafe resume',
    'Qx42Zz9',
  ];

  t.note(`fancyInput codepoints: ${[...fancyInput.slice(0, 20)].map((c) => c.codePointAt(0).toString(16)).join(',')}`);
  t.note(`fancyInput: ${JSON.stringify(fancyInput)}`);

  // Fill the way a customer would (field name "input")
  let filled = false;
  try {
    await t.fill('input', fancyInput);
    filled = true;
  } catch (e) {
    t.note(`t.fill(input) failed fallback: ${e.message}`);
  }
  if (!filled) {
    await t.fillFirstTextarea(fancyInput);
  }
  // Verify the textarea actually holds our custom fancy text (not sample/placeholder)
  const textareaVal = await t.page.locator('textarea[name="input"], textarea[data-wb-field]').first().inputValue().catch(() => '');
  t.assert(textareaVal === fancyInput, `textarea holds custom fancy input (len=${textareaVal.length} expected ${fancyInput.length})`);
  t.assert(textareaVal.includes('2026') === false, 'textarea does NOT contain plain 2026 (still fancy/bold digits)');
  // Sanity: fancy input differs from expected plain
  t.assert(fancyInput !== expectedLines.join('\n'), 'fancy input differs from plain expected');

  // Click primary action like a customer (live-run may also fire, clicking is harmless)
  try {
    await t.clickButton(/Fancy To Plain Text/i);
    t.note('clicked primary Fancy To Plain Text button');
  } catch (e) {
    t.note(`clickButton(Fancy To Plain Text) failed: ${e.message} — relying on live run / submit locator`);
    try { await t.page.locator('[data-wb-run]').first().click({ timeout: 5000 }); } catch (e2) { t.note(`data-wb-run click also failed: ${e2.message}`); }
  }

  // Poll until output reflects OUR custom input — do not trust waitSettled placeholder
  let output = '';
  let lastOutput = '';
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    lastOutput = output;
    if (expectedLines.every((line) => output.includes(line))) break;
    // Early error check
    const err = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) { t.note(`error seen while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }

  t.note(`output: ${JSON.stringify(lastOutput.slice(0, 600))}`);
  t.assert(lastOutput.length > 0, 'output non-empty');
  t.assert(!/Enter input or click Try sample/.test(lastOutput), 'output is not placeholder text');

  for (const line of expectedLines) {
    t.assert(lastOutput.includes(line), `output contains plain "${line}"`);
  }
  t.assert(lastOutput.includes('Hello World 2026'), 'bold math text converted to Hello World 2026');
  t.assert(lastOutput.includes('Zebra 123'), 'circled letters/digits converted');
  t.assert(lastOutput.includes('Cafe resume'), 'accented Café résumé stripped to Cafe resume');
  t.assert(lastOutput.includes('Qx42Zz9'), 'mixed-case bold alphanumeric converted exactly');

  // Fancy chars should be gone from output (no bold/circled remnants for our tokens)
  t.assert(!lastOutput.includes(toBold('Hello')), 'output has no mathematical-bold Hello remnants');
  t.assert(!lastOutput.includes(toCircled('Zebra')), 'output has no circled Zebra remnants');
  t.assert(!lastOutput.includes('é'), 'output has no accented é remnants');

  const errText = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-error]');
    return el && !el.hidden ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errText, `no tool error shown (err="${errText}")`);

  await t.screenshot().catch(() => {});
}
