export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Logarithm/i.test(heading), `heading is Logarithm: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Value \(x\)/.test(body0), 'Value (x) label present');
  t.assert(/Log base/.test(body0), 'Log base label present');
  t.assert(/Compute Logarithm/.test(body0), 'Compute Logarithm primary action present');

  const valueCount = await t.page.locator('input[name="value"]').count();
  const baseCount = await t.page.locator('input[name="base"]').count();
  t.assert(valueCount >= 1, `value input present (count=${valueCount})`);
  t.assert(baseCount >= 1, `base input present (count=${baseCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Compute Logarithm/i }).count();
  t.assert(btnCount >= 1, `Compute Logarithm button present (count=${btnCount})`);

  const fmt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(n);

  async function collect() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return {
        output: out ? (out.textContent || '').trim() : '',
        outputInner: out ? (out.innerText || '').trim() : '',
        meta: meta ? (meta.textContent || '').trim() : '',
        body: document.body ? (document.body.innerText || '') : '',
      };
    }).catch(() => ({ output: '', outputInner: '', meta: '', body: '' }));
  }

  async function pollFor(needle, timeoutMs = 30000) {
    const start = Date.now();
    let last = { output: '', outputInner: '', meta: '', body: '' };
    while (Date.now() - start < timeoutMs) {
      last = await collect();
      const hay = `${last.output}\n${last.outputInner}\n${last.meta}\n${last.body}`;
      if (hay.includes(needle)) return { ...last, hay };
      await t.page.waitForTimeout(400);
    }
    last.hay = `${last.output}\n${last.outputInner}\n${last.meta}\n${last.body}`;
    return last;
  }

  // PRIMARY real use case (custom, not defaults 1000/base10, not Try sample):
  // x=81, base=3  =>  log_3(81)=4 exactly, ln=4.394449, log10=1.908485, log2=6.33985
  const x1 = 81, b1 = 3;
  const exp1 = {
    custom: fmt(Math.log(x1) / Math.log(b1)),
    ln: fmt(Math.log(x1)),
    log10: fmt(Math.log10(x1)),
    log2: fmt(Math.log2(x1)),
  };
  t.note(`case1 x=${x1} base=${b1} expected custom=${exp1.custom} ln=${exp1.ln} log10=${exp1.log10} log2=${exp1.log2}`);
  t.assert(exp1.custom === '4' && exp1.ln === '4.394449' && exp1.log10 === '1.908485' && exp1.log2 === '6.33985',
    `sanity case1 expected values (got ${JSON.stringify(exp1)})`);

  await t.fill('value', String(x1));
  await t.fill('base', String(b1));

  const v1 = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
  const b1v = await t.page.locator('input[name="base"]').first().inputValue().catch(() => '');
  t.assert(v1 === '81', `value filled 81 (got ${v1})`);
  t.assert(b1v === '3', `base filled 3 (got ${b1v})`);

  await t.clickButton(/Compute Logarithm/i);

  const r1 = await pollFor('4.394449');
  t.note(`case1 meta: ${r1.meta}`);
  t.note(`case1 output: ${(r1.output || r1.outputInner).slice(0, 700)}`);
  const hay1 = r1.hay || '';
  const err1 = await t.errorText().catch(() => '');
  t.assert(exp1.ln && hay1.includes(exp1.ln), `case1 ln(x)=${exp1.ln} shown`);
  t.assert(hay1.includes(exp1.log10), `case1 log10(x)=${exp1.log10} shown`);
  t.assert(hay1.includes(exp1.log2), `case1 log2(x)=${exp1.log2} shown`);
  t.assert(hay1.includes('log_3(81)'), 'case1 custom log_3(81) row/meta shown');
  t.assert(hay1.includes('= 4') || /log_3\(81\)\s*4/.test((r1.output || '') + (r1.meta || '') + (r1.outputInner || '')), 'case1 log_3(81) = 4 shown');
  t.assert(!/log_10\(1000\)/.test(hay1.split('case1')[0] || hay1) || hay1.includes('log_3(81)'), 'case1 default-or-custom: custom result present (not stale default only)');
  t.assert(!err1, `case1 no tool error (${err1 || 'none'})`);

  // SECOND custom case proves recomputation: x=125, base=5 => log_5(125)=3, ln=4.828314, log10=2.09691, log2=6.965784
  const x2 = 125, b2 = 5;
  const exp2 = {
    custom: fmt(Math.log(x2) / Math.log(b2)),
    ln: fmt(Math.log(x2)),
    log10: fmt(Math.log10(x2)),
    log2: fmt(Math.log2(x2)),
  };
  t.note(`case2 x=${x2} base=${b2} expected custom=${exp2.custom} ln=${exp2.ln} log10=${exp2.log10} log2=${exp2.log2}`);
  t.assert(exp2.custom === '3' && exp2.ln === '4.828314' && exp2.log10 === '2.09691' && exp2.log2 === '6.965784',
    `sanity case2 expected values (got ${JSON.stringify(exp2)})`);

  await t.fill('value', String(x2));
  await t.fill('base', String(b2));
  await t.clickButton(/Compute Logarithm/i);

  const r2 = await pollFor('4.828314');
  t.note(`case2 meta: ${r2.meta}`);
  t.note(`case2 output: ${(r2.output || r2.outputInner).slice(0, 700)}`);
  const hay2 = r2.hay || '';
  const err2 = await t.errorText().catch(() => '');
  t.assert(hay2.includes(exp2.ln), `case2 ln(x)=${exp2.ln} shown`);
  t.assert(hay2.includes(exp2.log10), `case2 log10(x)=${exp2.log10} shown`);
  t.assert(hay2.includes(exp2.log2), `case2 log2(x)=${exp2.log2} shown`);
  t.assert(hay2.includes('log_5(125)'), 'case2 custom log_5(125) row/meta shown');
  t.assert(hay2.includes('= 3') || /log_5\(125\)\s*3/.test((r2.output || '') + (r2.meta || '') + (r2.outputInner || '')), 'case2 log_5(125) = 3 shown');
  t.assert(!hay2.includes('4.394449'), 'case2 old ln value 4.394449 replaced (output reflects new input)');
  t.assert(!err2, `case2 no tool error (${err2 || 'none'})`);

  // This calculator returns a table/text result, not a file download.
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
