export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Tip Calculator/i.test(heading), `heading is Tip Calculator: "${heading.trim()}"`);

  // Verify primary controls as a customer sees them
  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  });
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('amount'), 'has amount (Bill amount) field');
  t.assert(fields.names.includes('rate'), 'has rate (Tip %) field');
  t.assert(fields.names.includes('people'), 'has people field');
  t.assert(fields.labels.some((l) => /Bill amount/i.test(l)), 'label Bill amount present');
  t.assert(fields.labels.some((l) => /Tip \(%\)/i.test(l)), 'label Tip (%) present');
  t.assert(fields.labels.some((l) => /People/i.test(l)), 'label People present');
  t.assert(fields.btns.some((b) => /Calculate Tip/i.test(b)), 'Calculate Tip button present');

  async function readOutput() {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out || !/Tip/i.test(out)) {
      try { out = (await t.page.evaluate(() => document.body.innerText || '')) || out; } catch {}
    }
    return out.replace(/\s+/g, ' ');
  }
  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function waitForText(needle, timeoutMs = 10000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(200);
    }
    return out;
  }

  // PRIMARY real use case: dinner bill $73.50, 18% tip, split 3 ways
  // Distinct from defaults (80 / 15% / 2 people)
  const amount = 73.5, tipPct = 18, people = 3;
  const tip = amount * (tipPct / 100);        // 13.23
  const total = amount + tip;                 // 86.73
  const perPerson = total / people;           // 28.91
  const fmt = (x) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x);
  const expSubtotal = fmt(amount);            // 73.50
  const expTip = fmt(tip);                    // 13.23
  const expTotal = fmt(total);                // 86.73
  const expPer = fmt(perPerson);              // 28.91
  t.note(`expected subtotal=${expSubtotal} tip=${expTip} total=${expTotal} perPerson=${expPer}`);

  await t.fill('amount', String(amount));
  await t.fill('rate', String(tipPct));
  await t.fill('people', String(people));

  const vals = await t.page.evaluate(() => ({
    amount: document.querySelector('input[name="amount"]')?.value,
    rate: document.querySelector('input[name="rate"]')?.value,
    people: document.querySelector('input[name="people"]')?.value,
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.amount === '73.5' && vals.rate === '18' && vals.people === '3', 'custom values entered in fields');

  await t.clickButton(/Calculate Tip/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);

  let out = await waitForText(expPer, 10000);
  t.note(`output excerpt: ${out.slice(0, 800)}`);
  let rows = await readRows();
  t.note(`rows: ${JSON.stringify(rows)}`);

  t.assert(settled.kind !== 'error', `no tool error (settled=${settled.kind} ${settled.error || ''})`);
  t.assert(!((await t.errorText())), 'no error text after calculation');
  t.assert(/Subtotal/i.test(out), 'output contains Subtotal label');
  t.assert(/Tip \(18%\)/i.test(out), 'output contains Tip (18%) label');
  t.assert(/Total Bill/i.test(out), 'output contains Total Bill label');
  t.assert(/Per Person/i.test(out), 'output contains Per Person label');
  t.assert(out.includes(expSubtotal), `output contains expected subtotal ${expSubtotal}`);
  t.assert(out.includes(expTip), `output contains expected tip ${expTip}`);
  t.assert(out.includes(expTotal), `output contains expected total ${expTotal}`);
  t.assert(out.includes(expPer), `output contains expected per-person ${expPer}`);
  // Meta line may live outside [data-wb-output] table; check full body as fallback evidence
  const bodyText1 = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body contains meta per-person: ${bodyText1.includes(`${expPer} per person`)}`);
  t.assert(bodyText1.includes(`${expPer} per person`) || out.includes(expPer), `output/body meta shows ${expPer} per person or per-person value`);

  // Row-level semantic checks if table rendered
  if (rows.length >= 5) {
    t.assert(rows.some((r) => r.join(' ').includes('Subtotal') && r.join(' ').includes(expSubtotal)), `Subtotal row = ${expSubtotal}: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => r.join(' ').includes('Tip (18%)') && r.join(' ').includes(expTip)), `Tip row = ${expTip}: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => r.join(' ').includes('Total Bill') && r.join(' ').includes(expTotal)), `Total Bill row = ${expTotal}: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => r.join(' ').includes('Per Person (3)') && r.join(' ').includes(expPer)), `Per Person (3) row = ${expPer}: ${JSON.stringify(rows)}`);
  } else {
    t.note(`no table rows (>=5 expected for row checks), rows=${rows.length}; relying on output text`);
  }

  // Sanity: result reflects custom input, not defaults (80/15%/2 => tip 12.00 total 92.00 per 46.00)
  t.assert(expPer !== '46.00' && out.includes(expPer), 'result reflects custom input, not defaults');

  // Second case to prove recalculation: $120 bill, 20% tip, 4 people => tip 24.00 total 144.00 per 36.00
  await t.fill('amount', '120');
  await t.fill('rate', '20');
  await t.fill('people', '4');
  await t.clickButton(/Calculate Tip/i);
  out = await waitForText('144.00', 10000);
  t.note(`second output excerpt: ${out.slice(0, 800)}`);
  rows = await readRows();
  t.note(`second rows: ${JSON.stringify(rows)}`);
  t.assert(/Tip \(20%\)/i.test(out), 'second output contains Tip (20%) label');
  t.assert(out.includes('24.00'), 'second output contains expected tip 24.00');
  t.assert(out.includes('144.00'), 'second output contains expected total 144.00');
  t.assert(out.includes('Per Person (4)') && out.includes('36.00'), 'second output contains per-person 36.00 for 4 people (144/4)');
  t.assert(out.includes('36.00'), 'second output contains expected per-person 36.00');
  t.assert(!((await t.errorText())), 'no error text after second calculation');

  const dz = await t.saveDownloads();
  if (dz.length) t.note(`downloads: ${JSON.stringify(dz)}`);
}
