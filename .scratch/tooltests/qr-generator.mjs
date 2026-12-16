import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/QR Generator/i.test(heading), `heading is QR Generator: "${heading.trim()}"`);

  // Controls present
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `textarea[name=input] present (count=${textareaCount})`);

  const runBtnText = await t.page.locator('[data-wb-run]').first().textContent().catch(() => '');
  t.assert(/QR Generator/i.test(runBtnText || ''), `primary run button labelled QR Generator: "${(runBtnText || '').trim()}"`);

  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(sampleCount >= 1, 'Try sample button present');

  const getState = async () => t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    const links = [...document.querySelectorAll('a')].filter(a => /download/i.test(a.textContent || '')).map(a => a.textContent.trim());
    return {
      meta: meta ? (meta.textContent || '').trim() : '',
      metaHidden: meta ? meta.hidden : null,
      output: out ? (out.textContent || '') : '',
      links,
    };
  }).catch(() => ({ meta: '', output: '', links: [] }));

  const waitForPayload = async (payload, timeoutMs = 15000) => {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeoutMs) {
      last = await getState();
      if (last.meta.includes(payload) && last.output.includes('<svg')) return last;
      // early error surfacing
      const err = await t.errorText().catch(() => '');
      if (err) { last.error = err; return last; }
      await t.page.waitForTimeout(300);
    }
    return last;
  };

  // ---- PRIMARY real use case: custom realistic URL payload ----
  const payload1 = 'https://scribbleminds.example/menu/winter-lunch?table=12&ref=qrtest42winter';
  await t.fill('input', payload1);
  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1 === payload1, `custom payload1 entered in textarea: "${filled1.slice(0, 60)}"`);

  // Click primary action the way a customer would
  try {
    await t.clickButton(/QR Generator/);
  } catch {
    await t.page.locator('[data-wb-run]').first().click();
  }

  const state1 = await waitForPayload(payload1);
  t.note(`state1 meta: ${state1.meta.slice(0, 200)}`);
  t.assert(!!state1 && !state1.error, `no error after payload1 run${state1 && state1.error ? ': ' + state1.error : ''}`);
  t.assert(state1.meta.includes(payload1), 'output meta contains custom payload1 verbatim');
  t.assert(/Generated QR \(\d+×\d+, version \d+\)/.test(state1.meta), `meta reports Generated QR size/version: "${state1.meta}"`);
  t.assert(state1.output.includes('<svg'), 'output contains <svg (QR as SVG text)');

  const svg1 = state1.output;
  const rects1 = (svg1.match(/<rect /g) || []).length;
  const dimMatch1 = svg1.match(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  const w1 = dimMatch1 ? Number(dimMatch1[1]) : 0;
  const h1 = dimMatch1 ? Number(dimMatch1[2]) : 0;
  t.assert(rects1 > 100, `SVG1 rect count >100 (background + dark modules): ${rects1}`);
  t.assert(w1 > 0 && w1 === h1, `SVG1 square dimensions width=height=${w1}x${h1}`);
  // QR modules fit (size+quiet*2)*scale ; dimension should be divisible / plausible
  t.assert(w1 % 8 === 0, `SVG1 dimension divisible by scale 8: ${w1}`);

  const hasSvgLink1 = state1.links.some(l => /qr-code\.svg/i.test(l));
  t.assert(hasSvgLink1, `Download qr-code.svg link present: ${state1.links.join(' | ')}`);

  // ---- Download verification ----
  const clicked = await t.clickDownloadLink(/Download qr-code\.svg/);
  t.assert(clicked, 'clicked Download qr-code.svg link');
  await t.page.waitForTimeout(500);
  const saved1 = await t.saveDownloads();
  t.note(`saved1: ${JSON.stringify(saved1)}`);
  t.assert(saved1.length >= 1, `download captured (${saved1.length})`);
  const svgDl = saved1.find(d => /qr-code\.svg/i.test(d.name));
  t.assert(!!svgDl && svgDl.bytes > 500, `qr-code.svg download non-empty bytes=${svgDl ? svgDl.bytes : 0}`);

  // Verify downloaded file content semantically (SVG, not placeholder)
  try {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'qr-generator', 'qr-code.svg');
    const content = fs.existsSync(dlPath) ? fs.readFileSync(dlPath, 'utf8') : '';
    const rectsDl = (content.match(/<rect /g) || []).length;
    t.assert(content.startsWith('<svg'), `downloaded file starts with <svg (len=${content.length})`);
    t.assert(rectsDl === rects1, `downloaded SVG rect count matches displayed SVG (${rectsDl} vs ${rects1})`);
    t.assert(!content.includes('scribbleminds.example/offline-tools'), 'downloaded SVG is NOT the sample payload output');
  } catch (e) {
    t.assert(false, `download content check error: ${String(e).slice(0, 200)}`);
  }

  // ---- Second, different payload must yield a different matrix ----
  const payload2 = 'Table 42 guest Wi-Fi Harbor-Cafe-42 ask staff for code';
  await t.fill('input', payload2);
  try {
    await t.clickButton(/QR Generator/);
  } catch {
    await t.page.locator('[data-wb-run]').first().click();
  }
  const state2 = await waitForPayload(payload2);
  t.note(`state2 meta: ${state2.meta.slice(0, 200)}`);
  t.assert(state2.meta.includes(payload2), 'output meta contains custom payload2 verbatim');
  t.assert(state2.output.includes('<svg'), 'output2 contains <svg');
  t.assert(state2.output !== svg1, 'different payload yields different SVG output (not stale/placeholder)');
  const rects2 = (state2.output.match(/<rect /g) || []).length;
  t.assert(rects2 > 100, `SVG2 rect count >100: ${rects2}`);
  const dimMatch2 = state2.output.match(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  t.assert(!!dimMatch2 && dimMatch2[1] === dimMatch2[2], `SVG2 square dimensions: ${dimMatch2 ? dimMatch2[1] + 'x' + dimMatch2[2] : 'none'}`);

  // Rect positions differ between payloads (matrix check)
  const rectSet1 = new Set((svg1.match(/<rect x="\d+" y="\d+"/g) || []));
  const rectSet2 = new Set((state2.output.match(/<rect x="\d+" y="\d+"/g) || []));
  let diff = 0;
  for (const r of rectSet1) if (!rectSet2.has(r)) diff++;
  for (const r of rectSet2) if (!rectSet1.has(r)) diff++;
  t.assert(diff > 20, `QR matrices differ substantially between payloads (symmetric rect diff=${diff}, rects1=${rectSet1.size} rects2=${rectSet2.size})`);

  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no final tool error${errFinal ? ': ' + errFinal : ''}`);
}
