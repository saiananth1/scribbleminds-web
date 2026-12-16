export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/ROI Calculator/i.test(h || ''), `heading is ROI Calculator: ${h}`);

  const body1 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Amount invested/i.test(body1), 'label Amount invested present');
  t.assert(/Amount returned/i.test(body1), 'label Amount returned present');

  const btnCount = await t.page.getByRole('button', { name: /Calculate ROI/i }).count();
  t.assert(btnCount > 0, 'Calculate ROI button present');

  // Custom realistic scenario: invested $5,000, returned $7,500
  // Expected: Net Profit 2,500.00, ROI 50%, Return Multiple 1.50x
  const invested = 5000;
  const returned = 7500;
  await t.fill('invested', String(invested));
  await t.fill('returned', String(returned));
  // Commit values like a customer tabbing out of the field (fires change)
  await t.page.keyboard.press('Tab');
  await t.page.locator('input[name="returned"]').evaluate((el) => el.blur());
  await t.page.waitForTimeout(800);

  const vals = await t.page.evaluate(() => ({
    invested: document.querySelector('input[name="invested"]')?.value,
    returned: document.querySelector('input[name="returned"]')?.value,
  }));
  t.note(`input values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.invested === '5000', `invested filled 5000 (got ${vals.invested})`);
  t.assert(vals.returned === '7500', `returned filled 7500 (got ${vals.returned})`);

  await t.clickButton(/Calculate ROI/i);

  // Poll output until expected custom values appear (workbench pre-renders defaults,
  // so waitSettled can return early on the default output; poll semantically instead)
  let full = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    full = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      return (o ? o.textContent || '' : '') + ' ' + (document.body.innerText || '');
    });
    if (/2,?500/.test(full) && /50\s*%/.test(full) && /1\.50/.test(full)) break;
  }
  const settled = await t.waitSettled(5000);
  t.note(`settled kind=${settled.kind} output=${(settled.output || '').slice(0, 500)} finalFull=${full.slice(0, 600)}`);
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);
  t.assert(/2,?500(\.00)?/.test(full), 'output shows Net Profit 2,500.00 (5000->7500)');
  t.assert(/50\s*%/.test(full), 'output shows ROI 50%');
  t.assert(/1\.50/.test(full), 'output shows Return Multiple 1.50x');
  t.assert(/Net Profit/i.test(full), 'output labels Net Profit');
  t.assert(/ROI/i.test(full), 'output labels ROI');
  t.assert(!/ROI:\s*45\s*%/.test(full), 'result is not default 45% (custom input used)');
}
