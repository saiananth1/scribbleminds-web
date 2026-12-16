export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Timesheet to Invoice/i.test(heading), `heading is Timesheet to Invoice (got: ${heading})`);

  // Verify controls exist
  const textareaCount = await t.page.locator('textarea').count();
  const inputCount = await t.page.locator('input').count();
  t.note(`textareaCount=${textareaCount} inputCount=${inputCount}`);
  t.assert(textareaCount >= 1, 'line items textarea present');
  t.assert(inputCount >= 2, 'client and rate inputs present');

  const client = 'Northwind Traders';
  const rate = '90';
  const items = [
    'Website redesign | 12.5',
    'Logo consultation | 3',
    'Bug fixes | 4.5',
  ].join('\n');

  async function fillField(name, value) {
    try {
      await t.fill(name, value);
      t.note(`t.fill(${name}) succeeded`);
      return true;
    } catch (e) {
      t.note(`t.fill(${name}) failed: ${String(e).slice(0, 200)}, trying fallback locators`);
    }
    const selectors = [
      `[name="${name}"]`,
      `#${name}`,
      `textarea[name="${name}"]`,
      `input[name="${name}"]`,
    ];
    for (const sel of selectors) {
      try {
        const loc = t.page.locator(sel).first();
        if (await loc.count()) {
          await loc.fill(String(value));
          t.note(`fallback fill via ${sel} succeeded`);
          return true;
        }
      } catch (e) {
        t.note(`fallback ${sel} failed: ${String(e).slice(0, 120)}`);
      }
    }
    // Label-based fallback
    try {
      const labelMap = { client: /Client name/i, rate: /Hourly rate/i, items: /Line items/i };
      const lab = labelMap[name];
      if (lab) {
        await t.page.getByLabel(lab).first().fill(String(value));
        t.note(`fallback getByLabel(${name}) succeeded`);
        return true;
      }
    } catch (e) {
      t.note(`label fallback failed: ${String(e).slice(0, 120)}`);
    }
    return false;
  }

  const okClient = await fillField('client', client);
  const okRate = await fillField('rate', rate);
  // textarea fallback: fillFirstTextarea if named fill failed
  let okItems = await fillField('items', items);
  if (!okItems) {
    try { await t.fillFirstTextarea(items); okItems = true; t.note('fillFirstTextarea fallback succeeded'); } catch (e) { t.note(`fillFirstTextarea failed: ${e}`); }
  }
  t.assert(okClient, 'filled client field');
  t.assert(okRate, 'filled rate field');
  t.assert(okItems, 'filled items field');

  // Verify field values actually took
  try {
    const clientVal = await t.page.locator('[name="client"], #client').first().inputValue().catch(() => '');
    t.note(`client input value: ${clientVal}`);
    t.assert(clientVal.includes('Northwind'), 'client input value matches custom input');
  } catch (e) { t.note(`client value check error: ${e}`); }

  // Click primary action button if present (liveRun tools may update on input, but customer would click)
  try {
    const btn = t.page.getByRole('button', { name: /Timesheet to Invoice/i }).first();
    if (await btn.count()) {
      await btn.click({ timeout: 5000 }).catch((e) => t.note(`action button click failed: ${String(e).slice(0,120)}`));
      t.note('clicked Timesheet to Invoice button');
    } else {
      t.note('no Timesheet to Invoice button found (live-run tool)');
    }
  } catch (e) {
    t.note(`action button check failed: ${String(e).slice(0,120)}`);
  }

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let fullText = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    fullText = output;
    if (!fullText) {
      fullText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    }
    if (/Northwind Traders/.test(fullText) && /\$1,800\.00/.test(fullText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output snippet: ${String(output || fullText).slice(0, 600)}`);

  const combined = output || fullText;
  // Also try harness helper (may be present)
  let harnessOutput = '';
  try { if (typeof t.outputText === 'function') harnessOutput = await t.outputText(); } catch {}
  const checkText = (harnessOutput && harnessOutput.length > output.length ? harnessOutput : combined) || '';
  t.note(`checkText snippet: ${String(checkText).slice(0, 600)}`);

  t.assert(/INVOICE/.test(checkText) && /Northwind Traders/.test(checkText), 'output is invoice for Northwind Traders');
  t.assert(/Website redesign/.test(checkText), 'output contains Website redesign line');
  t.assert(/Logo consultation/.test(checkText), 'output contains Logo consultation line');
  t.assert(/Bug fixes/.test(checkText), 'output contains Bug fixes line');
  t.assert(/\$1,125\.00/.test(checkText), 'output contains 12.5h x $90 = $1,125.00');
  t.assert(/\$270\.00/.test(checkText), 'output contains 3h x $90 = $270.00');
  t.assert(/\$405\.00/.test(checkText), 'output contains 4.5h x $90 = $405.00');
  t.assert(/TOTAL DUE:\s*\$1,800\.00/.test(checkText), 'output contains TOTAL DUE: $1,800.00 (20h x $90)');

  // Error check
  let errText = '';
  try { if (typeof t.errorText === 'function') errText = await t.errorText(); } catch {}
  if (!errText) {
    errText = await t.page.evaluate(() => {
      const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return e ? (e.textContent || '').trim() : '';
    }).catch(() => '');
  }
  t.note(`errorText: ${errText}`);
  t.assert(!errText, `no tool error shown (got: ${errText || 'none'})`);

  // Try download if available
  let saved = [];
  try {
    const clicked = await t.clickDownloadLink();
    t.note(`clickDownloadLink: ${clicked}`);
    if (clicked) {
      await t.page.waitForTimeout(800);
      saved = await t.saveDownloads();
      t.note(`saved downloads: ${JSON.stringify(saved)}`);
      if (saved.length) {
        t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
        t.assert(saved.some((d) => /invoice-hours\.txt/i.test(d.name || '')), `download is invoice-hours.txt (got ${saved.map(d=>d.name).join(',')})`);
        // Read downloaded text file and verify semantically
        try {
          const fs = await import('node:fs');
          const path = await import('node:path');
          const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'invoice-hours');
          const txtPath = path.join(dlDir, 'invoice-hours.txt');
          if (fs.existsSync(txtPath)) {
            const content = fs.readFileSync(txtPath, 'utf8');
            t.note(`download content snippet: ${content.slice(0,600)}`);
            t.assert(/Northwind Traders/.test(content), 'downloaded txt contains client');
            t.assert(/TOTAL DUE:\s*\$1,800\.00/.test(content), 'downloaded txt contains TOTAL DUE $1,800.00');
          } else {
            t.note(`download txt not found at ${txtPath}, files: ${fs.existsSync(dlDir) ? fs.readdirSync(dlDir).join(',') : 'no dir'}`);
          }
        } catch (e) {
          t.note(`download content read failed: ${String(e).slice(0,200)}`);
        }
      }
    } else {
      t.note('no download link found; output text verification above is primary evidence');
      // Not fatal if invoice text is shown in page output
      t.assert(checkText.length > 0, 'output text present as alternative to download');
    }
  } catch (e) {
    t.note(`download attempt error: ${String(e).slice(0,300)}`);
  }
}
