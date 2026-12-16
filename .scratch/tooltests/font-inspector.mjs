export default async function run(t) {
  async function snapshot() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    return { out, body, combined: `${out}\n${body}` };
  }

  async function waitForOutput(needles, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    let snap = { out: '', body: '', combined: '' };
    let err = '';
    while (Date.now() < deadline) {
      snap = await snapshot();
      err = await t.errorText().catch(() => '');
      if (err) break;
      const allFound = needles.every((n) => (n instanceof RegExp ? n.test(snap.combined) : snap.combined.includes(n)));
      if (allFound) break;
      await t.page.waitForTimeout(400);
    }
    return { ...snap, err };
  }

  // (1) Open page and verify heading / controls
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/font/i.test(heading), `heading is Font (got: "${heading}")`);

  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  t.assert(inputCount > 0, `font-family input control present (count=${inputCount})`);

  const initialVal = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.note(`initial input value: ${initialVal}`);
  // Default may be the sample stack; do not rely on it — custom input below must drive output.

  const btnCount = await t.page.getByRole('button', { name: /^Font$/i }).count();
  t.note(`primary "Font" button count=${btnCount}`);

  // (2) PRIMARY real use case with OWN realistic custom input (not Try sample):
  // A serif display stack a designer would inspect before shipping CSS.
  const customStack = `'Playfair Display', Georgia, 'Times New Roman', serif`;
  const expectedCss = `font-family: "Playfair Display", Georgia, "Times New Roman", serif;`;
  await t.fill('input', customStack);
  await t.page.waitForTimeout(400);
  const filledVal = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customStack, `input filled with custom stack (got: "${filledVal}")`);

  // (3) Run the way a customer would: click primary action button if present
  // (liveRun tools may also update instantly on fill).
  try {
    if (btnCount > 0) {
      await t.clickButton(/^Font$/i);
      t.note('clicked primary Font button');
    } else {
      t.note('no Font button visible; relying on live run on input');
    }
  } catch (e) {
    t.note(`Font button click note: ${String(e).slice(0, 200)}`);
  }

  // (4) Poll until output reflects OUR custom input, not the default Inter stack
  const first = await waitForOutput([expectedCss, 'Playfair Display', 'Times New Roman', /4 entr/i], 45000);
  t.note(`first outputText[:1200]=${first.out.slice(0, 1200)}`);
  t.note(`first combined excerpt: ${first.combined.slice(0, 2500).replace(/\s+/g, ' ')}`);
  t.note(`first error=${first.err || '(none)'}`);

  t.assert(!first.err, `no tool error for custom stack${first.err ? `: ${first.err}` : ''}`);
  t.assert(first.combined.includes(expectedCss), `output contains correctly transformed CSS: ${expectedCss}`);
  t.assert(/4 entries in the stack/i.test(first.combined), 'output reports 4 entries in the stack');
  t.assert(first.combined.includes('Playfair Display'), 'output table names Playfair Display');
  t.assert(first.combined.includes('Georgia'), 'output table names Georgia');
  t.assert(first.combined.includes('Times New Roman'), 'output table names Times New Roman (quotes stripped in table)');
  t.assert(/generic fallback/i.test(first.combined), 'output marks serif as generic fallback');
  t.assert(/named family/i.test(first.combined), 'output marks Playfair Display etc. as named family');
  // Default stack would produce Inter css; ensure custom replaced it in the CSS line
  t.assert(!first.combined.includes('font-family: Inter'), 'custom output is not the default Inter stack');

  // Second custom run: monospace stack — proves quoting only for multi-word named families
  // and that re-running replaces previous output (not stale).
  const custom2 = `Fira Code, ui-monospace, monospace`;
  const expected2 = `font-family: "Fira Code", ui-monospace, monospace;`;
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  try {
    if (await t.page.getByRole('button', { name: /^Font$/i }).count() > 0) {
      await t.clickButton(/^Font$/i);
      t.note('clicked Font button for second stack');
    }
  } catch (e) {
    t.note(`second Font click note: ${String(e).slice(0, 200)}`);
  }
  const second = await waitForOutput([expected2, /3 entries in the stack/i], 45000);
  t.note(`second outputText[:1200]=${second.out.slice(0, 1200)}`);
  t.note(`second error=${second.err || '(none)'}`);
  t.assert(!second.err, `no tool error for second stack${second.err ? `: ${second.err}` : ''}`);
  t.assert(second.combined.includes(expected2), `second output contains: ${expected2}`);
  t.assert(/3 entries in the stack/i.test(second.combined), 'second output reports 3 entries in the stack');
  t.assert(second.combined.includes('Fira Code'), 'second output names Fira Code');
  t.assert(!second.out.includes('Playfair Display'), 'second output replaced first custom stack (not stale)');

  // Report tool: no download expected; only validate if one appears
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0), 'any captured download is non-empty');
  } else {
    t.note('no download expected for font-inspector report tool; verified via output text');
  }
}
