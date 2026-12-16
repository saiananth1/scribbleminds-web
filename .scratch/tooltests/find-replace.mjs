export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/find\s*(?:&|and)\s*replace/i.test(h), `heading is Find & Replace (got: "${h}")`);

  // Controls present as a customer would see them
  t.assert((await t.page.locator('textarea[name="input"]').count()) > 0, 'Source text textarea[name=input] present');
  t.assert((await t.page.locator('input[name="find"]').count()) > 0, 'Find input[name=find] present');
  t.assert((await t.page.locator('input[name="replace"]').count()) > 0, 'Replace with input[name=replace] present');
  t.assert((await t.page.locator('input[name="regex"]').count()) > 0, 'regex checkbox present');
  t.assert((await t.page.locator('input[name="ignoreCase"]').count()) > 0, 'ignoreCase checkbox present');
  t.assert((await t.page.getByRole('button', { name: 'Replace All' }).count()) > 0, 'primary "Replace All" button present');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if ((await pre.count()) > 0) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt.trim();
    }
    const out = await t.page.locator('[data-wb-output]').first().innerText().catch(() => '');
    return (out || '').trim();
  };

  const waitForEquals = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out === expected) return out;
      const err = await t.errorText().catch(() => '');
      if (err && out) break;
      await t.page.waitForTimeout(300);
    }
    return out;
  };

  // ---- PRIMARY real use case: rebrand a customer email (custom, not Try sample) ----
  const input = [
    'Dear Acme Corp,',
    'Your invoice #1042 from Acme Corp is due on Friday.',
    'Please pay Acme Corp by Friday to avoid late fees.',
  ].join('\n');
  const expected = [
    'Dear Northwind Traders,',
    'Your invoice #1042 from Northwind Traders is due on Friday.',
    'Please pay Northwind Traders by Friday to avoid late fees.',
  ].join('\n');

  await t.fill('input', input);
  await t.fill('find', 'Acme Corp');
  await t.fill('replace', 'Northwind Traders');
  // Ensure case-sensitive plain mode: uncheck boxes if checked
  for (const name of ['regex', 'ignoreCase']) {
    const box = t.page.locator(`input[name="${name}"]`).first();
    if ((await box.count()) > 0 && (await box.isChecked().catch(() => false))) {
      await box.click();
    }
  }
  await t.page.waitForTimeout(200);
  await t.clickButton('Replace All');
  await t.waitSettled(8000).catch(() => null);
  const out = await waitForEquals(expected, 15000);
  t.note(`primary output: ${JSON.stringify(out)}`);
  t.assert(out.length > 0, 'output non-empty after Replace All');
  t.assert(out === expected, `bulk replace exact output (got: ${JSON.stringify(out)})`);
  t.assert(!out.includes('Acme Corp'), 'no "Acme Corp" remains in output');
  t.assert((out.match(/Northwind Traders/g) || []).length === 3, 'all 3 occurrences replaced with Northwind Traders');
  t.assert(out.includes('invoice #1042'), 'unrelated text preserved (#1042)');

  // ---- SECOND real use: case-insensitive replace ----
  const input2 = 'The DRAFT is ready. This draft needs review — bring the Draft to the meeting.';
  const expected2 = 'The final is ready. This final needs review — bring the final to the meeting.';
  await t.fill('input', input2);
  await t.fill('find', 'draft');
  await t.fill('replace', 'final');
  const ic = t.page.locator('input[name="ignoreCase"]').first();
  if ((await ic.count()) > 0 && !(await ic.isChecked().catch(() => false))) {
    await ic.click();
  }
  await t.clickButton('Replace All');
  await t.waitSettled(8000).catch(() => null);
  const out2 = await waitForEquals(expected2, 15000);
  t.note(`case-insensitive output: ${JSON.stringify(out2)}`);
  t.assert(out2 === expected2, `case-insensitive replace exact (got: ${JSON.stringify(out2)})`);
  t.assert(!/draft/i.test(out2), 'no draft/DRAFT/Draft remains case-insensitively');

  // Download if offered (text tools may expose one); non-blocking semantic check via output above.
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link offered for this text output (output text verified instead)');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
