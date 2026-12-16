export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Regex Match Extractor/i.test(h), `heading is Regex Match Extractor: "${h}"`);

  const inputCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(inputCount > 0, `textarea[name=input] present (count=${inputCount})`);

  // pattern / flags are text inputs, group is number input — check by name
  const patternCount = await t.page.locator('input[name="pattern"]').count();
  t.assert(patternCount > 0, `input[name=pattern] present (count=${patternCount})`);
  const flagsCount = await t.page.locator('input[name="flags"]').count();
  t.assert(flagsCount > 0, `input[name=flags] present (count=${flagsCount})`);
  const groupCount = await t.page.locator('input[name="group"]').count();
  t.assert(groupCount > 0, `input[name=group] present (count=${groupCount})`);

  const btnCount = await t.page.getByRole('button', { name: /^Regex Match Extractor$/i }).count();
  t.assert(btnCount > 0, `primary "Regex Match Extractor" button present (count=${btnCount})`);

  const getAll = async () => {
    const out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const outText = o ? (o.innerText || o.textContent || '') : '';
      const meta = m ? (m.textContent || '') : '';
      return `${meta}\n${outText}`;
    }).catch(() => '');
    return out || '';
  };

  const waitFor = async (predicate, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getAll();
      if (predicate(out)) return out;
      await t.page.waitForTimeout(350);
    }
    return out;
  };

  // 1) PRIMARY custom use case: extract all email addresses from order/log text (group 0)
  const inputText1 = [
    'Orders: ORD-4821 for maya@acme-shop.com total $129.50',
    'Contact support at help@scribbleminds.example or Maya.Patel@Example.CO.UK',
    'Invoice INV-9917 billed to billing@northwind.io amount 240.00 GBP',
    'No address on this ordinary log line 2026-12-12.',
  ].join('\n');

  await t.fill('input', inputText1);
  await t.fill('pattern', '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}');
  await t.fill('flags', 'gi');
  await t.fill('group', '0');
  await t.page.waitForTimeout(300);
  await t.clickButton(/^Regex Match Extractor$/i);

  let out1 = await waitFor((s) =>
    s.includes('maya@acme-shop.com') &&
    s.includes('billing@northwind.io') &&
    s.includes('Maya.Patel@Example.CO.UK'),
  15000);
  t.note(`email extraction output1: ${out1.replace(/\s+/g, ' | ').slice(0, 600)}`);
  t.assert(out1.includes('maya@acme-shop.com'), 'output contains maya@acme-shop.com');
  t.assert(out1.includes('help@scribbleminds.example'), 'output contains help@scribbleminds.example');
  t.assert(out1.includes('Maya.Patel@Example.CO.UK'), 'output contains Maya.Patel@Example.CO.UK (case preserved with gi)');
  t.assert(out1.includes('billing@northwind.io'), 'output contains billing@northwind.io');
  t.assert(/4 match\(es\)/.test(out1), `output meta says 4 match(es) — got: ${out1.replace(/\s+/g, ' ').slice(0, 200)}`);
  t.assert(!out1.includes('ORD-4821'), 'output does NOT contain non-email ORD-4821 (reflects custom pattern, not placeholder)');
  t.assert(!out1.includes('INV-9917'), 'output does NOT contain non-email INV-9917');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after email extraction${err1 ? ': ' + err1 : ''}`);

  // 2) Capture-group use case: ticket numbers only (group 1), ZX- prefix must be stripped
  const inputText2 = [
    'Ticket ZX-1042 opened 2026-01-15 by ana@corp.io',
    'Ticket ZX-2077 opened 2026-03-09 by ben@corp.io',
    'Ticket ZX-9350 opened 2026-03-10 by cy@corp.io',
  ].join('\n');

  await t.fill('input', inputText2);
  await t.fill('pattern', 'ZX-(\\d+)');
  await t.fill('flags', 'g');
  await t.fill('group', '1');
  await t.page.waitForTimeout(300);
  await t.clickButton(/^Regex Match Extractor$/i);

  let out2 = await waitFor((s) =>
    s.includes('1042') && s.includes('2077') && s.includes('9350') && /group 1/i.test(s),
  15000);
  t.note(`group1 extraction output2: ${out2.replace(/\s+/g, ' | ').slice(0, 600)}`);
  t.assert(out2.includes('1042'), 'group1 output contains 1042');
  t.assert(out2.includes('2077'), 'group1 output contains 2077');
  t.assert(out2.includes('9350'), 'group1 output contains 9350');
  t.assert(/3 match\(es\) \(group 1\)/.test(out2), `output meta says 3 match(es) (group 1) — got: ${out2.replace(/\s+/g, ' ').slice(0, 200)}`);
  t.assert(!out2.includes('ZX-'), 'group1 output does NOT contain ZX- prefix (capture group applied, not full match)');
  t.assert(!out2.includes('maya@acme-shop.com'), 'group1 output does NOT contain previous phase email (output updated to new input)');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after group extraction${err2 ? ': ' + err2 : ''}`);
}
