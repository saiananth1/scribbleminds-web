export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/query string builder/i.test(h), `heading mentions Query String Builder: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Query String Builder/i }).count();
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount > 0, `primary "Query String Builder" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err) break;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case with OWN realistic key=value lines (not Try sample).
  // Spaces -> '+', '&' in a value -> %26, ':' -> %3A via URLSearchParams.
  const custom = [
    'search=hello world & coffee',
    'page=2',
    'sort=price desc',
    'category=home & kitchen',
    'tag=new arrivals:2026',
  ].join('\n');
  const expected = new URLSearchParams(custom.split('\n').map((l) => {
    const eq = l.indexOf('=');
    return eq >= 0 ? [l.slice(0, eq).trim(), l.slice(eq + 1).trim()] : [l, ''];
  })).toString();
  t.note(`expected: ${expected}`);
  // sanity-check the independently hard-coded expectation too
  t.assert(expected === 'search=hello+world+%26+coffee&page=2&sort=price+desc&category=home+%26+kitchen&tag=new+arrivals%3A2026', 'computed expected encoding matches hard-coded URLSearchParams form');

  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Query String Builder/);
  let out1 = await waitForIncludes(expected, 20000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after Query String Builder');
  t.assert(out1.includes(expected), `output contains exactly encoded query string: ${expected}`);
  t.assert(out1.includes('search=hello+world+%26+coffee'), 'encodes spaces as + and & in value as %26');
  t.assert(out1.includes('page=2'), 'preserves simple page=2 pair');
  t.assert(out1.includes('sort=price+desc'), 'encodes sort value space as +');
  t.assert(out1.includes('tag=new+arrivals%3A2026'), 'encodes colon in value as %3A');
  t.assert(!out1.includes('hello world & coffee'), 'raw unencoded custom value not present in output');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after primary build${err1 ? ': ' + err1 : ''}`);

  // 2) Value containing '=' and '?' — split must be on first '=' only, rest encoded.
  const custom2 = 'redirect=/checkout?next=/home&coupon=SAVE 10\ndebug=true';
  const expected2 = 'redirect=%2Fcheckout%3Fnext%3D%2Fhome%26coupon%3DSAVE+10&debug=true';
  t.note(`expected2: ${expected2}`);
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Query String Builder/);
  let out2 = await waitForIncludes(expected2, 20000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ')}`);
  t.assert(out2.includes(expected2), `second build encodes '='/'?'/'&' inside value correctly: ${expected2}`);
  t.assert(out2.includes('debug=true'), 'second build preserves debug=true');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after second build${err2 ? ': ' + err2 : ''}`);
}
