export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/unflatten/i.test(h || ''), `heading mentions Unflatten: ${h}`);

  // Verify primary controls exist: input textarea and Unflatten action button
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Unflatten JSON/i }).count();
  t.assert(btnCount > 0, `Unflatten JSON primary button present (count=${btnCount})`);

  // CUSTOM realistic flattened JSON (distinct from sample: sample uses Scribbleminds/app.*)
  const customInput = JSON.stringify({
    "user.name": "Mira Solanki",
    "user.address.city": "Kyoto",
    "user.address.zip": "604-0991",
    "user.prefs.notifications.email": true,
    "order.id": "ORD-8741-ZX",
    "order.total": 248.75,
    "order.items.count": 3
  }, null, 2);

  // Fill by field name 'input' (registry field id); fallback to first textarea
  try {
    await t.fill('input', customInput);
  } catch (e) {
    t.note(`fill('input') failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(customInput);
  }

  // Verify the textarea actually holds our custom input before running
  const filledVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('Mira Solanki'), 'textarea holds custom Mira Solanki input');
  t.assert(filledVal.includes('ORD-8741-ZX'), 'textarea holds custom order id');

  // Run the tool the way a customer would
  await t.clickButton(/Unflatten JSON/i);

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder/default)
  let out = '';
  let lastErr = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    out = await t.outputText().catch(() => '');
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    if (out && out.includes('Mira Solanki') && out.includes('Kyoto') && out.includes('ORD-8741-ZX')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output preview: ${(out || '').slice(0, 600)}`);
  t.note(`errorText: ${lastErr || '(none)'}`);

  t.assert(!lastErr, `no tool error after run${lastErr ? ': ' + lastErr : ''}`);
  t.assert(out.length > 0, 'output is non-empty');
  t.assert(out.includes('Mira Solanki'), 'output contains custom user name Mira Solanki');
  t.assert(out.includes('Kyoto'), 'output contains custom city Kyoto');
  t.assert(out.includes('604-0991'), 'output contains custom zip 604-0991');
  t.assert(out.includes('ORD-8741-ZX'), 'output contains custom order id ORD-8741-ZX');

  // Semantic verification: parse output JSON and check nested structure exactly
  let parsed = null;
  let parseErr = '';
  try { parsed = JSON.parse(out); } catch (e) { parseErr = e.message; }
  t.assert(parsed !== null && typeof parsed === 'object', `output parses as JSON object${parseErr ? ': ' + parseErr : ''}`);

  if (parsed) {
    t.assert(parsed?.user?.name === 'Mira Solanki', `nested user.name == Mira Solanki (got ${JSON.stringify(parsed?.user?.name)})`);
    t.assert(parsed?.user?.address?.city === 'Kyoto', `nested user.address.city == Kyoto (got ${JSON.stringify(parsed?.user?.address?.city)})`);
    t.assert(parsed?.user?.address?.zip === '604-0991', `nested user.address.zip == 604-0991 (got ${JSON.stringify(parsed?.user?.address?.zip)})`);
    t.assert(parsed?.user?.prefs?.notifications?.email === true, `nested user.prefs.notifications.email == true (got ${JSON.stringify(parsed?.user?.prefs?.notifications?.email)})`);
    t.assert(parsed?.order?.id === 'ORD-8741-ZX', `nested order.id == ORD-8741-ZX (got ${JSON.stringify(parsed?.order?.id)})`);
    t.assert(parsed?.order?.total === 248.75, `nested order.total == 248.75 (got ${JSON.stringify(parsed?.order?.total)})`);
    t.assert(parsed?.order?.items?.count === 3, `nested order.items.count == 3 (got ${JSON.stringify(parsed?.order?.items?.count)})`);
    // Flat dot-keys must be gone at top level
    t.assert(!('user.name' in parsed), 'top-level flat key "user.name" removed');
    t.assert(!('user.address.city' in parsed), 'top-level flat key "user.address.city" removed');
    t.assert(!('order.items.count' in parsed), 'top-level flat key "order.items.count" removed');
  }

  // Try download/copy affordance if present — not required, but note state
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  const saved = await t.saveDownloads();
  if (saved.length) {
    t.assert(saved.every(d => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(saved)}`);
  } else {
    t.note('no download captured (text-output tool; output asserted above)');
  }
}
