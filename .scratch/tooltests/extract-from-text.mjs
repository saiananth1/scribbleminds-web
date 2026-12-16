export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/extract/i.test(heading || ''), `heading mentions Extract: ${heading}`);

  // Controls present (customer-visible workflow)
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `textarea present (count=${textareaCount})`);
  const kindCount = await t.page.locator('select[name="kind"]').count();
  t.assert(kindCount > 0, `extract-type select present (count=${kindCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Extract Matches/i }).count();
  t.assert(btnCount > 0, `'Extract Matches' button present (count=${btnCount})`);

  // Primary real use case with OWN realistic input (not Try sample):
  // a support/order log snippet containing duplicate emails + URLs + tags + numbers.
  const customText = [
    'Order log 2026-12-12: Maya Rivera <maya.rivera@harborcafe.test> paid, and tomas.ng+orders@sample-mail.org asked for a receipt.',
    'Receipt sent to maya.rivera@harborcafe.test again. Docs: https://docs.harborcafe.test/menu and status https://docs.harborcafe.test/menu (duplicate).',
    'Promo #FreshBakes #LocalFirst #FreshBakes — total 27.50, paid 30, discount -5.25.',
  ].join('\n');

  await t.fillFirstTextarea(customText);
  const filled = await t.page.locator('textarea').first().inputValue();
  t.assert(filled.includes('maya.rivera@harborcafe.test'), 'custom text entered into textarea');

  // --- Run 1: extract emails ---
  await t.fill('kind', 'emails');
  await t.clickButton(/Extract Matches/i);
  // Poll: [data-wb-output] initially holds placeholder text, so waitSettled can return early.
  let out = '';
  for (let i = 0; i < 30; i++) {
    out = await t.outputText();
    if (out.includes('maya.rivera@harborcafe.test')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`emails output: ${JSON.stringify(out.slice(0, 500))}`);
  t.assert(out.length > 0 && !/Enter input or click Try sample/i.test(out), 'emails run produced output (not placeholder)');
  t.assert(out.includes('maya.rivera@harborcafe.test'), 'emails output contains maya.rivera@harborcafe.test');
  t.assert(out.includes('tomas.ng+orders@sample-mail.org'), 'emails output contains tomas.ng+orders@sample-mail.org');
  const mayaCount = (out.match(/maya\.rivera@harborcafe\.test/g) || []).length;
  t.assert(mayaCount === 1, `duplicate email deduplicated (maya occurrences=${mayaCount})`);
  t.assert(!out.includes('https://docs.harborcafe.test/menu'), 'emails output does NOT contain URL (kind filter respected)');

  // --- Run 2: same text, extract URLs (verifies kind switch + dedup) ---
  await t.fill('kind', 'urls');
  await t.clickButton(/Extract Matches/i);
  // waitSettled would return instantly on stale output, so poll for the URL-specific output
  let urlOut = '';
  for (let i = 0; i < 20; i++) {
    urlOut = await t.outputText();
    if (urlOut.includes('https://docs.harborcafe.test/menu') && !urlOut.includes('@harborcafe.test>')) break;
    // heuristic: url output should start/contain url and meta mentioning urls
    if (/unique urls/i.test(urlOut) || /Found .*urls/.test(urlOut)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`urls output: ${JSON.stringify(urlOut.slice(0, 500))}`);
  t.assert(urlOut.includes('https://docs.harborcafe.test/menu'), 'urls output contains expected URL');
  const urlCount = (urlOut.match(/https:\/\/docs\.harborcafe\.test\/menu/g) || []).length;
  t.assert(urlCount === 1, `duplicate URL deduplicated (occurrences=${urlCount})`);
  t.assert(!urlOut.includes('maya.rivera@harborcafe.test'), 'urls output does NOT contain email (kind filter respected)');

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
