export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/subnet/i.test(h) || /CIDR/i.test(h), `heading mentions Subnet/CIDR: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/IPv4 CIDR/i.test(body1), 'IPv4 CIDR input label present');
  t.assert((await t.page.locator('input[name="input"]').count()) >= 1, 'input text field present (name=input)');
  const calcBtn = t.page.getByRole('button', { name: /Calculate Subnet/i });
  t.assert((await calcBtn.count()) >= 1, 'Calculate Subnet primary button present');

  async function pollFor(expectedSubstr, label) {
    const deadline = Date.now() + 25000;
    let combined = '';
    while (Date.now() < deadline) {
      const out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      const body = await t.page.locator('body').innerText().catch(() => '');
      combined = `${out || ''} ${meta || ''} ${body || ''}`;
      if (combined.includes(expectedSubstr)) return combined;
      await t.page.waitForTimeout(400);
    }
    t.note(`poll timeout for ${label}, last combined (first 800): ${combined.slice(0, 800)}`);
    return combined;
  }

  // PRIMARY real use case with OWN realistic input (not default 192.168.10.25/24, not Try sample):
  // 172.16.35.200/22
  //  /22 mask 255.255.252.0, block size 4 in 3rd octet: 32-35
  //  Network 172.16.32.0, Broadcast 172.16.35.255, Wildcard 0.0.3.255
  //  First usable 172.16.32.1, Last usable 172.16.35.254
  //  Total 1024, Usable 1022
  const custom = '172.16.35.200/22';
  await t.fill('input', custom);
  const filled = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === custom, `custom CIDR filled: ${filled}`);
  t.note(`filled custom CIDR: ${filled}`);

  await t.clickButton(/Calculate Subnet/i);

  // Poll until output reflects OUR custom input (network 172.16.32.0), not placeholder/default
  let output = await pollFor('172.16.32.0', 'custom network 172.16.32.0');
  let norm = String(output).replace(/\s+/g, ' ');
  let normNoComma = norm.replace(/,/g, '');
  t.note(`output (first 900): ${norm.slice(0, 900)}`);

  t.assert(norm.includes('172.16.32.0'), 'output shows Network Address 172.16.32.0 for 172.16.35.200/22');
  t.assert(norm.includes('172.16.35.255'), 'output shows Broadcast Address 172.16.35.255');
  t.assert(norm.includes('255.255.252.0'), 'output shows Subnet Mask 255.255.252.0');
  t.assert(norm.includes('0.0.3.255'), 'output shows Wildcard Mask 0.0.3.255');
  t.assert(norm.includes('172.16.32.1'), 'output shows First Usable Host 172.16.32.1');
  t.assert(norm.includes('172.16.35.254'), 'output shows Last Usable Host 172.16.35.254');
  t.assert(normNoComma.includes('1024') && normNoComma.includes('1022'), 'output shows Total/Usable 1024 / 1022 (commas stripped)');
  t.assert(norm.includes('172.16.32.0/22'), 'meta/output shows network CIDR 172.16.32.0/22');
  // Ensure stale default output is gone from the output region (body may still contain label example, so check outputText specifically)
  const outOnly = await t.outputText();
  t.note(`outputText only (first 900): ${String(outOnly).replace(/\s+/g, ' ').slice(0, 900)}`);
  t.assert(String(outOnly).includes('172.16.32.0'), 'data-wb-output reflects custom input, not placeholder');
  t.assert(!String(outOnly).includes('192.168.10.0'), 'data-wb-output no longer shows default 192.168.10.0 network');
  const err = await t.errorText();
  t.assert(err === '', `no form error after calculation (err=${err})`);
}
