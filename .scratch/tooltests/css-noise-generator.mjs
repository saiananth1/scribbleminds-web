export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CSS Noise Generator/i.test(heading), `heading is CSS Noise Generator: "${heading.trim()}"`);

  const controls = await t.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const fields = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return {
      fields,
      labels,
      btns,
      opacityType: q('input[name="opacity"]')?.getAttribute('type') || '',
      frequencyType: q('input[name="frequency"]')?.getAttribute('type') || '',
      opacityValue: q('input[name="opacity"]')?.value || '',
      frequencyValue: q('input[name="frequency"]')?.value || '',
    };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls)}`);

  t.assert(controls.fields?.includes('opacity'), 'has opacity field');
  t.assert(controls.fields?.includes('frequency'), 'has frequency field');
  t.assert(controls.opacityType === 'number', `opacity is number input: ${controls.opacityType}`);
  t.assert(controls.frequencyType === 'number', `frequency is number input: ${controls.frequencyType}`);
  t.assert(controls.opacityValue === '0.35', `opacity default 0.35: ${controls.opacityValue}`);
  t.assert(controls.frequencyValue === '0.8', `frequency default 0.8: ${controls.frequencyValue}`);
  t.assert(controls.labels?.some((l) => /^opacity$/i.test(l)), 'Opacity label present');
  t.assert(controls.labels?.some((l) => /^frequency$/i.test(l)), 'Frequency label present');
  t.assert(controls.btns?.some((b) => /CSS Noise Generator/i.test(b)), 'primary "CSS Noise Generator" button present');

  async function pollOutput(needles, timeoutMs = 20000) {
    const started = Date.now();
    let out = '';
    while (Date.now() - started < timeoutMs) {
      out = await t.outputText().catch(() => '');
      if (!out) {
        out = await t.page.evaluate(() => document.querySelector('[data-wb-output]')?.textContent || '').catch(() => '');
      }
      // needles are case-sensitive substrings (URL-encoded SVG values are intentional)
      if (needles.every((n) => (out || '').includes(n))) return out || '';
      await t.page.waitForTimeout(400);
    }
    return out || '';
  }

  async function readVals() {
    return t.page.evaluate(() => ({
      opacity: document.querySelector('input[name="opacity"]')?.value || '',
      frequency: document.querySelector('input[name="frequency"]')?.value || '',
    })).catch(() => ({}));
  }

  // PRIMARY CUSTOM USE CASE 1: subtle fine grain for a landing-page hero overlay.
  // opacity 0.12 (default 0.35), frequency 1.7 (default 0.8) -> finer, fainter tile.
  // Expected output: .noise { background-image: url("data:image/svg+xml,...baseFrequency%3D'1.7'...opacity%3D'0.12'...") }
  //                  .noise::after { ... opacity: 0.12; pointer-events: none; }
  await t.fill('opacity', '0.12');
  await t.fill('frequency', '1.7');

  const vals1 = await readVals();
  t.note(`filled1: ${JSON.stringify(vals1)}`);
  t.assert(vals1.opacity === '0.12', `custom opacity entered: ${vals1.opacity}`);
  t.assert(vals1.frequency === '1.7', `custom frequency entered: ${vals1.frequency}`);

  await t.clickButton(/CSS Noise Generator/i);
  t.note('clicked primary CSS Noise Generator button (case 1)');

  // Poll specifically for OUR custom values, not placeholder/default output.
  const out1 = await pollOutput([
    '.noise',
    'data:image/svg+xml,',
    "baseFrequency%3D'1.7'",
    "opacity%3D'0.12'",
    'opacity: 0.12',
  ]);
  t.note(`output1: ${JSON.stringify((out1 || '').slice(0, 1000))}`);

  t.assert(out1.includes('.noise {'), 'output1 contains .noise { rule');
  t.assert(/\.noise::after\s*\{/.test(out1), 'output1 contains .noise::after rule');
  t.assert(out1.includes('data:image/svg+xml,'), 'output1 background is inline SVG data URI');
  t.assert(out1.includes("feTurbulence") || out1.includes('feTurbulence'.split('').join('')) || (() => {
    try { return decodeURIComponent(out1).includes('feTurbulence') && decodeURIComponent(out1).includes("baseFrequency='1.7'"); } catch { return false; }
  })(), 'output1 decoded SVG contains feTurbulence with baseFrequency=1.7');
  t.assert(out1.includes("baseFrequency%3D'1.7'"), "output1 encoded SVG has baseFrequency='1.7' (custom frequency)");
  t.assert(out1.includes("opacity%3D'0.12'"), "output1 encoded SVG rect has opacity='0.12' (custom opacity)");
  t.assert(/opacity:\s*0\.12;/.test(out1), 'output1 .noise::after has opacity: 0.12');
  t.assert(out1.includes('pointer-events: none'), 'output1 has pointer-events: none overlay');
  t.assert(!out1.includes('opacity: 0.35'), 'output1 is not default opacity 0.35');
  t.assert(!out1.includes("baseFrequency%3D'0.8'"), 'output1 is not default frequency 0.8');

  // Semantic decode check: the data URI must decode back to fractalNoise SVG.
  let decoded1 = '';
  try { decoded1 = decodeURIComponent(out1); } catch (e) { t.note(`decode1 failed: ${String(e).slice(0, 200)}`); }
  t.note(`decoded1 snippet: ${JSON.stringify(decoded1.slice(0, 400))}`);
  t.assert(decoded1.includes("type='fractalNoise'"), 'decoded1 SVG is fractalNoise');
  t.assert(decoded1.includes("baseFrequency='1.7'"), "decoded1 SVG baseFrequency='1.7'");
  t.assert(decoded1.includes("numOctaves='3'"), "decoded1 SVG numOctaves='3'");
  t.assert(decoded1.includes("stitchTiles='stitch'"), "decoded1 SVG stitchTiles='stitch'");

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after case 1${err1 ? ': ' + err1 : ''}`);

  // SECOND CUSTOM USE CASE 2: coarse, stronger grain (cloudy texture behind a poster headline).
  // opacity 0.65, frequency 0.45 -> output must switch entirely, no stale 0.12/1.7 values.
  await t.fill('opacity', '0.65');
  await t.fill('frequency', '0.45');

  const vals2 = await readVals();
  t.note(`filled2: ${JSON.stringify(vals2)}`);
  t.assert(vals2.opacity === '0.65', `second opacity entered: ${vals2.opacity}`);
  t.assert(vals2.frequency === '0.45', `second frequency entered: ${vals2.frequency}`);

  await t.clickButton(/CSS Noise Generator/i);
  t.note('clicked primary CSS Noise Generator button (case 2)');

  const out2 = await pollOutput([
    "baseFrequency%3D'0.45'",
    "opacity%3D'0.65'",
    'opacity: 0.65',
  ]);
  t.note(`output2: ${JSON.stringify((out2 || '').slice(0, 1000))}`);

  t.assert(out2.includes("baseFrequency%3D'0.45'"), "output2 encoded SVG has baseFrequency='0.45' (custom frequency)");
  t.assert(out2.includes("opacity%3D'0.65'"), "output2 encoded SVG rect has opacity='0.65' (custom opacity)");
  t.assert(/opacity:\s*0\.65;/.test(out2), 'output2 .noise::after has opacity: 0.65');
  t.assert(out2.includes('data:image/svg+xml,'), 'output2 background is inline SVG data URI');
  t.assert(!out2.includes('opacity: 0.12'), 'output2 no longer shows case-1 opacity 0.12 (values switched)');
  t.assert(!out2.includes("baseFrequency%3D'1.7'"), 'output2 no longer shows case-1 frequency 1.7 (values switched)');
  t.assert(!out2.includes('opacity: 0.35'), 'output2 is not default opacity 0.35');

  let decoded2 = '';
  try { decoded2 = decodeURIComponent(out2); } catch (e) { t.note(`decode2 failed: ${String(e).slice(0, 200)}`); }
  t.assert(decoded2.includes("baseFrequency='0.45'"), "decoded2 SVG baseFrequency='0.45'");
  t.assert(decoded2.includes("opacity='0.65'"), "decoded2 SVG rect opacity='0.65'");

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after case 2${err2 ? ': ' + err2 : ''}`);

  // Text/CSS tool: a download link is not expected; try like a customer might, but do not require it.
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  const dl = await t.saveDownloads().catch(() => []);
  if (dl.length) {
    t.note(`downloads: ${JSON.stringify(dl)}`);
    t.assert(dl.every((d) => d.bytes > 0), 'any captured downloads are non-empty');
  } else {
    t.note('no download link for this CSS-text output (output text verified above)');
  }

  await t.screenshot().catch(() => {});
}
