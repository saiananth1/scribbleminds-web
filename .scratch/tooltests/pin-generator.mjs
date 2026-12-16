export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PIN Generator/i.test(h), `heading is PIN Generator: ${h.trim()}`);

  const hasDigits = (await t.page.locator('input[name="digits"]').count()) > 0;
  const hasCount = (await t.page.locator('input[name="count"]').count()) > 0;
  const hasRun = (await t.page.getByRole('button', { name: /Generate PINs/i }).count()) > 0;
  t.assert(hasDigits, 'digits input present');
  t.assert(hasCount, 'count input present');
  t.assert(hasRun, 'Generate PINs button present');

  const getOutput = async () =>
    t.page
      .evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        const meta = document.querySelector('[data-wb-meta]');
        return {
          text: out ? (out.textContent || '').trim() : '',
          meta: meta ? (meta.textContent || '').trim() : '',
        };
      })
      .catch(() => ({ text: '', meta: '' }));

  const pollFor = async (pred, label) => {
    let cur = { text: '', meta: '' };
    for (let i = 0; i < 50; i++) {
      cur = await getOutput();
      if (pred(cur)) break;
      await t.page.waitForTimeout(300);
    }
    t.note(`${label} output=${JSON.stringify(cur.text)} meta=${JSON.stringify(cur.meta)}`);
    return cur;
  };

  // PRIMARY custom use case: 8-digit PINs, 3 of them (non-default: defaults are 6 digits / 5)
  await t.fill('digits', '8');
  await t.fill('count', '3');
  const digitsVal = await t.page.locator('input[name="digits"]').inputValue().catch(() => '');
  const countVal = await t.page.locator('input[name="count"]').inputValue().catch(() => '');
  t.assert(digitsVal === '8', `digits field set to 8 (got ${digitsVal})`);
  t.assert(countVal === '3', `count field set to 3 (got ${countVal})`);

  await t.clickButton(/Generate PINs/i);
  const settled = await t.waitSettled(15000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled after click: ${settled.kind || ''}`);

  const first = await pollFor(
    (cur) => {
      const lines = cur.text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      return lines.length === 3 && lines.every((l) => /^\d{8}$/.test(l));
    },
    'first custom run',
  );
  const lines1 = first.text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  t.assert(lines1.length === 3, `custom run produced 3 PINs (got ${lines1.length}: ${JSON.stringify(lines1)})`);
  t.assert(lines1.every((l) => /^\d{8}$/.test(l)), `all 3 PINs are exactly 8 digits: ${JSON.stringify(lines1)}`);
  t.assert(/Generated 3 random 8-digit PIN/i.test(first.meta), `meta confirms 3x 8-digit PINs: ${first.meta}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error shown after first run${err1 ? ': ' + err1 : ''}`);

  // SECOND custom run with different parameters — proves output follows inputs, not stale/defaults
  await t.fill('digits', '4');
  await t.fill('count', '2');
  await t.clickButton(/Generate PINs/i);
  const second = await pollFor(
    (cur) => {
      const lines = cur.text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      return lines.length === 2 && lines.every((l) => /^\d{4}$/.test(l));
    },
    'second custom run',
  );
  const lines2 = second.text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  t.assert(lines2.length === 2, `second run produced 2 PINs (got ${lines2.length}: ${JSON.stringify(lines2)})`);
  t.assert(lines2.every((l) => /^\d{4}$/.test(l)), `all 2 PINs are exactly 4 digits: ${JSON.stringify(lines2)}`);
  t.assert(/Generated 2 random 4-digit PIN/i.test(second.meta), `meta confirms 2x 4-digit PINs: ${second.meta}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error shown after second run${err2 ? ': ' + err2 : ''}`);

  await t.screenshot().catch(() => {});
}
