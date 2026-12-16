export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(!!h && h.includes('CSV Delimiter Converter'), `heading is CSV Delimiter Converter: ${h}`);

  const controls = await t.page.evaluate(() => {
    const textareas = [...document.querySelectorAll('textarea')].map((e) => ({ name: e.name, id: e.id, placeholder: e.placeholder || '' }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.name, id: e.id,
      options: [...e.options].map((o) => ({ value: o.value, text: o.textContent.trim() })),
    }));
    const buttons = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim()).filter(Boolean);
    const fileInputs = document.querySelectorAll('input[type="file"]').length;
    return { textareas, selects, buttons, fileInputs };
  });
  t.note('controls: ' + JSON.stringify(controls).slice(0, 1200));

  t.assert(controls.textareas.length >= 1, 'has input textarea control');
  t.assert(controls.buttons.some((b) => /Switch Delimiter/i.test(b)), 'has Switch Delimiter primary button');
  // A delimiter select should exist (options include pipe/semicolon/comma)
  const delimSelectIdx = controls.selects.findIndex((s) => s.options.some((o) => o.value === '|'));
  t.assert(delimSelectIdx >= 0, `has output delimiter select with pipe option (index ${delimSelectIdx})`);

  // Custom realistic input: comma CSV with quoted fields containing comma and semicolon.
  const INPUT = 'customer,region,notes,score\n"Quinn, Zebra",Oslo,"VIP; priority",77\nMira Patel,Leeds,Regular,88';

  // Set output delimiter to pipe (non-default ';') BEFORE filling input:
  // workbench live-runs on input/change, so setting delimiter first avoids a
  // semicolon live-run winning the race against the submit click.
  let delimSet = false;
  if (delimSelectIdx >= 0) {
    const selName = controls.selects[delimSelectIdx].name;
    try {
      if (selName) {
        await t.fill(selName, '|');
      } else {
        await t.page.locator('select').nth(delimSelectIdx).selectOption('|');
      }
      delimSet = true;
    } catch (e1) {
      t.note('delimiter by name/value failed: ' + String(e1).slice(0, 200));
      try {
        await t.page.locator('select').nth(delimSelectIdx).selectOption({ label: 'Pipe (|)' });
        delimSet = true;
      } catch (e2) {
        t.note('delimiter by label failed: ' + String(e2).slice(0, 200));
      }
    }
  }
  t.assert(delimSet, 'output delimiter set to pipe (|)');
  const selValAfter = await t.page.evaluate(() => {
    const s = document.querySelector('select[name="toDelimiter"]');
    return s ? s.value : '(no select)';
  });
  t.note('select value after set: ' + JSON.stringify(selValAfter));
  t.assert(selValAfter === '|', `select DOM value is pipe after setting: ${selValAfter}`);
  await t.page.waitForTimeout(600);

  // Now fill custom input (delimiter already pipe, so any live-run uses pipe)
  const hasNamedInput = (await t.page.locator('textarea[name="input"]').count()) > 0;
  if (hasNamedInput) {
    await t.fill('input', INPUT);
  } else {
    await t.fillFirstTextarea(INPUT);
  }
  await t.page.waitForTimeout(300);
  const filledVal = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"]') || document.querySelector('textarea');
    return ta ? ta.value : '';
  });
  t.note('filled value head: ' + (filledVal || '').slice(0, 120).replace(/\n/g, ' / '));
  t.assert(filledVal.includes('Quinn, Zebra') && filledVal.includes('Mira Patel'), 'custom input entered into textarea');
  const selValBeforeClick = await t.page.evaluate(() => {
    const s = document.querySelector('select[name="toDelimiter"]');
    return s ? s.value : '(no select)';
  });
  t.note('select value before click: ' + JSON.stringify(selValBeforeClick));

  // Run the tool the way a customer would
  await t.clickButton(/Switch Delimiter/);

  // Poll until output reflects OUR custom input WITH PIPE delimiter
  // (a live-run with default ';' may render first containing Quinn but semicolons)
  let out = '';
  let err = '';
  for (let i = 0; i < 50; i++) {
    out = await t.outputText().catch(() => '');
    if (out && out.includes('customer|region|notes|score')) break;
    err = await t.errorText().catch(() => '');
    if (err) break;
    await t.page.waitForTimeout(500);
    // Re-assert delimiter in case anything reset it; re-click is handled by live-run on change
    if (i === 10) {
      const v = await t.page.evaluate(() => document.querySelector('select[name="toDelimiter"]')?.value || '');
      t.note(`poll i=10 select value=${v} outHead=${out.slice(0, 120).replace(/\n/g, ' / ')}`);
      if (v !== '|') {
        try { await t.page.locator('select[name="toDelimiter"]').selectOption('|'); } catch {}
      }
    }
  }
  if (!out) {
    // Fallback: grab all textarea values + [data-wb-output] + body text snippet
    const fallback = await t.page.evaluate(() => {
      const tas = [...document.querySelectorAll('textarea')].map((e) => e.value);
      const outEl = document.querySelector('[data-wb-output]');
      return { tas, outText: outEl ? outEl.textContent : '' };
    }).catch(() => null);
    t.note('fallback output probe: ' + JSON.stringify(fallback).slice(0, 800));
    if (fallback) {
      const cand = [fallback.outText].find((s) => s && s.includes('customer|region'));
      if (cand) out = cand;
    }
    err = await t.errorText().catch(() => '');
  }
  t.note('errorText: ' + err);
  t.note('output: ' + out.slice(0, 600).replace(/\n/g, ' / '));
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);

  t.assert(out.includes('customer|region|notes|score'), 'header converted to pipe delimiter');
  t.assert(out.includes('Quinn, Zebra|Oslo|VIP; priority|77'), 'quoted comma field preserved, row converted to pipes');
  t.assert(out.includes('Mira Patel|Leeds|Regular|88'), 'second row converted to pipes');
  t.assert(!out.includes('customer,region'), 'original comma header not present in output');

  // Try download if offered; output text verification above is primary semantic check
  let clicked = false;
  try { clicked = await t.clickDownloadLink(); } catch (e) { t.note('clickDownloadLink error: ' + String(e).slice(0, 200)); }
  t.note('download link clicked: ' + clicked);
  if (clicked) {
    const dl = await t.saveDownloads();
    t.note('downloads: ' + JSON.stringify(dl));
    t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), 'download captured and non-empty');
  } else {
    t.note('no download link offered; verified via output text');
  }

  await t.screenshot().catch(() => {});
}
