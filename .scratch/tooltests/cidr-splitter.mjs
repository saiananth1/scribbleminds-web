export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Subnet Splitter/i.test(h), `page heading is Subnet Splitter (got: ${h.trim()})`);

  // Verify primary controls exist as a customer would see them
  const btnCount = await t.page.getByRole('button', { name: 'Subnet Splitter' }).count();
  t.assert(btnCount > 0, 'primary "Subnet Splitter" action button present');
  const inputExists = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  const prefixExists = await t.page.locator('input[name="newPrefix"]').count();
  t.assert(inputExists > 0, 'CIDR input field present (name=input)');
  t.assert(prefixExists > 0, 'newPrefix field present (name=newPrefix)');

  // PRIMARY real use case with OWN realistic custom input (not sample/default 192.168.1.0/24 -> /26)
  // Split 172.16.8.0/22 into /24 subnets => 4 subnets:
  // 172.16.8.0/24 (broadcast .255, 254 hosts)
  // 172.16.9.0/24, 172.16.10.0/24, 172.16.11.0/24 (broadcast 172.16.11.255)
  await t.fill('input', '172.16.8.0/22');
  await t.fill('newPrefix', '24');

  const inputVal = await t.page.locator('input[name="input"], textarea[name="input"]').first().inputValue().catch(() => '');
  const prefixVal = await t.page.locator('input[name="newPrefix"]').first().inputValue().catch(() => '');
  t.note(`filled input=${inputVal} newPrefix=${prefixVal}`);
  t.assert(inputVal.trim() === '172.16.8.0/22', `custom CIDR filled correctly (${inputVal})`);
  t.assert(prefixVal.trim() === '24', `custom newPrefix filled correctly (${prefixVal})`);

  // Run like a customer
  await t.clickButton('Subnet Splitter');

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder/default)
  let out = '';
  let body = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    if (out.includes('172.16.11.0/24')) break;
    // also surface a tool error early
    const err = await t.errorText().catch(() => '');
    if (err && !out.includes('172.16.')) {
      t.note(`error seen while polling: ${err}`);
      // keep polling a bit in case error is stale from placeholder, but break if stable
      await t.page.waitForTimeout(800);
      const out2 = await t.page.evaluate(() => document.querySelector('[data-wb-output]')?.textContent || '').catch(() => '');
      if (!out2.includes('172.16.11.0/24')) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output preview: ${out.slice(0, 600).replace(/\s+/g, ' ').trim()}`);

  t.assert(out.includes('172.16.8.0/24'), 'output contains first subnet 172.16.8.0/24');
  t.assert(out.includes('172.16.9.0/24'), 'output contains second subnet 172.16.9.0/24');
  t.assert(out.includes('172.16.10.0/24'), 'output contains third subnet 172.16.10.0/24');
  t.assert(out.includes('172.16.11.0/24'), 'output contains fourth subnet 172.16.11.0/24');
  t.assert(out.includes('172.16.8.255'), 'output contains broadcast 172.16.8.255 for first /24');
  t.assert(out.includes('172.16.11.255'), 'output contains broadcast 172.16.11.255 for last /24');
  // Usable hosts for /24 = 254 ; check at least the value appears in row text/table
  t.assert(/(^|\D)254(\D|$)/.test(out), 'output shows 254 usable hosts for /24 subnets');
  t.assert(!out.includes('192.168.1.64'), 'output is NOT the default/sample 192.168.1.64 subnet (custom input applied)');
  t.assert(!out.includes('192.168.1.0/26'), 'output is NOT the default /26 split');

  // Meta line may be in body outside [data-wb-output]
  const hasMeta = /Split \/22 into 4/.test(body) || /4\s*×\s*\/24/.test(body) || /4.*\/24.*subnet/i.test(body);
  t.note(`meta split-line present in body: ${hasMeta}`);
  // Not making meta a hard failure if table rows are correct, but record note; assert rows above are primary.
  // If download link exists, capture it as extra verification (non-fatal if absent)
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  if (dlClicked) {
    const saved = await t.saveDownloads();
    t.note(`downloads after click: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  } else {
    t.note('no download link present; semantic output-text verification used');
  }

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr || out.includes('172.16.11.0/24'), `no blocking tool error (finalError=${finalErr || 'none'})`);
}
