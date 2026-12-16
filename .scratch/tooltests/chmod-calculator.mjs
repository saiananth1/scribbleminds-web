export default async function run(t) {
  async function combined() {
    return t.page.evaluate(() => {
      const metaEl = document.querySelector('[data-wb-meta]');
      const outEl = document.querySelector('[data-wb-output]');
      const errEl = document.querySelector('[data-wb-error]');
      return {
        meta: metaEl ? metaEl.textContent || '' : '',
        metaHidden: metaEl ? metaEl.hidden : true,
        out: outEl ? outEl.textContent || '' : '',
        err: errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '',
      };
    }).catch(() => ({ meta: '', out: '', err: '' }));
  }

  async function pollFor(predicate, timeoutMs = 15000) {
    const start = Date.now();
    let cur = await combined();
    while (Date.now() - start < timeoutMs) {
      cur = await combined();
      if (predicate(cur)) break;
      await t.page.waitForTimeout(300);
    }
    return cur;
  }

  // (1) Page loads with right heading / controls
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/chmod/i.test(h), `heading mentions chmod: ${h.trim()}`);

  const inputCount = await t.page.locator('input[name="input"][data-wb-field]').count();
  t.assert(inputCount > 0, 'octal/symbolic text input [name=input] present');

  const initialVal = await t.page.locator('input[name="input"][data-wb-field]').first().inputValue().catch(() => '');
  t.note(`initial input value: ${initialVal}`);

  const labelText = await t.page.evaluate(() => {
    const lab = document.querySelector('label[for="wb-chmod-calculator-input"]');
    return lab ? (lab.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`field label: ${labelText}`);
  t.assert(/octal/i.test(labelText), `field label mentions octal: ${labelText}`);

  const runBtnCount = await t.page.getByRole('button', { name: /Calculate Chmod/i }).count();
  t.assert(runBtnCount > 0, 'Calculate Chmod primary button present');
  const sampleBtnCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(sampleBtnCount > 0, 'Try sample button present');

  // (2) PRIMARY custom use case: realistic private-file mode 640
  //     6=rw-, 4=r--, 0=---  => symbolic rw-r-----, owner "Read Write", other "None"
  await t.page.locator('input[name="input"][data-wb-field]').first().waitFor({ state: 'visible', timeout: 10000 });
  await t.fill('input', '640');
  const filledVal = await t.page.locator('input[name="input"][data-wb-field]').first().inputValue().catch(() => '');
  t.assert(filledVal === '640', `custom input 640 entered (got ${filledVal})`);

  // (3) Run the way a customer would: click primary action
  await t.clickButton(/Calculate Chmod/i);

  // (4) Poll until meta/output reflect OUR 640 input (not the 755 placeholder/default)
  let c = await pollFor((x) => (x.meta + ' ' + x.out).includes('rw-r-----'));
  t.note(`after 640 meta=${JSON.stringify(c.meta)} out=${JSON.stringify((c.out || '').slice(0, 300))} err=${JSON.stringify(c.err)}`);
  const octalCombined = `${c.meta} ${c.out}`;
  t.assert(octalCombined.includes('chmod 640'), `meta shows chmod 640 (meta: ${c.meta})`);
  t.assert(octalCombined.includes('rw-r-----'), 'symbolic rw-r----- present for 640 (rw-/r--/---)');
  t.assert(c.out.includes('Read Write'), 'owner permissions "Read Write" present for digit 6');
  t.assert(c.out.includes('None'), 'other permissions "None" present for digit 0');
  t.assert(!octalCombined.includes('rwxr-xr-x'), 'output is custom 640 result, not default 755 rwxr-xr-x');
  t.assert(!c.err, `no error shown for 640 (err: ${c.err})`);

  // Advertised secondary mode from the field label: "Octal (755) or symbolic (rwxr-xr-x)"
  // Realistic symbolic input rwxr--r-- should map to octal 744 (7=rwx, 4=r--, 4=r--).
  await t.fill('input', 'rwxr--r--');
  await t.clickButton(/Calculate Chmod/i);
  c = await pollFor((x) => x.err.length > 0 || x.meta.includes('744'), 12000);
  t.note(`after symbolic rwxr--r-- meta=${JSON.stringify(c.meta)} err=${JSON.stringify(c.err)} out=${JSON.stringify((c.out || '').slice(0, 300))}`);
  t.assert(!c.err && c.meta.includes('744'), `symbolic rwxr--r-- accepted and mapped to 744 (meta: ${c.meta}; err: ${c.err})`);
  if (!c.err) {
    t.assert((c.meta + ' ' + c.out).includes('rwxr--r--'), 'symbolic rwxr--r-- echoed in result for 744');
  }
}
