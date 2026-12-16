export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/SVG Inspector/i.test(h), `heading mentions SVG Inspector: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count().catch(() => 0);
  const anyTextarea = await t.page.locator('textarea').count().catch(() => 0);
  t.note(`textarea[name=input]=${textareaCount} anyTextarea=${anyTextarea}`);
  t.assert(textareaCount > 0 || anyTextarea > 0, `input textarea present (name-input=${textareaCount} any=${anyTextarea})`);

  // Primary button is labelled with the tool action name.
  let btnCount = 0;
  try { btnCount = await t.page.getByRole('button', { name: /SVG Inspector/i }).count(); } catch {}
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount > 0, `primary SVG Inspector button present (count=${btnCount})`);

  const sampleBtn = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample button count=${sampleBtn}`);

  // PRIMARY real use case: custom realistic SVG (deliberately different from built-in sample
  // which is 120x80 viewBox 0 0 120 80 fill #2251ff). Custom: 640x480 banner with ids,
  // two fills, <title>, and an external https image ref to exercise the safety row.
  const customSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><title>Quarterly revenue banner</title><rect id="hero-banner" width="640" height="480" fill="#112233"/><circle id="logo-mark" cx="320" cy="240" r="80" fill="#ff6600"/><image id="ext-photo" href="https://cdn.example.com/banner.png" x="10" y="10" width="100" height="60"/></svg>`;
  const expectedBytes = new TextEncoder().encode(customSvg).length;
  t.note(`customSvg bytes=${expectedBytes}`);
  t.note(`customSvg=${customSvg.slice(0, 220)}`);

  try {
    await t.fill('input', customSvg);
  } catch (e) {
    t.note(`fill('input') failed: ${String(e).slice(0, 200)}; falling back to fillFirstTextarea`);
    await t.fillFirstTextarea(customSvg);
  }
  let inputVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  if (inputVal !== customSvg) {
    t.note(`textarea mismatch after fill('input'), retrying fillFirstTextarea`);
    await t.fillFirstTextarea(customSvg);
    inputVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  }
  t.assert(inputVal === customSvg, `textarea filled with custom SVG (${inputVal.length} chars)`);

  await t.clickButton(/SVG Inspector/i);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder).
  const getOut = async () => {
    let o = '';
    try { o = (await t.outputText()) || ''; } catch {}
    if (!o) {
      o = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    if (!o) {
      // Fallback: whole workbench panel text (rows may render outside [data-wb-output] in some builds)
      o = ((await t.page.evaluate(() => document.body.innerText || '').catch(() => '')) || '').trim();
    }
    return o;
  };

  let output = '';
  for (let i = 0; i < 50; i++) {
    await t.page.waitForTimeout(300);
    output = await getOut();
    if (output.includes('0 0 640 480') && output.includes('hero-banner')) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`poll error: ${errNow}`); break; }
  }
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `inspect no error${err ? ': ' + err : ''}`);
  t.note(`output: ${output.slice(0, 600).replace(/\s+/g, ' | ')}`);

  // Semantic assertions on the inspection report for our custom SVG.
  t.assert(output.includes('0 0 640 480'), 'output contains custom viewBox 0 0 640 480');
  t.assert(output.includes('640'), 'output contains custom width 640');
  // height 480 appears in meta/viewBox too; assert the row label path exists via viewBox check above.
  t.assert(output.includes('hero-banner'), 'output lists custom id hero-banner');
  t.assert(output.includes('logo-mark'), 'output lists custom id logo-mark');
  t.assert(output.includes('ext-photo'), 'output lists custom id ext-photo');
  t.assert(output.includes('#112233'), 'output lists custom fill #112233');
  t.assert(output.includes('#ff6600'), 'output lists custom fill #ff6600');
  t.assert(output.includes('http://www.w3.org/2000/svg'), 'output shows xmlns');
  t.assert(/Has <title>\s*yes/i.test(output) || output.includes('Quarterly'), 'output reports Has <title> yes (or title text)');
  t.assert(/external refs/i.test(output) && /yes/i.test(output), 'output flags external refs yes for https href');
  // Meta line ("viewBox ... · N bytes") may render outside [data-wb-output]; check full page text too.
  const bodyText = ((await t.page.evaluate(() => document.body.innerText || '').catch(() => '')) || '');
  t.note(`body contains bytes line: ${bodyText.includes(`${expectedBytes} bytes`)}`);
  const combined = output + '\n' + bodyText;
  t.assert(combined.includes(`${expectedBytes} bytes`) || combined.includes(String(expectedBytes)), `output meta reports ${expectedBytes} bytes`);
  t.assert(!output.includes('0 0 120 80'), 'output is not the built-in sample (no 0 0 120 80)');

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no final error shown${finalErr ? ': ' + finalErr : ''}`);
}
