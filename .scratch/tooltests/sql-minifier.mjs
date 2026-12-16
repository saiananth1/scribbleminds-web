export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/SQL Query Minifier/i.test(h), `heading mentions SQL Query Minifier: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: 'Minify SQL' }).count();
  t.assert(btnCount > 0, `primary "Minify SQL" button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/SQL query/i.test(bodyText), 'page shows SQL query field label');
  t.assert(/Minify SQL/i.test(bodyText), 'page shows Minify SQL action');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForEquals = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.trim() === expected) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // Primary custom use case: realistic formatted SQL with comments and extra whitespace
  const custom1 = [
    '-- Get active customers renamed for QA',
    'SELECT   u.id,',
    '         u.name,',
    '         u.email',
    'FROM     users u',
    '-- join their orders',
    'JOIN orders o',
    '  ON o.user_id = u.id',
    'WHERE u.active = TRUE',
    "  AND u.created_at >= '2026-01-01'",
    'ORDER BY u.name;',
  ].join('\n');
  const expected1 = "SELECT u.id, u.name, u.email FROM users u JOIN orders o ON o.user_id = u.id WHERE u.active = TRUE AND u.created_at >= '2026-01-01' ORDER BY u.name;";

  await t.fill('input', custom1);
  await t.page.waitForTimeout(300);
  await t.clickButton('Minify SQL');
  let out1 = await waitForEquals(expected1, 15000);
  t.note(`output1: ${JSON.stringify(out1.trim())}`);
  t.assert(out1.trim().length > 0, 'output non-empty after Minify SQL (custom input)');
  t.assert(out1.trim() === expected1, `minified output exactly matches expected single-line SQL (got: "${out1.trim()}")`);
  t.assert(!out1.includes('-- Get active'), 'output strips -- line comment');
  t.assert(!out1.includes('-- join'), 'output strips inline -- comment');
  t.assert(!out1.includes('\n'), 'output is single-line (no newlines)');
  t.assert(out1.includes('SELECT u.id, u.name, u.email FROM users u'), 'output preserves SELECT/FROM collapsed spacing');
  t.assert(out1.includes("u.created_at >= '2026-01-01'"), 'output preserves WHERE date literal correctly');
  t.assert(/Minified \d+ → \d+ chars/.test(await t.page.locator('[data-wb-output]').first().innerText().catch(() => '') + ' ' + bodyText) || out1.trim().length < custom1.length, 'output is shorter than input (minified)');

  // Second distinct custom input to prove transformation is not placeholder/sample
  const custom2 = "SELECT  *\nFROM   products\nWHERE price >  100 -- expensive only\nLIMIT 10;";
  const expected2 = 'SELECT * FROM products WHERE price > 100 LIMIT 10;';
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  await t.clickButton('Minify SQL');
  let out2 = await waitForEquals(expected2, 15000);
  t.note(`output2: ${JSON.stringify(out2.trim())}`);
  t.assert(out2.trim() === expected2, `second minification exactly matches expected (got: "${out2.trim()}")`);
  t.assert(out2.includes('products') && out2.includes('LIMIT 10'), 'second output contains custom markers products/LIMIT 10');
  t.assert(!out2.includes('expensive'), 'second output strips trailing -- comment');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  // errorText may pick up unrelated alerts; only fail if output also wrong is already covered, but note it
  t.note(`errorText: ${err || '(none)'}`);
  t.assert(out2.trim() === expected2, 'final output still correct (no blocking error)');
}
