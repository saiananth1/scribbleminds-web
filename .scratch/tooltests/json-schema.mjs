import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(!!h && /JSON Schema/i.test(h), `heading contains JSON Schema (got: ${h})`);

  const taCount = await t.page.locator('textarea').count().catch(() => 0);
  t.assert(taCount >= 1, `at least one textarea input present (count=${taCount})`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/JSON Schema/i.test(body1), 'page body mentions JSON Schema');
  // Primary action button should exist
  const btnCount = await t.page.getByRole('button', { name: /JSON Schema/i }).count().catch(() => 0);
  t.note(`JSON Schema button count=${btnCount}`);
  t.assert(btnCount >= 1, 'primary "JSON Schema" action button present');

  // Custom realistic input with distinctive markers/types
  const customObj = {
    customerQuantz: 'Acme Widgets QX-987',
    vipTierQuantz: 3,
    balanceQuantz: 12.5,
    activeFlagQuantz: true,
    tagsQuantz: ['alpha-quantz', 'beta-quantz'],
    addressQuantz: { cityQuantz: 'Portland', zipCodeQuantz: 97205, nicknameQuantz: null },
  };
  const customJson = JSON.stringify(customObj, null, 2);

  // Fill by name first, fallback to first textarea
  try {
    await t.fill('input', customJson);
  } catch (e) {
    t.note(`fill by name failed (${e.message?.slice(0,120)}), trying first textarea`);
    await t.fillFirstTextarea(customJson);
  }

  // Verify textarea actually holds our custom input before running
  const taVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(taVal.includes('customerQuantz'), 'textarea contains custom customerQuantz input before run');
  t.assert(taVal.includes('vipTierQuantz'), 'textarea contains custom vipTierQuantz input before run');

  // Click primary action like a customer
  let clicked = false;
  try {
    await t.clickButton(/JSON Schema/);
    clicked = true;
  } catch (e) {
    t.note(`clickButton(JSON Schema) failed: ${e.message?.slice(0,200)}`);
    // Try exact string
    try { await t.clickButton('JSON Schema'); clicked = true; } catch (e2) { t.note(`clickButton exact also failed: ${e2.message?.slice(0,200)}`); }
  }
  t.assert(clicked, 'clicked primary JSON Schema action button');
  await t.page.waitForTimeout(800);

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder/sample)
  let out = '';
  let lastErr = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText().catch(() => '');
    if (!out) {
      // fallback: any <pre> / code / output region text
      out = await t.page.evaluate(() => {
        const els = [...document.querySelectorAll('[data-wb-output], pre, code, output, [data-output], textarea[readonly]')];
        return els.map(e => e.textContent || '').join('\n');
      }).catch(() => '');
    }
    lastErr = await t.errorText().catch(() => '');
    if (out && out.includes('customerQuantz')) break;
    if (lastErr && i > 5 && out) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 1200)=${(out || '').slice(0, 1200)}`);
  t.note(`errorText=${lastErr || ''}`);
  t.assert(!(await t.errorText()) || out.includes('customerQuantz'), 'no blocking tool error before/independent of output');

  t.assert(!!out && out.trim().length > 20, 'output is non-empty');
  t.assert(out.includes('customerQuantz'), 'output schema includes property customerQuantz (from custom input)');
  t.assert(out.includes('vipTierQuantz'), 'output schema includes property vipTierQuantz');
  t.assert(out.includes('balanceQuantz'), 'output schema includes property balanceQuantz');
  t.assert(out.includes('addressQuantz'), 'output schema includes nested addressQuantz');
  t.assert(out.includes('zipCodeQuantz'), 'output schema includes nested zipCodeQuantz');

  // Semantic type checks (tolerant of formatting / rendering in pre or JSON text)
  const hasTypeFor = (prop, type) => {
    const re = new RegExp(`"${prop}"\\s*:\\s*\\{[^}]*?"type"\\s*:\\s*"${type}"`, 's');
    return re.test(out);
  };
  t.assert(/2020-12/.test(out), 'output schema references draft 2020-12 ($schema)');
  t.assert(hasTypeFor('customerQuantz', 'string'), 'customerQuantz inferred as string');
  t.assert(hasTypeFor('vipTierQuantz', 'integer'), 'vipTierQuantz inferred as integer');
  t.assert(hasTypeFor('balanceQuantz', 'number') || hasTypeFor('balanceQuantz', 'integer'), 'balanceQuantz inferred as number/integer (12.5 should be number)');
  t.assert(hasTypeFor('balanceQuantz', 'number'), 'balanceQuantz (12.5) inferred specifically as number');
  t.assert(hasTypeFor('activeFlagQuantz', 'boolean'), 'activeFlagQuantz inferred as boolean');
  t.assert(/"type"\s*:\s*"array"/.test(out), 'tagsQuantz inferred as array');
  t.assert(/"minItems"\s*:\s*2/.test(out), 'array minItems=2 inferred from 2 tags');
  t.assert(hasTypeFor('zipCodeQuantz', 'integer'), 'zipCodeQuantz inferred as integer');
  t.assert(/"type"\s*:\s*"object"/.test(out), 'top-level/nested object type inferred');
  // Ensure sample values did NOT leak (we did not use sample; sample has site/tools, not portland etc.)
  // Output should NOT be sample placeholder if it were only sample: it must be our custom (already checked distinctive props)
  t.assert(out.includes('cityQuantz'), 'output includes cityQuantz nested property');

  // Try download like a customer if a download link exists; verify content if captured
  let saved = [];
  try {
    const clickedDl1 = await t.clickDownloadLink(/schema/i).catch(() => false);
    if (!clickedDl1) {
      await t.clickDownloadLink().catch(() => false);
    }
    await t.page.waitForTimeout(800);
    saved = await t.saveDownloads();
    t.note(`downloads=${JSON.stringify(saved)}`);
  } catch (e) {
    t.note(`download attempt error: ${e.message?.slice(0,200)}`);
  }
  if (saved && saved.length > 0) {
    t.assert(saved.every(d => d.bytes > 0), 'downloaded file(s) non-empty');
    // Verify downloaded schema.json content semantically if readable
    for (const d of saved) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'json-schema', d.name);
      try {
        if (fs.existsSync(p)) {
          const txt = fs.readFileSync(p, 'utf8');
          t.note(`download ${d.name} first400=${txt.slice(0,400)}`);
          t.assert(txt.includes('customerQuantz'), `downloaded ${d.name} contains customerQuantz`);
          t.assert(d.name.toLowerCase().includes('schema') || txt.includes('2020-12'), 'downloaded file looks like schema.json with 2020-12');
        }
      } catch (e) {
        t.note(`read download failed: ${e.message?.slice(0,200)}`);
      }
    }
  } else {
    t.note('no download captured via link (output-text verification is primary for this text tool)');
  }

  await t.screenshot().catch(() => {});
}
