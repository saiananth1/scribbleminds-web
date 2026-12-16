export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/css\s+blob\s+generator/i.test(h || ''), `heading is CSS Blob Generator (got "${h}")`);

  // Verify controls exist with defaults before changing them
  const controls = await t.page.evaluate(() => {
    const get = (name) => {
      const el = document.querySelector(`[name="${name}"]`);
      return el ? { found: true, type: el.type || el.tagName, value: el.value } : { found: false };
    };
    return { color: get('color'), size: get('size'), seed: get('seed') };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.color.found, 'color control present');
  t.assert(controls.size.found, 'size control present');
  t.assert(controls.seed.found, 'seed control present');
  t.assert(String(controls.size.value) === '220', `size defaults to 220 (got ${controls.size.value})`);
  t.assert(String(controls.seed.value) === '7', `seed defaults to 7 (got ${controls.seed.value})`);

  // Custom realistic input: a 317px coral blob, seed 42
  const SIZE = 317;
  const SEED = 42;
  const COLOR = '#ff5500';
  await t.fill('color', COLOR);
  await t.fill('size', SIZE);
  await t.fill('seed', SEED);

  // Run the way a customer would (primary action button)
  try {
    await t.clickButton(/CSS Blob Generator/i);
  } catch (e) {
    t.note(`primary button click via getByRole failed, live-run may suffice: ${String(e).slice(0, 200)}`);
  }

  // Poll until output reflects OUR custom input (avoid false-positive on default 220px output)
  const expectedBlob = '36% 44% 61% 32% / 45% 66% 59% 53%';
  let out = '';
  let pageText = '';
  // Expected blob computed independently from the documented algorithm:
  // s = seed*2654435761 mod 2^32; iterate s=(s*1664525+1013904223)>>>0; pct=round(30+rand*40), 8 values
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await t.outputText().catch(() => '');
    pageText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${out}\n${pageText}`;
    if (combined.includes(`${SIZE}px`) && combined.includes(expectedBlob)) break;
    // also break on error so we can report it
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error seen: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText: ${out.slice(0, 500)}`);
  const combined = `${out}\n${pageText}`;
  t.assert(combined.includes('.blob'), 'output contains .blob selector');
  t.assert(combined.includes(`width: ${SIZE}px`), `output width is custom ${SIZE}px`);
  t.assert(combined.includes(`height: ${SIZE}px`), `output height is custom ${SIZE}px`);
  t.assert(combined.includes('border-radius:'), 'output contains border-radius declaration');
  t.assert(combined.includes(expectedBlob), `output border-radius matches expected seed-${SEED} blob: ${expectedBlob}`);
  t.assert(!combined.includes('width: 220px') || combined.includes(`width: ${SIZE}px`), 'output is not stale default 220px blob');
  t.assert(new RegExp(`seed\\s*${SEED}`, 'i').test(combined) || combined.includes(expectedBlob), 'output/meta reflects custom seed 42');

  // Semantic parse: 8 percentages in the border-radius, each 30-70
  const m = combined.match(/border-radius:\s*([^;}\n]+)/);
  t.assert(!!m, 'border-radius value parseable');
  if (m) {
    const pcts = [...m[1].matchAll(/(\d+)%/g)].map((x) => Number(x[1]));
    t.note(`border-radius pcts: ${pcts.join(',')}`);
    t.assert(pcts.length === 8, `border-radius has 8 percentages (got ${pcts.length})`);
    t.assert(pcts.every((p) => p >= 30 && p <= 70), `all percentages in 30-70 range (got ${pcts.join(',')})`);
    t.assert(pcts.join('% ') + '%' === expectedBlob.replace(' / ', '% ') || m[1].includes(expectedBlob), 'parsed percentages equal expected sequence');
  }

  // Error check
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown (err="${err}")`);

  await t.screenshot().catch(() => {});
}
