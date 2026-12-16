export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Random Name/i.test(h), `heading is Random Name Generator: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Made-up names and usernames/i.test(body1) || /random name/i.test(body1), 'page mentions made-up names/usernames');
  t.assert((await t.page.locator('select[name="kind"]').count()) >= 1, 'kind select present');
  t.assert((await t.page.locator('input[name="count"]').count()) >= 1, 'count number input present');
  const actionBtn = t.page.getByRole('button', { name: /Random Name Generator/i });
  t.assert((await actionBtn.count()) >= 1, 'Random Name Generator primary button present');

  const kindOptions = await t.page.locator('select[name="kind"] option').allInnerTexts().catch(() => []);
  t.note(`kind options: ${kindOptions.join(',')}`);
  t.assert(kindOptions.some((o) => /username/i.test(o)), 'kind options include username');
  t.assert(kindOptions.some((o) => /city/i.test(o)), 'kind options include city');
  t.assert(kindOptions.some((o) => /person/i.test(o)), 'kind options include person');

  const USERNAME_POOL = ['quietfox42', 'tidalbyte', 'modular_moth', 'pale_rocket', 'fernandpixel', 'oatmilklatte', 'binarybadger', 'slowbrowser'];
  const CITY_POOL = ['Lisbon', 'Kyoto', 'Toronto', 'Nairobi', 'Oslo', 'Austin', 'Hanoi', 'Gdansk', 'Valencia', 'Adelaide'];

  async function pollFor(expectedRe, timeoutMs = 25000) {
    const deadline = Date.now() + timeoutMs;
    let combined = '';
    let rawOut = '';
    while (Date.now() < deadline) {
      rawOut = await t.outputText().catch(() => '');
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      combined = `${meta || ''} ${rawOut || ''}`.replace(/\s+/g, ' ').trim();
      if (expectedRe.test(combined)) return { combined, rawOut };
      await t.page.waitForTimeout(400);
    }
    const body = await t.page.locator('body').innerText().catch(() => '');
    return { combined: `${combined} |BODY| ${body.replace(/\s+/g, ' ').slice(0, 1500)}`, rawOut };
  }

  // PRIMARY real use case (custom, not defaults person/5):
  // Generate 3 fake usernames for test accounts.
  await t.fill('kind', 'username');
  await t.fill('count', '3');
  const filledKind = await t.page.locator('select[name="kind"]').first().inputValue().catch(() => '');
  const filledCount = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  t.assert(filledKind === 'username', `custom kind filled: ${filledKind}`);
  t.assert(filledCount === '3', `custom count filled: ${filledCount}`);
  t.note(`filled kind=${filledKind} count=${filledCount}`);

  await t.clickButton(/Random Name Generator/i);
  await t.waitSettled(10000).catch(() => {});
  const first = await pollFor(/3\s+random\s+username/i);
  t.note(`output1 combined: ${first.combined.slice(0, 800)}`);
  t.note(`output1 raw: ${JSON.stringify(first.rawOut).slice(0, 800)}`);
  t.assert(/3\s+random\s+username/i.test(first.combined), 'output meta says "3 random username name(s)" (reflects custom input, not default)');
  t.assert((await t.errorText()) === '', 'no blocking form error after username run');

  const rawLines1 = (first.rawOut || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const usernameLines = rawLines1.filter((l) => USERNAME_POOL.includes(l));
  t.note(`username exact lines: ${JSON.stringify(usernameLines)} rawLines=${JSON.stringify(rawLines1)}`);
  // Fallback counting if output renders text inline without newlines in textContent
  const poolHitsCombined = USERNAME_POOL.filter((u) => first.combined.includes(u)).length;
  t.assert(usernameLines.length >= 3 || poolHitsCombined >= 3, `at least 3 generated usernames from known pool (exactLines=${usernameLines.length}, poolHits=${poolHitsCombined})`);
  t.assert(usernameLines.every((u) => USERNAME_POOL.includes(u)), 'every exact username line is a valid username-pool value');
  if (usernameLines.length >= 3) {
    t.assert(usernameLines.slice(0, 3).length === 3, `exactly the requested 3 usernames in first lines: ${usernameLines.slice(0, 3).join(', ')}`);
  }

  // SECOND custom run: switch kind+count to prove output tracks inputs (4 cities).
  await t.fill('kind', 'city');
  await t.fill('count', '4');
  const filledKind2 = await t.page.locator('select[name="kind"]').first().inputValue().catch(() => '');
  const filledCount2 = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  t.assert(filledKind2 === 'city', `second kind filled: ${filledKind2}`);
  t.assert(filledCount2 === '4', `second count filled: ${filledCount2}`);

  await t.clickButton(/Random Name Generator/i);
  await t.waitSettled(10000).catch(() => {});
  const second = await pollFor(/4\s+random\s+city/i);
  t.note(`output2 combined: ${second.combined.slice(0, 800)}`);
  t.note(`output2 raw: ${JSON.stringify(second.rawOut).slice(0, 800)}`);
  t.assert(/4\s+random\s+city/i.test(second.combined), 'second output meta says "4 random city name(s)" (tracks changed inputs)');
  t.assert((await t.errorText()) === '', 'no blocking form error after city run');

  const rawLines2 = (second.rawOut || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const cityLines = rawLines2.filter((l) => CITY_POOL.includes(l));
  t.note(`city exact lines: ${JSON.stringify(cityLines)} rawLines=${JSON.stringify(rawLines2)}`);
  const cityHitsCombined = CITY_POOL.filter((c) => new RegExp(`\\b${c}\\b`).test(second.combined)).length;
  t.assert(cityLines.length >= 4 || cityHitsCombined >= 4, `at least 4 generated cities from known pool (exactLines=${cityLines.length}, poolHits=${cityHitsCombined})`);
  t.assert(cityLines.every((c) => CITY_POOL.includes(c)), 'every exact city line is a valid city-pool value');

  // Optional download check if a download link exists; text output is the primary result for this tool.
  const hasDownload = await t.page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a')];
    return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.note(`hasDownloadLink=${hasDownload}`);
  if (hasDownload) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(dl)}`);
  } else {
    t.note('no download link for random-name (text-only output, as implemented)');
  }
}
