export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/UTM/i.test(h) && /Link Builder|UTM/i.test(h), `heading is UTM Link Builder: ${h.trim()}`);

  // Controls present
  for (const name of ['url', 'source', 'medium', 'campaign', 'term', 'content']) {
    const count = await t.page.locator(`input[name="${name}"], textarea[name="${name}"]`).count();
    t.assert(count > 0, `field present: ${name} (count=${count})`);
  }
  const btnCount = await t.page.getByRole('button', { name: /UTM Link Builder/i }).count();
  t.assert(btnCount > 0, `primary UTM Link Builder button present (count=${btnCount})`);

  // Realistic custom input (not sample)
  await t.fill('url', 'https://shop.example.com/products/spring-sale?ref=homepage');
  await t.fill('source', 'spring-newsletter');
  await t.fill('medium', 'email');
  await t.fill('campaign', 'spring-sale-2026');
  await t.fill('term', 'running shoes');
  await t.fill('content', 'hero-banner-qa');

  const urlVal = await t.page.locator('input[name="url"]').first().inputValue().catch(() => '');
  const campVal = await t.page.locator('input[name="campaign"]').first().inputValue().catch(() => '');
  t.note(`url field=${urlVal} campaign field=${campVal}`);
  t.assert(urlVal.includes('shop.example.com/products/spring-sale'), 'url field holds custom base URL');
  t.assert(campVal === 'spring-sale-2026', 'campaign field holds custom value');

  // Run like a customer
  await t.clickButton(/UTM Link Builder/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let out = '';
  let err = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    err = await t.errorText();
    if (err) break;
    if (out && out.includes('utm_campaign=spring-sale-2026') && out.includes('utm_source=spring-newsletter')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 500): ${String(out).slice(0, 500)}`);
  t.note(`error: ${err || '(none)'}`);
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(out.length > 0, 'output non-empty after run');

  t.assert(out.includes('https://shop.example.com/products/spring-sale'), 'output preserves custom base URL/path');
  t.assert(out.includes('ref=homepage'), 'output preserves existing ref=homepage query param');
  t.assert(out.includes('utm_source=spring-newsletter'), 'output contains utm_source=spring-newsletter');
  t.assert(out.includes('utm_medium=email'), 'output contains utm_medium=email');
  t.assert(out.includes('utm_campaign=spring-sale-2026'), 'output contains utm_campaign=spring-sale-2026');
  t.assert(
    out.includes('utm_term=running+shoes') || out.includes('utm_term=running%20shoes'),
    'output contains encoded utm_term=running shoes'
  );
  t.assert(out.includes('utm_content=hero-banner-qa'), 'output contains utm_content=hero-banner-qa');

  // Optional download if workbench offers one — verify non-empty if present
  const hadDl = await t.clickDownloadLink().catch(() => false);
  if (hadDl) {
    const dl = await t.saveDownloads();
    t.note(`download attempted: ${JSON.stringify(dl)}`);
    if (dl.length) {
      t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  } else {
    t.note('no download link offered; text output verified semantically');
  }
}
