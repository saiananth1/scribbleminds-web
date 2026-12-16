export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/JSON Dot-Path Query Evaluator/i.test(heading), `heading is JSON Dot-Path Query Evaluator (got: ${heading.trim()})`);
  t.assert(/json/i.test(heading) && /path|dot/i.test(heading), 'heading mentions JSON path/dot-path');

  // Controls present before any action
  const inputCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(inputCount > 0, `JSON document textarea present (count=${inputCount})`);
  const pathCount = await t.page.locator('input[name="path"], textarea[name="path"]').count();
  t.assert(pathCount > 0, `Path expression field present (count=${pathCount})`);
  const queryBtn = t.page.getByRole('button', { name: /Query JSON/i }).first();
  t.assert(await queryBtn.count() > 0, 'Query JSON primary button present');
  const sampleBtn = t.page.getByRole('button', { name: /Try sample/i }).first();
  t.assert(await sampleBtn.count() > 0, 'Try sample button present (not used as sole input)');

  const initialPath = await t.page.locator('input[name="path"]').first().inputValue().catch(() => '');
  t.note(`initial path field: ${initialPath}`);

  // Custom realistic input — NOT the built-in sample (Alice/admin).
  const custom = {
    store: {
      name: 'Riverside Books',
      location: { city: 'Austin', zip: '78701' },
      departments: [
        { title: 'Fiction', head: 'Priya Nair', budget: 18450 },
        { title: 'Children', head: 'Tom Becker', budget: 9230 },
      ],
    },
    order: { id: 'ORD-9917', total: 248.75, status: 'shipped' },
    flags: { express: true, source: 'web-storefront' },
  };

  await t.fill('input', JSON.stringify(custom, null, 2));
  await t.fill('path', '$.store.departments[1].head');

  const filledInput = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  const filledPath = await t.page.locator('input[name="path"]').first().inputValue().catch(() => '');
  t.note(`filled path: ${filledPath}`);
  t.assert(filledInput.includes('Riverside Books') && filledInput.includes('Tom Becker'), 'input textarea holds custom JSON');
  t.assert(filledPath === '$.store.departments[1].head', `path field holds custom expression (got: ${filledPath})`);

  await t.clickButton(/Query JSON/i);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  async function pollFor(expected, forbidden = []) {
    let output = '';
    let lastErr = '';
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      output = await t.outputText();
      lastErr = await t.errorText();
      if (lastErr) break;
      if (output.includes(expected) && !forbidden.some((f) => output.includes(f) && f !== expected)) {
        // For string results, forbidden check handled by caller semantics; here just check expected present and placeholder gone
        if (!output.includes('Run the tool or click Try sample')) break;
      }
      await t.page.waitForTimeout(500);
    }
    return { output, lastErr };
  }

  let { output, lastErr } = await pollFor('Tom Becker');
  const meta1 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`output1(first 400): ${(output || '').slice(0, 400)} meta=${(meta1 || '').trim()} error=${lastErr || ''}`);
  t.assert(!lastErr, `no tool error after Query JSON${lastErr ? ': ' + lastErr : ''}`);
  t.assert(output.length > 0, 'output text non-empty after Query JSON');
  t.assert(!output.includes('Run the tool or click Try sample'), 'output is not placeholder text');
  t.assert(output.includes('Tom Becker'), 'output contains Tom Becker (departments[1].head)');
  t.assert(!output.includes('Priya Nair'), 'output does NOT contain Priya Nair (departments[0].head would be wrong index)');
  t.assert(!output.includes('Alice'), 'output is not built-in sample (Alice)');
  t.assert(/store\.departments/.test(meta1 || '') && /head/.test(meta1 || ''), `meta mentions path store.departments...head (got: ${(meta1 || '').trim()})`);

  let parsed1 = null;
  try { parsed1 = JSON.parse((output || '').trim()); } catch (e) { t.note(`parse1 error: ${e}`); }
  t.assert(parsed1 === 'Tom Becker', `output parses as JSON string "Tom Becker" (got: ${JSON.stringify(parsed1)})`);

  // Second customer query on same custom document: nested field
  await t.fill('path', '$.store.location.city');
  await t.clickButton(/Query JSON/i);
  ({ output, lastErr } = await pollFor('"Austin"'));
  // pollFor may have matched earlier Tom Becker output if still showing; ensure city query reflected
  // Explicit poll for Austin
  let output2 = output;
  let err2 = lastErr;
  const deadline2 = Date.now() + 20000;
  while (Date.now() < deadline2 && !output2.includes('Austin')) {
    output2 = await t.outputText();
    err2 = await t.errorText();
    if (err2) break;
    await t.page.waitForTimeout(500);
  }
  const meta2 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`output2: ${(output2 || '').slice(0, 400)} meta=${(meta2 || '').trim()} error=${err2 || ''}`);
  t.assert(!err2, `no error after second query${err2 ? ': ' + err2 : ''}`);
  t.assert(output2.includes('Austin'), 'second query output contains Austin (store.location.city)');
  t.assert(!output2.includes('Tom Becker'), 'second query output no longer Tom Becker');
  let parsed2 = null;
  try { parsed2 = JSON.parse((output2 || '').trim()); } catch (e) { t.note(`parse2 error: ${e}`); }
  t.assert(parsed2 === 'Austin', `second output parses as "Austin" (got: ${JSON.stringify(parsed2)})`);

  // Third query: numeric leaf
  await t.fill('path', '$.order.total');
  await t.clickButton(/Query JSON/i);
  let output3 = '';
  let err3 = '';
  const deadline3 = Date.now() + 20000;
  while (Date.now() < deadline3) {
    output3 = await t.outputText();
    err3 = await t.errorText();
    if (err3) break;
    if (output3.trim() === '248.75') break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output3: ${(output3 || '').slice(0, 400)} error=${err3 || ''}`);
  t.assert(!err3, `no error after third query${err3 ? ': ' + err3 : ''}`);
  t.assert(output3.trim() === '248.75', `third query output is 248.75 (got: ${(output3 || '').trim()})`);
  let parsed3 = null;
  try { parsed3 = JSON.parse((output3 || '').trim()); } catch (_) {}
  t.assert(parsed3 === 248.75, `third output parses as numeric 248.75 (got: ${JSON.stringify(parsed3)})`);

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  else t.note('no download offered for text-output tool; text assertion above is primary result');

  await t.screenshot().catch(() => {});
}
