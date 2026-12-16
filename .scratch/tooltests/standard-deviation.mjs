export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/standard deviation/i.test(h), `heading mentions Standard Deviation Calculator: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert((await t.page.locator('textarea').count()) >= 1, 'textarea input present');
  t.note(`body(first 800): ${body1.replace(/\s+/g, ' ').slice(0, 800)}`);

  const buttons = await t.page.locator('button').allInnerTexts().catch(() => []);
  t.note(`buttons: ${JSON.stringify(buttons)}`);
  t.assert(buttons.some((b) => /standard deviation|calculate|compute/i.test(b)), `primary action button present: ${buttons.join(' | ')}`);

  async function clickPrimary() {
    const candidates = [/Standard Deviation Calculator/i, /Standard Deviation/i, /Calculate/i, /Compute/i];
    for (const re of candidates) {
      const loc = t.page.getByRole('button', { name: re });
      if ((await loc.count()) > 0) {
        await loc.first().click();
        t.note(`clicked primary button matching ${re}`);
        return true;
      }
    }
    // Fallback: any submit-like button containing those words in text
    const loc = t.page.locator('button', { hasText: /Standard Deviation|Calculate|Compute/i });
    if ((await loc.count()) > 0) {
      await loc.first().click();
      return true;
    }
    return false;
  }

  async function combinedText() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    return `${out}\n${body}`;
  }

  async function pollFor(needles, label, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      last = await combinedText();
      const norm = last.replace(/\s+/g, ' ');
      if (needles.every((n) => norm.includes(n))) {
        t.note(`poll ok ${label}: ${norm.slice(0, 800)}`);
        return norm;
      }
      const err = await t.errorText().catch(() => '');
      if (err && needles.length && !norm.includes(needles[0])) {
        // keep polling a little; error may be transient placeholder handling, but note it
        t.note(`poll ${label} saw errorText: ${err}`);
      }
      await t.page.waitForTimeout(500);
    }
    t.note(`poll timeout ${label}: last=${last.replace(/\s+/g, ' ').slice(0, 800)}`);
    return last.replace(/\s+/g, ' ');
  }

  // PRIMARY real use case: own realistic dataset, distinct from sample (98,85,90)
  // Ten students' quiz scores: 85,92,78,88,95,81,90,84,93,87
  // Independently computed: count 10, mean 87.3000,
  // variance(pop) 26.4100, SD(pop) 5.1391, variance(sample) 29.3444, SD(sample) 5.4171
  const custom = '85, 92, 78, 88, 95, 81, 90, 84, 93, 87';
  await t.fillFirstTextarea(custom);
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled === custom, `custom input filled into textarea: ${filled}`);

  const clicked1 = await clickPrimary();
  t.assert(clicked1, 'clicked primary Standard Deviation button (case 1)');

  // Do NOT trust waitSettled (placeholder false-positive) — poll for OUR values
  const out1 = await pollFor(['87.3000', '5.1391', '5.4171'], 'case1 mean+SDs');
  t.note(`case1 output: ${out1.slice(0, 1000)}`);
  t.assert(out1.includes('87.3000'), 'case1 mean is 87.3000 (873/10)');
  t.assert(out1.includes('26.4100'), 'case1 population variance is 26.4100');
  t.assert(out1.includes('5.1391'), 'case1 population SD is 5.1391');
  t.assert(out1.includes('29.3444'), 'case1 sample variance is 29.3444');
  t.assert(out1.includes('5.4171'), 'case1 sample SD is 5.4171');
  t.assert(/Count[^0-9]*10/.test(out1) || /10\s*value|Count10/.test(out1) || out1.includes('10'), 'case1 count 10 reported');
  t.assert(/Population SD/i.test(out1) || /Std\. deviation \(population\)/i.test(out1), 'case1 population SD row/meta present');
  t.assert(!(await t.errorText()), `no error after case1: ${await t.errorText()}`);

  // SECOND custom case: proves recomputation replaces prior result (textbook clean dataset)
  // 2,4,4,4,5,5,7,9 => count 8, mean 5.0000, varPop 4.0000, SDpop 2.0000, varSample 4.5714, SDsample 2.1381
  const custom2 = '2, 4, 4, 4, 5, 5, 7, 9';
  await t.fillFirstTextarea(custom2);
  const filled2 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled2 === custom2, `second input filled: ${filled2}`);
  const clicked2 = await clickPrimary();
  t.assert(clicked2, 'clicked primary button (case 2)');

  const out2 = await pollFor(['2.1381', '2.0000', '5.0000'], 'case2 mean+SDs');
  t.note(`case2 output: ${out2.slice(0, 1000)}`);
  t.assert(out2.includes('5.0000'), 'case2 mean is 5.0000');
  t.assert(out2.includes('4.0000'), 'case2 population variance is 4.0000');
  t.assert(out2.includes('2.0000'), 'case2 population SD is 2.0000');
  t.assert(out2.includes('4.5714'), 'case2 sample variance is 4.5714');
  t.assert(out2.includes('2.1381'), 'case2 sample SD is 2.1381');
  t.assert(!out2.includes('87.3000'), 'case2 old mean 87.3000 replaced (not placeholder/stale)');
  t.assert(!out2.includes('5.1391'), 'case2 old population SD 5.1391 replaced');
  t.assert(!(await t.errorText()), `no error after case2: ${await t.errorText()}`);
}
