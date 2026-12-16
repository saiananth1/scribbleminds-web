export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/Ratio Calculator/i.test(h), `heading is Ratio Calculator: ${h}`);

  const controls = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select')];
    return els.map((e) => ({
      tag: e.tagName,
      type: e.getAttribute('type') || '',
      name: e.getAttribute('name') || '',
      id: e.id || '',
      value: e.value ?? '',
    }));
  }).catch(() => []);
  const buttons = await t.page.locator('button').allTextContents().catch(() => []);
  const bodyText0 = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`controls=${JSON.stringify(controls)}`);
  t.note(`buttons=${JSON.stringify(buttons.map((s) => String(s).trim().slice(0, 80)))}`);
  t.assert(controls.length >= 3, `page has a/b/scaleTo controls (got ${controls.length})`);
  t.assert(buttons.some((b) => /ratio calculator/i.test(b)), 'primary action button (Ratio Calculator) present');
  t.assert(/First value/i.test(bodyText0) && /Second value/i.test(bodyText0), 'First/Second value labels visible');
  t.assert(/Scale total to/i.test(bodyText0), 'Scale total to label visible');
  t.assert(/Simplify ratios/i.test(bodyText0), 'description mentions simplify ratios');

  // Custom realistic case distinct from defaults 16/9/100:
  // Mixing concrete: 24 parts sand : 36 parts cement, scaled to 200 total
  // Simplified 2:3, a% =40.0%, scaled 80 : 120
  const A = 24, B = 36, SCALE = 200;
  const expSimplified = '2:3';
  const expPct = '40.0%';
  const expScaledA = '80';
  const expScaledB = '120';

  async function fillField(name, value) {
    try {
      await t.fill(name, String(value));
      return true;
    } catch (e) {
      t.note(`t.fill('${name}') failed: ${String(e).slice(0, 200)}; trying locators`);
      try {
        await t.page.locator(`input[name="${name}"]`).first().fill(String(value));
        return true;
      } catch {}
      try {
        await t.page.locator(`#${name}`).first().fill(String(value));
        return true;
      } catch {}
      const idx = name === 'a' ? 0 : name === 'b' ? 1 : 2;
      try {
        await t.page.locator('input[type="number"]').nth(idx).fill(String(value));
        return true;
      } catch (e2) {
        t.note(`fallback fill ${name} failed: ${String(e2).slice(0, 200)}`);
        return false;
      }
    }
  }

  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }

  async function waitForExpected(needles, timeoutMs = 15000) {
    const start = Date.now();
    let rows = [];
    let output = '';
    let body = '';
    while (Date.now() - start < timeoutMs) {
      output = await t.outputText().catch(() => '');
      body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      rows = await readRows();
      const combined = `${output}\n${body}\n${JSON.stringify(rows)}`;
      if (needles.every((n) => combined.includes(n))) return { rows, output, body };
      await t.page.waitForTimeout(250);
    }
    return { rows, output, body };
  }

  async function clickPrimary() {
    const candidates = ['Ratio Calculator', /Ratio Calculator/i, /Calculate/i, /Run/i];
    for (const cand of candidates) {
      try {
        const btn = t.page.getByRole('button', { name: cand }).first();
        if (await btn.count()) {
          const txt = ((await btn.textContent().catch(() => '')) || String(cand)).trim().slice(0, 80);
          await btn.click({ timeout: 8000 });
          t.note(`clicked primary button: ${txt}`);
          return txt;
        }
      } catch (e) {
        t.note(`click candidate ${cand} failed: ${String(e).slice(0, 200)}`);
      }
    }
    return '';
  }

  t.assert(await fillField('a', A), `filled a=${A}`);
  t.assert(await fillField('b', B), `filled b=${B}`);
  t.assert(await fillField('scaleTo', SCALE), `filled scaleTo=${SCALE}`);

  const vals = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`input[name="${n}"], #${n}`);
      return el ? String(el.value) : '';
    };
    return { a: get('a'), b: get('b'), scaleTo: get('scaleTo') };
  }).catch(() => ({}));
  t.note(`field values after fill=${JSON.stringify(vals)}`);
  t.assert(vals.a === String(A), `field a holds custom ${A}: ${vals.a}`);
  t.assert(vals.b === String(B), `field b holds custom ${B}: ${vals.b}`);
  t.assert(vals.scaleTo === String(SCALE), `field scaleTo holds custom ${SCALE}: ${vals.scaleTo}`);

  const clicked = await clickPrimary();
  t.assert(!!clicked, `clicked primary action button: ${clicked || '(none)'}`);

  let { rows, output, body } = await waitForExpected([expSimplified, expPct, expScaledA, expScaledB, '24', '36'], 15000);
  const combined1 = `${output}\n${body}\n${JSON.stringify(rows)}`;
  t.note(`outputText=${JSON.stringify(String(output).slice(0, 1500))}`);
  t.note(`rows=${JSON.stringify(rows)}`);
  t.note(`bodySnippet=${JSON.stringify(String(body).slice(0, 1000))}`);

  t.assert(String(output).length > 0 || rows.length > 0, 'produced non-empty output for custom input');
  t.assert(combined1.includes(expSimplified), `output contains simplified ${expSimplified} (24:36)`);
  t.assert(combined1.includes(expPct), `output contains a as % ${expPct}`);
  t.assert(combined1.includes(expScaledA) && combined1.includes(expScaledB), `output contains scaled ${expScaledA}:${expScaledB} to total ${SCALE}`);
  t.assert(/24\s*:\s*36/.test(combined1) || /simplifies to 2:3/i.test(combined1), 'output shows 24:36 simplifies to 2:3 meta');
  t.assert(/Scaled to total 200/i.test(combined1), 'output shows Scaled to total 200 meta');

  // Row-level semantic checks if table rendered (primary rendering for this tool)
  if (rows.length >= 2) {
    t.assert(JSON.stringify(rows[0]) === JSON.stringify(['Metric', 'Value']), `header row Metric/Value: ${JSON.stringify(rows[0])}`);
    const flat = rows.map((r) => r.join(' = '));
    t.assert(flat.some((s) => /Simplified\s*=\s*2:3/.test(s)), `Simplified row is 2:3: ${JSON.stringify(rows)}`);
    t.assert(flat.some((s) => /a as % of total\s*=\s*40\.0%/.test(s)), `a% row is 40.0%: ${JSON.stringify(rows)}`);
    t.assert(flat.some((s) => /Scaled a\s*=\s*80/.test(s)), `Scaled a row is 80: ${JSON.stringify(rows)}`);
    t.assert(flat.some((s) => /Scaled b\s*=\s*120/.test(s)), `Scaled b row is 120: ${JSON.stringify(rows)}`);
    const scaledA = parseFloat((rows.find((r) => r[0] === 'Scaled a') || [])[1] || '');
    const scaledB = parseFloat((rows.find((r) => r[0] === 'Scaled b') || [])[1] || '');
    t.assert(Number.isFinite(scaledA) && Number.isFinite(scaledB) && Math.abs(scaledA + scaledB - SCALE) < 0.001, `scaled sum = target ${SCALE} (${scaledA}+${scaledB})`);
    t.assert(Math.abs(scaledA / scaledB - A / B) < 0.001, `scaled ratio preserves ${A}:${B} (${scaledA}:${scaledB})`);
  } else {
    t.note('no rows table found; relying on combined output asserts above');
  }

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after first calc${err1 ? ': ' + err1 : ''}`);

  // Second custom case proves recalculation (not stale/default):
  // 15 : 10, scaleTo 50 -> simplified 3:2, 60.0%, scaled 30:20
  t.assert(await fillField('a', 15), 'filled second a=15');
  t.assert(await fillField('b', 10), 'filled second b=10');
  t.assert(await fillField('scaleTo', 50), 'filled second scaleTo=50');
  const clicked2 = await clickPrimary();
  t.assert(!!clicked2, `clicked primary again: ${clicked2 || '(none)'}`);
  const second = await waitForExpected(['3:2', '60.0%', '30', '20'], 15000);
  const combined2 = `${second.output}\n${second.body}\n${JSON.stringify(second.rows)}`;
  t.note(`second rows=${JSON.stringify(second.rows)}`);
  t.note(`second output=${JSON.stringify(String(second.output).slice(0, 1200))}`);
  t.assert(combined2.includes('3:2'), 'second output contains simplified 3:2 (15:10)');
  t.assert(combined2.includes('60.0%'), 'second output contains 60.0%');
  t.assert(/Scaled to total 50/i.test(combined2), 'second output shows Scaled to total 50');
  if (second.rows.length >= 2) {
    const flat2 = second.rows.map((r) => r.join(' = '));
    t.assert(flat2.some((s) => /Simplified\s*=\s*3:2/.test(s)), `second Simplified row 3:2: ${JSON.stringify(second.rows)}`);
    t.assert(flat2.some((s) => /Scaled a\s*=\s*30/.test(s)), `second Scaled a 30: ${JSON.stringify(second.rows)}`);
    t.assert(flat2.some((s) => /Scaled b\s*=\s*20/.test(s)), `second Scaled b 20: ${JSON.stringify(second.rows)}`);
  }
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after second calc${err2 ? ': ' + err2 : ''}`);

  try {
    const hadDownload = await t.clickDownloadLink().catch(() => false);
    const saved = await t.saveDownloads().catch(() => []);
    if (hadDownload || saved.length) {
      t.note(`downloads=${JSON.stringify(saved)}`);
      t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
    } else {
      t.note('no download link (text/rows output tool)');
    }
  } catch (e) {
    t.note(`download check note: ${String(e).slice(0, 200)}`);
  }
  await t.screenshot().catch(() => {});
}
