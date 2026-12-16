export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/word/i.test(h) && /character/i.test(h), `heading mentions Word & Character Counter: ${h.trim()}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `text input textarea present (count=${textareaCount})`);

  const countBtnCount = await t.page.getByRole('button', { name: 'Count Text' }).count();
  t.assert(countBtnCount > 0, `primary "Count Text" button present (count=${countBtnCount})`);

  // Realistic custom input (NOT the built-in sample)
  const custom = 'The quick brown fox jumps over the lazy dog.\n\nScribbleMinds counts words locally in your browser!';
  // Expected, computed independently from the source spec in text-suite.ts:
  // words=16, chars=97, charsNoSpaces=81, lines=3, sentences=2, paragraphs=2, reading ~1 min
  t.assert(custom.length === 97, `fixture length sanity is 97 (got ${custom.length})`);

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}); falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  await t.page.waitForTimeout(300);

  await t.clickButton('Count Text');
  const settled = await t.waitSettled(20000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);
  t.assert(settled.kind === 'output', `tool produced output after Count Text (kind=${settled.kind})`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  let out = '';
  try { out = await t.outputText(); } catch {}
  if (!out) {
    out = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  }
  out = (out || '').trim();
  t.note(`output[0:600]: ${out.slice(0, 600)}`);
  t.assert(out.length > 0, 'output panel is non-empty');

  const norm = out.replace(/\s+/g, ' ');
  // Meta line may render outside [data-wb-output]; check whole page text as a customer would see it.
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  const bodyNorm = (bodyText || '').replace(/\s+/g, ' ');
  t.note(`body contains meta 16 words=${bodyNorm.includes('16 words')} 97 characters=${bodyNorm.includes('97 characters')}`);
  t.assert(bodyNorm.includes('16 words') || /Words\D{0,4}16/.test(norm), 'meta/output contains "16 words" (or Words row = 16)');
  t.assert(bodyNorm.includes('97 characters') || /Characters \(with spaces\)\D{0,4}97/.test(norm), 'meta/output contains "97 characters" (or Characters row = 97)');

  // Semantic row checks from the rendered table
  const rows = await t.page.evaluate(() => {
    const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
    return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
  }).catch(() => []);
  t.note(`rows: ${JSON.stringify(rows)}`);
  const rowVal = (label) => {
    const r = rows.find((r) => r[0] && r[0].toLowerCase().includes(label.toLowerCase()));
    return r ? (r[1] || '') : null;
  };
  t.assert(rowVal('Words') === '16', `Words row = 16 (got ${rowVal('Words')})`);
  t.assert(rowVal('Characters (with spaces)') === '97', `Characters (with spaces) = 97 (got ${rowVal('Characters (with spaces)')})`);
  t.assert(rowVal('Characters (no spaces)') === '81', `Characters (no spaces) = 81 (got ${rowVal('Characters (no spaces)')})`);
  t.assert(rowVal('Lines') === '3', `Lines = 3 (got ${rowVal('Lines')})`);
  t.assert(rowVal('Sentences') === '2', `Sentences = 2 (got ${rowVal('Sentences')})`);
  t.assert(rowVal('Paragraphs') === '2', `Paragraphs = 2 (got ${rowVal('Paragraphs')})`);

  const reading = rowVal('reading time') || '';
  t.assert(/1\s*min/.test(reading), `Estimated reading time shows ~1 min for 16 words (got "${reading}")`);

  // Second custom pass: proves counts update dynamically and are not sample/static residue
  const custom2 = 'Hello brave new world.';
  // words=4, chars=22, charsNoSpaces=18, lines=1, sentences=1, paragraphs=1
  try {
    await t.fill('input', custom2);
  } catch {
    await t.fillFirstTextarea(custom2);
  }
  await t.clickButton('Count Text');
  // Poll until the table reflects the new input (old output is still in DOM initially)
  let updated = false;
  try {
    await t.page.waitForFunction(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      const rows = trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
      const w = rows.find((r) => r[0] && /words/i.test(r[0]));
      return w && w[1] === '4';
    }, null, { timeout: 10000 });
    updated = true;
  } catch {}
  t.assert(updated, 'second count updates Words to 4 for custom2 input');
  if (updated) {
    const rows2 = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    const rv2 = (label) => {
      const r = rows2.find((r) => r[0] && r[0].toLowerCase().includes(label.toLowerCase()));
      return r ? (r[1] || '') : null;
    };
    t.note(`rows2: ${JSON.stringify(rows2)}`);
    t.assert(rv2('Characters (with spaces)') === '22', `custom2 Characters (with spaces) = 22 (got ${rv2('Characters (with spaces)')})`);
    t.assert(rv2('Lines') === '1', `custom2 Lines = 1 (got ${rv2('Lines')})`);
    t.assert(rv2('Sentences') === '1', `custom2 Sentences = 1 (got ${rv2('Sentences')})`);
  }
}
