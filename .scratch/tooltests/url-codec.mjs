export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/URL/i.test(h), `heading mentions URL: "${h}"`);
  t.assert(/Encoder|Decoder/i.test(h), `heading mentions Encoder/Decoder: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);
  if (!textareaCount) {
    const fb = await t.page.locator('textarea').count();
    t.assert(fb > 0, `fallback textarea present (count=${fb})`);
  }

  const actionCount = await t.page.locator('select[name="action"]').count();
  t.note(`action select count=${actionCount}`);
  t.assert(actionCount > 0, `select[name=action] present (count=${actionCount})`);

  const actionOptions = actionCount
    ? await t.page.locator('select[name="action"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => [])
    : [];
  t.note(`action options: ${actionOptions.join(',')}`);
  t.assert(actionOptions.includes('encode') && actionOptions.includes('decode'), 'action select offers encode/decode options');

  const btnCount = await t.page.getByRole('button', { name: 'Convert URL' }).count();
  t.assert(btnCount > 0, `primary "Convert URL" button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/URL or text/i.test(bodyText), 'shows "URL or text" field label');
  t.assert(/Encode URI component/i.test(bodyText), 'shows Encode URI component choice label');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    const out = await t.page.locator('[data-wb-output]').first().innerText().catch(() => '');
    if (out && out.trim()) return out;
    // fallback: harness outputText / body
    const ot = await t.outputText().catch(() => '');
    if (ot && ot.trim()) return ot;
    return '';
  };

  const waitForIncludes = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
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

  // 1) PRIMARY custom use case: encode a realistic shop search URL with spaces, &, %, and unicode
  const custom1 = 'https://shop.example.com/search?q=café mug & tea&promo=SAVE 20% today';
  const expectedEncoded = encodeURIComponent(custom1);
  t.note(`custom1="${custom1}" expectedEncoded="${expectedEncoded}"`);
  // sanity on expected itself
  t.assert(expectedEncoded.includes('%20'), 'expected encoding contains %20 for spaces');
  t.assert(expectedEncoded.includes('%26'), 'expected encoding contains %26 for &');
  t.assert(expectedEncoded.includes('%25'), 'expected encoding contains %25 for literal %');
  t.assert(expectedEncoded.includes('caf%C3%A9'), 'expected encoding contains caf%C3%A9 for café');

  await t.fill('input', custom1);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }
  const actionVal1 = await t.page.locator('select[name="action"]').first().inputValue().catch(() => '');
  t.note(`action after set="${actionVal1}"`);
  t.assert(actionVal1 === 'encode', `action is encode (got "${actionVal1}")`);

  let fieldVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(fieldVal === custom1, `input field holds custom realistic text (got "${fieldVal}")`);

  await t.clickButton('Convert URL');
  await t.page.waitForTimeout(400);
  let out1 = await waitForEquals(expectedEncoded, 15000);
  if (out1.trim() !== expectedEncoded) {
    // one more poll via includes in case output container adds surrounding labels
    out1 = await waitForIncludes(expectedEncoded, 5000);
  }
  t.note(`output1: ${JSON.stringify(out1)}`);
  t.assert(out1.trim().length > 0, 'output non-empty after encode');
  t.assert(out1.includes(expectedEncoded), `encode output equals encodeURIComponent(custom): ${expectedEncoded}`);
  t.assert(out1.includes('%20') && out1.includes('%26') && out1.includes('%25'), 'encode output contains %20/%26/%25 escapes');
  t.assert(!out1.includes(custom1) || out1.trim() === expectedEncoded, 'encode output is not the raw unencoded URL (transformed)');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after encode${err1 ? ': ' + err1 : ''}`);

  // 2) Decode round-trip: feed the encoded form back with Decode selected, expect original
  const encodedInput = expectedEncoded;
  await t.fill('input', encodedInput);
  await t.page.waitForTimeout(300);
  await t.fill('action', 'decode');
  const actionVal2 = await t.page.locator('select[name="action"]').first().inputValue().catch(() => '');
  t.note(`action decode val="${actionVal2}"`);
  t.assert(actionVal2 === 'decode', `action is decode (got "${actionVal2}")`);
  fieldVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(fieldVal === encodedInput, `decode input field holds encoded string (got "${fieldVal.slice(0, 120)}...")`);

  await t.clickButton('Convert URL');
  await t.page.waitForTimeout(400);
  let out2 = await waitForEquals(custom1, 15000);
  if (out2.trim() !== custom1) {
    out2 = await waitForIncludes(custom1, 5000);
  }
  t.note(`output2: ${JSON.stringify(out2)}`);
  t.assert(out2.trim() === custom1 || out2.includes(custom1), `decode output equals original URL: ${custom1} (got "${out2.trim().slice(0, 200)}")`);
  t.assert(out2.includes('café mug & tea'), 'decode output restores café, &, and spaces');
  t.assert(out2.includes('SAVE 20% today'), 'decode output restores literal % and text');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after decode${err2 ? ': ' + err2 : ''}`);

  // 3) Secondary realistic decode: a percent-encoded query value a customer pastes from a shared link
  const sharedEncoded = 'hello%20brave%20new%20world';
  const sharedDecoded = 'hello brave new world';
  await t.fill('input', sharedEncoded);
  await t.page.waitForTimeout(300);
  await t.fill('action', 'decode');
  await t.clickButton('Convert URL');
  let out3 = await waitForEquals(sharedDecoded, 15000);
  t.note(`output3: ${JSON.stringify(out3)}`);
  t.assert(out3.trim() === sharedDecoded, `decode "${sharedEncoded}" -> "${sharedDecoded}" (got "${out3.trim()}")`);

  const err3 = await t.errorText().catch(() => '');
  t.assert(!err3, `no tool error after secondary decode${err3 ? ': ' + err3 : ''}`);
}
