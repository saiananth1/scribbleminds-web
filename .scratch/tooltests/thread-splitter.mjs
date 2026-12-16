export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/social thread splitter|thread splitter/i.test(heading), `heading mentions Thread Splitter: "${heading}"`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/long-form draft/i.test(bodyBefore), 'visible "Long-form draft" label present');
  t.assert(/max chars per post/i.test(bodyBefore), 'visible "Max chars per post" label present');
  t.assert(/split long-form essays into numbered/i.test(bodyBefore), 'description mentions numbered posts for X/Threads/Bluesky');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const maxCount = await t.page.locator('input[name="maxChars"]').count();
  t.assert(maxCount > 0, `number input[name=maxChars] present (count=${maxCount})`);
  const defaultMax = await t.page.locator('input[name="maxChars"]').first().inputValue().catch(() => '');
  t.note(`default maxChars=${defaultMax}`);
  t.assert(defaultMax === '270', `default Max chars per post is 270 (got "${defaultMax}")`);

  const btnCount = await t.page.getByRole('button', { name: /split thread/i }).count();
  t.assert(btnCount > 0, 'primary "Split Thread" button present');

  const getOutput = async () => {
    return (await t.outputText().catch(() => '')) || await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
  };

  const waitForOutput = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`error while waiting: ${err}`); break; }
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // PRIMARY custom use case (NOT Try sample): realistic product-launch announcement
  // forced into multiple posts by setting Max chars per post = 120.
  // Source logic (social-suite.ts): greedy word packing with +8 reserve,
  // numbered "i/total chunk", joined by "\n\n---\n\n".
  const custom = 'We are launching Harbor Notes today, a calm workspace for small teams who want meeting notes, decisions, and follow-up tasks kept in one searchable place. No more scattered chats, lost documents, or duplicate updates. Try the free beta this week and tell us what workflow you want next.';
  const expected = [
    '1/3 We are launching Harbor Notes today, a calm workspace for small teams who want meeting notes, decisions, and',
    '2/3 follow-up tasks kept in one searchable place. No more scattered chats, lost documents, or duplicate updates. Try',
    '3/3 the free beta this week and tell us what workflow you want next.',
  ].join('\n\n---\n\n');

  await t.fill('input', custom);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === custom, 'textarea accepted custom realistic launch text');

  await t.fill('maxChars', '120');
  const filledMax = await t.page.locator('input[name="maxChars"]').first().inputValue().catch(() => '');
  t.assert(filledMax === '120', `maxChars set to 120 like a customer (got "${filledMax}")`);

  await t.clickButton(/split thread/i);

  let out = await waitForOutput('3/3 the free beta', 15000);
  t.note(`output1: ${out.replace(/\n/g, ' | ')}`);
  t.assert(out.length > 0, 'output non-empty after Split Thread');
  t.assert(out === expected, 'output exactly equals expected 3 numbered posts joined by --- separators');
  t.assert(out.includes('1/3 We are launching Harbor Notes today,'), 'post 1/3 starts with launch opening and correct numbering');
  t.assert(out.includes('2/3 follow-up tasks kept in one searchable place.'), 'post 2/3 starts at word boundary after post 1');
  t.assert(out.includes('3/3 the free beta this week and tell us what workflow you want next.'), 'post 3/3 contains closing call-to-action verbatim');
  t.assert((out.match(/---/g) || []).length === 2, 'exactly two --- separators between three posts');

  // Every numbered post respects the 120-char limit, and no words are lost/duplicated:
  // strip "i/3 " prefixes and separators, whitespace-normalise, compare to original input.
  const posts = out.split('---').map((s) => s.trim()).filter(Boolean);
  t.assert(posts.length === 3, `parsed 3 posts from output (got ${posts.length})`);
  t.assert(posts.every((p) => p.length <= 120), `every post <=120 chars (lengths=${posts.map((p) => p.length).join(',')})`);
  const reconstructed = posts.map((p) => p.replace(/^\d+\/3\s+/, '')).join(' ').replace(/\s+/g, ' ').trim();
  t.assert(reconstructed === custom, 'reconstructed posts (numbering stripped) exactly equal original custom text - no words lost');

  // Meta line reported by the tool
  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${meta || ''}\n${bodyAfter}`;
  t.note(`meta: ${(meta || '').trim()}`);
  t.assert(/split into 3 post/i.test(combined), `meta/body reports split into 3 posts (meta="${(meta || '').trim()}")`);
  t.assert(/120 chars each/i.test(combined), 'meta/body reports 120 chars each limit');

  // Second customer variation: short text at default limit stays a single 1/1 post.
  const short = 'Short launch note: our beta opens Monday morning for everyone.';
  await t.fill('input', short);
  await t.fill('maxChars', '270');
  await t.clickButton(/split thread/i);
  let out2 = await waitForOutput('1/1 Short launch note:', 15000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ')}`);
  t.assert(out2.trim() === `1/1 ${short}`, `short text at 270 limit -> single "1/1 ..." post (got "${out2.trim()}")`);
  const meta2 = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  t.note(`meta2: ${(meta2 || '').trim()}`);
  t.assert(/split into 1 post/i.test(meta2 || ''), `meta reports split into 1 post for short text (meta="${(meta2 || '').trim()}")`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
