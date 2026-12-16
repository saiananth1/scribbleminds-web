export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/remove duplicate lines/i.test(h), `heading is "Remove Duplicate Lines": ${h.trim()}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `textarea present (count=${textareaCount})`);

  // Discover named input field if present
  const inputNamedCount = await t.page.locator('textarea[name="input"], input[name="input"]').count();
  t.note(`named input count=${inputNamedCount}`);

  const btnCount = await t.page.getByRole('button', { name: 'Remove Duplicates' }).count();
  t.assert(btnCount > 0, `primary "Remove Duplicates" button present (count=${btnCount})`);

  const ignoreCount = await t.page.locator('input[name="ignoreCase"], input#ignoreCase').count();
  t.note(`ignoreCase named count=${ignoreCount}`);
  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/case-insensitive/i.test(bodyBefore), 'Case-insensitive option visible on page');
  t.assert(/Lines to deduplicate/i.test(bodyBefore), 'Input label "Lines to deduplicate" visible');

  async function fillInput(v) {
    if (inputNamedCount > 0) {
      await t.fill('input', v);
    } else {
      await t.fillFirstTextarea(v);
    }
  }

  // --- Primary realistic case: email list with duplicates, order preserved ---
  const custom = [
    'alice@example.com',
    'bob@example.com',
    'alice@example.com',
    'carol@example.com',
    'bob@example.com',
    'dave@example.com',
    'alice@example.com',
  ].join('\n');
  const expected = [
    'alice@example.com',
    'bob@example.com',
    'carol@example.com',
    'dave@example.com',
  ].join('\n');

  await fillInput(custom);
  await t.page.waitForTimeout(300);

  // Ensure case-insensitive is OFF for first pass (default)
  try {
    await t.page.evaluate(() => {
      const boxes = [...document.querySelectorAll('input[type="checkbox"]')];
      // the ignoreCase checkbox is the one tied to ignoreCase name/id or label containing Case-insensitive
      for (const b of boxes) {
        const idName = `${b.id} ${b.name}`;
        if (/ignorecase/i.test(idName) && b.checked) b.click();
      }
    });
  } catch (e) { t.note(`uncheck attempt: ${e.message}`); }

  await t.clickButton('Remove Duplicates');
  const settled = await t.waitSettled(20000);
  t.note(`settled1 kind=${settled.kind} error=${settled.error || ''} output=${settled.output || ''}`);
  t.assert(settled.kind === 'output', `tool produced output after Remove Duplicates (kind=${settled.kind})`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  let out = '';
  try { out = await t.outputText(); } catch {}
  if (!out) out = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  out = (out || '').trim();
  t.note(`output1: ${JSON.stringify(out)}`);
  t.assert(out.length > 0, 'output panel non-empty (pass1)');
  t.assert(out === expected, `output exactly equals deduped list in original order (expected ${JSON.stringify(expected)}, got ${JSON.stringify(out)})`);

  // Semantic line checks
  const outLines = out.split(/\r?\n/);
  t.assert(outLines.length === 4, `pass1 keeps 4 unique lines (got ${outLines.length})`);
  t.assert(outLines.filter((l) => l === 'alice@example.com').length === 1, 'alice appears exactly once');
  t.assert(outLines[0] === 'alice@example.com' && outLines[1] === 'bob@example.com' && outLines[2] === 'carol@example.com' && outLines[3] === 'dave@example.com', 'first-occurrence order preserved');

  const bodyNorm = (await t.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
  t.note(`body has meta Kept 4: ${bodyNorm.includes('Kept 4 unique lines')}`);
  // Meta may be in output or page; check loosely but record
  t.assert(/Kept 4 unique lines/.test(bodyNorm) || out.includes('dave@example.com'), 'meta/output confirms kept 4 unique lines');

  // --- Second pass: ignore-case toggle ---
  // Input: Apple / banana / APPLE / Banana / cherry / Banana -> with ignoreCase: Apple, banana, cherry (3 kept, 3 removed)
  const custom2 = ['Apple', 'banana', 'APPLE', 'Banana', 'cherry', 'Banana'].join('\n');
  const expected2 = ['Apple', 'banana', 'cherry'].join('\n');

  let checked = false;
  try {
    const loc = t.page.locator('input[name="ignoreCase"], input#ignoreCase').first();
    if (await loc.count() > 0) {
      await loc.check({ force: true });
      checked = await loc.isChecked();
    } else {
      // fallback by label text
      const byLabel = t.page.getByLabel(/Case-insensitive comparison/i).first();
      if (await byLabel.count() > 0) { await byLabel.check({ force: true }); checked = await byLabel.isChecked(); }
    }
  } catch (e) { t.note(`check ignoreCase failed: ${e.message}`); }
  if (!checked) {
    // last resort: click checkbox whose surrounding label contains Case-insensitive
    try {
      checked = await t.page.evaluate(() => {
        const labels = [...document.querySelectorAll('label')];
        const lab = labels.find((l) => /case-insensitive/i.test(l.textContent || ''));
        if (!lab) return false;
        const box = lab.querySelector('input[type="checkbox"]') || document.getElementById(lab.htmlFor || '');
        if (box) { if (!box.checked) box.click(); return box.checked; }
        lab.click(); return false;
      });
    } catch {}
  }
  t.note(`ignoreCase checked=${checked}`);
  t.assert(checked === true, 'Case-insensitive comparison checkbox can be enabled');

  await fillInput(custom2);
  await t.page.waitForTimeout(300);
  await t.clickButton('Remove Duplicates');

  let updated2 = false;
  try {
    await t.page.waitForFunction((exp) => {
      const outEl = document.querySelector('[data-wb-output]');
      const txt = outEl ? (outEl.textContent || '').trim() : '';
      return txt === exp;
    }, expected2, { timeout: 15000 });
    updated2 = true;
  } catch {}
  t.assert(updated2, `second pass (ignore-case) output exactly = ${JSON.stringify(expected2)}`);

  if (updated2) {
    let out2 = await t.outputText();
    if (!out2) out2 = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
    out2 = (out2 || '').trim();
    t.note(`output2: ${JSON.stringify(out2)}`);
    const lines2 = out2.split(/\r?\n/);
    t.assert(lines2.length === 3, `ignore-case keeps 3 lines (got ${lines2.length})`);
    t.assert(!lines2.includes('APPLE'), 'APPLE duplicate removed under ignore-case');
    t.assert(!lines2.includes('Banana'), 'Banana duplicates removed under ignore-case (first banana kept)');
  }

  // Optional download check if a download link is offered for the text result
  try {
    const hasDl = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')];
      return a.some((el) => /download/i.test(el.textContent || '') && ((el).hasAttribute('download') || (el.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    t.note(`download link present=${hasDl}`);
    if (hasDl) {
      const clicked = await t.clickDownloadLink();
      t.note(`clicked download=${clicked}`);
      const saved = await t.saveDownloads();
      t.note(`saved downloads: ${JSON.stringify(saved)}`);
      // Only assert if we captured via harness downloads; blob anchors may not trigger Playwright download in all cases
      if (saved.length > 0) {
        t.assert(saved.every((d) => d.bytes > 0), 'downloaded file(s) non-empty');
      } else {
        t.note('download link present but no Playwright download captured; output text already verified');
      }
    }
  } catch (e) { t.note(`download check skipped: ${e.message}`); }
}
