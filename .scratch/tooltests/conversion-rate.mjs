export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/conversion rate/i.test(h), `heading mentions Conversion Rate: "${h.trim()}"`);
  t.assert(h.trim().length > 0, 'heading present');

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body snippet=${bodyBefore.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/Total visitors \/ sessions/i.test(bodyBefore), 'visitors label visible: Total visitors / sessions');
  t.assert(/Completed conversions/i.test(bodyBefore), 'conversions label visible: Completed conversions');

  for (const name of ['visitors', 'conversions']) {
    const cnt = await t.page.locator(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name (count=${cnt})`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Calculate CVR/i }).count();
  t.assert(btnCount > 0, `primary Calculate CVR button present (count=${btnCount})`);

  async function combinedText() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${out ? out.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
    }).catch(() => '');
  }

  async function pollFor(snippet, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      last = await combinedText();
      if (last.includes(snippet)) return last;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout waiting for "${snippet}" last=${last.slice(0, 600).replace(/\s+/g, ' ')}`);
    return last;
  }

  async function runCase({ visitors, conversions, expectedRate, expectedVisitors }) {
    await t.fill('visitors', String(visitors));
    await t.fill('conversions', String(conversions));
    await t.page.waitForTimeout(300);

    const vals = await t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"]`);
        return el ? el.value : '(missing)';
      };
      return { visitors: get('visitors'), conversions: get('conversions') };
    });
    t.note(`filled visitors=${vals.visitors} conversions=${vals.conversions}`);
    t.assert(String(vals.visitors) === String(visitors), `visitors filled ${visitors} (got ${vals.visitors})`);
    t.assert(String(vals.conversions) === String(conversions), `conversions filled ${conversions} (got ${vals.conversions})`);

    await t.clickButton(/Calculate CVR/i);
    // waitSettled can false-positive on default 3.30% placeholder output; poll for OUR expected value
    const settled = await t.waitSettled(8000).catch(() => ({ kind: 'poll' }));
    t.note(`waitSettled kind=${settled && settled.kind}`);
    const out = await pollFor(expectedRate, 15000);
    await t.page.waitForTimeout(400);
    const full = await combinedText();
    const combined = `${out}\n${full}`.replace(/\s+/g, ' ');
    t.note(`result visitors=${visitors} conversions=${conversions}: ${full.slice(0, 900).replace(/\s+/g, ' ')}`);

    t.assert(combined.includes(expectedRate), `output contains expected conversion rate ${expectedRate} for ${conversions}/${visitors}`);
    t.assert(combined.includes(expectedVisitors), `output contains visitors ${expectedVisitors} for ${visitors}`);
    t.assert(combined.includes(String(conversions)) || new RegExp(String(conversions)).test(combined), `output contains conversions ${conversions}`);
    t.assert(/Conversion Rate/i.test(combined), 'output labels Conversion Rate');
    const err = (await t.errorText().catch(() => '')) || '';
    t.assert(!err, `no tool error displayed (err="${err}")`);
    return combined;
  }

  // PRIMARY realistic custom case (not defaults 5000/165=3.30%, not Try sample):
  // SaaS landing page month: 12,800 visitors/sessions, 704 completed conversions (signups/purchases)
  // Expected: 704 / 12800 * 100 = 5.50%
  await runCase({
    visitors: 12800,
    conversions: 704,
    expectedRate: '5.50%',
    expectedVisitors: '12,800',
  });

  // Second custom case to prove recalculation is not stale/default:
  // 678 / 12345 * 100 = 5.492... -> 5.49%
  await runCase({
    visitors: 12345,
    conversions: 678,
    expectedRate: '5.49%',
    expectedVisitors: '12,345',
  });

  // Optional download check: calculator table output is primary; if a download link exists, verify it.
  const hadDownloadLink = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.note(`hasDownloadLink=${hadDownloadLink}`);
  if (hadDownloadLink) {
    await t.clickDownloadLink();
    await t.page.waitForTimeout(800).catch(() => {});
  }
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved && saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
