export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/percentage change/i.test(h), `heading is Percentage Change: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 500).replace(/\s+/g, ' ')}`);
  for (const label of ['Initial value', 'New value']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  const hasFrom = await t.page.locator('input[name="from"]').count();
  const hasTo = await t.page.locator('input[name="to"]').count();
  t.assert(hasFrom > 0, 'from field present by name');
  t.assert(hasTo > 0, 'to field present by name');
  const btnCount = await t.page.getByRole('button', { name: /calculate change/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Change button present');

  async function combinedText() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}`;
    });
  }
  async function pollFor(needle, ms = 15000) {
    const start = Date.now();
    let txt = '';
    while (Date.now() - start < ms) {
      txt = await combinedText();
      if (txt.includes(needle)) return txt;
      await t.page.waitForTimeout(300);
    }
    return txt;
  }

  // --- Custom realistic case 1: increase 80 -> 98 = +18 = +22.5% ---
  await t.fill('from', '80');
  await t.fill('to', '98');
  const vals1 = await t.page.evaluate(() => ({
    from: document.querySelector('[name="from"]')?.value,
    to: document.querySelector('[name="to"]')?.value,
  }));
  t.note(`case1 filled=${JSON.stringify(vals1)}`);
  t.assert(String(vals1.from) === '80', `case1 from filled 80 (got ${vals1.from})`);
  t.assert(String(vals1.to) === '98', `case1 to filled 98 (got ${vals1.to})`);

  await t.clickButton('Calculate Change');
  const out1 = await pollFor('22.5%', 15000);
  t.note(`case1 result=${out1.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(out1.includes('22.5%'), 'case1 output contains expected +22.5%');
  t.assert(/\+22\.5%/.test(out1), 'case1 meta shows +22.5%');
  t.assert(out1.includes('98'), 'case1 output contains final value 98');
  t.assert(out1.includes('80'), 'case1 output contains initial value 80');
  t.assert(out1.includes('18'), 'case1 output contains difference 18');
  t.assert(!(await t.errorText()), 'case1 no error shown');

  // --- Custom realistic case 2: decrease 250 -> 200 = -50 = -20% ---
  await t.fill('from', '250');
  await t.fill('to', '200');
  await t.clickButton('Calculate Change');
  const out2 = await pollFor('-20%', 15000);
  t.note(`case2 result=${out2.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(out2.includes('-20%'), 'case2 output contains expected -20%');
  t.assert(out2.includes('250'), 'case2 output contains initial 250');
  t.assert(out2.includes('200'), 'case2 output contains final 200');
  t.assert(out2.includes('-50'), 'case2 output contains difference -50');
  t.assert(!(await t.errorText()), 'case2 no error shown');

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'output' }));
  t.note(`settled kind=${settled && settled.kind}`);
  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  // Table/meta output is the result for this calculator; downloads not expected.
  t.assert((await combinedText()).length > 0, 'non-empty combined output/meta present');
}
