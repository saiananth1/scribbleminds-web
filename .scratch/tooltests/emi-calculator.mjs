export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading=${h}`);
  t.assert(/EMI Calculator/i.test(h), `heading is EMI Calculator: "${h}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 1200).replace(/\s+/g, ' ')}`);

  for (const name of ['principal', 'annualRate', 'years']) {
    const cnt = await t.page.locator(`input[name="${name}"], [name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name (count=${cnt})`);
  }

  // Labels may be derived from ids; check at least some text mentions principal/rate/years/tenure/loan
  const lowerBody = bodyText.toLowerCase();
  t.assert(/principal|loan/.test(lowerBody), 'page mentions principal/loan');
  t.assert(/annual|rate/.test(lowerBody), 'page mentions annual rate');
  t.assert(/year|tenure/.test(lowerBody), 'page mentions years/tenure');

  const btnCount = await t.page.getByRole('button', { name: /EMI Calculator/i }).count();
  t.assert(btnCount > 0, `primary EMI Calculator button present (count=${btnCount})`);

  async function readCombined() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''} ${o ? o.textContent || '' : ''}`.replace(/\s+/g, ' ').trim();
    }).catch(() => '');
  }
  async function readOutputOnly() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      return o ? (o.textContent || '').replace(/\s+/g, ' ').trim() : '';
    }).catch(() => '');
  }
  async function waitForCombined(needle, timeoutMs = 15000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readCombined();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(250);
    }
    t.note(`waitForCombined timeout needle=${needle} last=${out.slice(0, 800)}`);
    return out;
  }

  async function runCase({ principal, annualRate, years, expectedEmi, expectedInterest, expectedTotal, expectedMonths, expectedPrincipalFmt }, label) {
    await t.fill('principal', String(principal));
    await t.fill('annualRate', String(annualRate));
    await t.fill('years', String(years));

    const vals = await t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"]`);
        return el ? el.value : '(missing)';
      };
      return { principal: get('principal'), annualRate: get('annualRate'), years: get('years') };
    });
    t.note(`${label} filled=${JSON.stringify(vals)}`);
    t.assert(String(vals.principal) === String(principal), `${label}: principal filled ${principal} (got ${vals.principal})`);
    t.assert(String(vals.annualRate) === String(annualRate), `${label}: annualRate filled ${annualRate} (got ${vals.annualRate})`);
    t.assert(String(vals.years) === String(years), `${label}: years filled ${years} (got ${vals.years})`);

    // Run the way a customer would
    await t.clickButton(/EMI Calculator/i);
    await t.page.waitForTimeout(500);

    // Poll until output reflects OUR custom input (waitSettled can false-positive on defaults)
    let out = await waitForCombined(expectedEmi, 15000);
    await t.page.waitForTimeout(400);
    out = await readCombined();
    const outOnly = await readOutputOnly();
    t.note(`${label} combined=${out.slice(0, 1000)}`);
    t.note(`${label} outputOnly=${outOnly.slice(0, 1000)}`);

    const err = await t.errorText().catch(() => '');
    t.note(`${label} errorText="${err || ''}"`);
    t.assert(!err, `${label}: no error text after calculation`);

    t.assert(out.length > 0, `${label}: output/meta non-empty`);
    t.assert(out.includes(expectedEmi), `${label}: output/meta contains expected Monthly EMI ${expectedEmi}`);
    t.assert(out.includes(expectedInterest), `${label}: output/meta contains expected Total interest ${expectedInterest}`);
    t.assert(out.includes(expectedTotal), `${label}: output/meta contains expected Total payable ${expectedTotal}`);
    t.assert(out.includes(expectedPrincipalFmt), `${label}: output/meta contains expected Principal ${expectedPrincipalFmt}`);
    t.assert(out.includes(`${expectedMonths}`), `${label}: output/meta contains tenure months ${expectedMonths}`);
    t.assert(/Monthly EMI/i.test(out), `${label}: output labels Monthly EMI`);
    t.assert(/Total interest/i.test(out), `${label}: output labels Total interest`);
    t.assert(/Total payable/i.test(out), `${label}: output labels Total payable`);
    return out;
  }

  // PRIMARY realistic custom case (NOT defaults 250000 / 7.5% / 20y -> $2,013.98):
  // Home loan $350,000 at 6.5% for 15 years = 180 months
  // r=0.065/12, EMI = 350000*r*(1+r)^180/((1+r)^180-1) = $3,048.88
  // Total payable $548,797.64 ; interest $198,797.64
  const primary = await runCase({
    principal: 350000, annualRate: 6.5, years: 15,
    expectedEmi: '$3,048.88', expectedInterest: '$198,797.64', expectedTotal: '$548,797.64',
    expectedMonths: 180, expectedPrincipalFmt: '$350,000.00',
  }, 'primary');
  t.assert(!primary.includes('$2,013.98'), 'primary: output is not default EMI $2,013.98');

  // SECOND custom case to prove recalculation (not stale/default):
  // Car/home loan $180,000 at 5.9% for 10 years = 120 months -> EMI $1,989.34, interest $58,721.02, total $238,721.02
  const second = await runCase({
    principal: 180000, annualRate: 5.9, years: 10,
    expectedEmi: '$1,989.34', expectedInterest: '$58,721.02', expectedTotal: '$238,721.02',
    expectedMonths: 120, expectedPrincipalFmt: '$180,000.00',
  }, 'second');
  t.assert(second.includes('$1,989.34') && !second.includes('$3,048.88'), 'second result replaces primary EMI (not stale)');

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
