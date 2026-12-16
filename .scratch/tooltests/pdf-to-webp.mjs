export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/PDF\s*To\s*WebP/i.test(h), `heading is PDF To WebP: ${h}`);

  const diag = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input,textarea,select')].map((el) => ({
      tag: el.tagName, type: el.getAttribute('type'), name: el.getAttribute('name'),
      id: el.id, placeholder: el.getAttribute('placeholder'), value: el.value,
      aria: el.getAttribute('aria-label'),
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { inputs, buttons, text: (document.body.innerText || '').slice(0, 800) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`diag=${JSON.stringify(diag).slice(0, 1800)}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // PRIMARY real use case with OWN input: upload the 2-page fixture and
  // deliberately set maxPages=1 (default 10) + scale=2 (default 1.5).
  // Default would exceed 1 page => ZIP bundle; our custom 1 must yield a
  // single sample-page-01.webp instead.
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);

  let filledMax = false, filledScale = false;
  try { await t.fill('maxPages', '1'); filledMax = true; } catch (e) { t.note(`fill maxPages by name failed: ${e.message}`); }
  if (!filledMax) {
    const loc = t.page.locator('input[name="maxPages"]').first();
    if (await loc.count()) { await loc.fill('1'); filledMax = true; }
  }
  try { await t.fill('scale', '2'); filledScale = true; } catch (e) { t.note(`fill scale by name failed: ${e.message}`); }
  if (!filledScale) {
    const loc = t.page.locator('input[name="scale"]').first();
    if (await loc.count()) { await loc.fill('2'); filledScale = true; }
  }
  const vals = await t.page.evaluate(() => {
    const g = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? el.value : null; };
    return { maxPages: g('maxPages'), scale: g('scale') };
  }).catch(() => ({}));
  t.note(`field values after fill: ${JSON.stringify(vals)} filledMax=${filledMax} filledScale=${filledScale}`);
  t.assert(String(vals.maxPages) === '1', `custom maxPages=1 applied (got ${vals.maxPages})`);
  t.assert(String(vals.scale) === '2', `custom scale=2 applied (got ${vals.scale})`);

  // Run the tool the way a customer would.
  let clicked = false;
  try { await t.clickButton(/PDF To WebP/i); clicked = true; }
  catch (e) { t.note(`click PDF To WebP failed: ${e.message}`); }
  if (!clicked) {
    // fallback: first primary-looking submit button
    try { await t.clickButton(/Convert|Render|Create|Download/i); clicked = true; } catch (e) { t.note(`fallback click failed: ${e.message}`); }
  }
  t.assert(clicked, 'primary action button clicked');

  // Poll until output reflects OUR custom input (not any placeholder/default).
  let settledOut = '', settledErr = '', hasDownload = false, bodyText = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    settledErr = await t.errorText();
    if (settledErr) break;
    settledOut = await t.outputText();
    hasDownload = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (/sample-page-01\.webp/i.test(bodyText) || /Rendered page 1 to WebP/i.test(bodyText) || /Rendered page 1/i.test(settledOut)) break;
    if (hasDownload && /page-01/i.test(bodyText)) break;
    await t.page.waitForTimeout(600);
  }
  const combinedOut = `${settledOut}\n${bodyText}`;
  t.note(`settledOut=${JSON.stringify(settledOut).slice(0, 500)} err=${JSON.stringify(settledErr)} hasDownload=${hasDownload} bodyHasPage01=${/sample-page-01\.webp/i.test(bodyText)} bodyHasRendered=${/Rendered page 1/i.test(bodyText)}`);
  t.assert(!settledErr, `no tool error (got: ${settledErr || 'none'})`);
  t.assert(/Rendered page 1 to WebP/i.test(combinedOut) || /sample-page-01\.webp/i.test(combinedOut), `output reflects custom maxPages=1 (settledOut="${settledOut.slice(0, 120)}" bodyPage01=${/sample-page-01\.webp/i.test(bodyText)})`);
  t.assert(hasDownload, 'download link present for result');

  const clickedDl = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clickedDl}`);
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `at least one download captured (${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty bytes=${d.bytes} name=${d.name}`);
    t.assert(/\.webp$/i.test(d.name), `download is .webp file: ${d.name}`);
    t.assert(/page-01/i.test(d.name), `download is page-01 (custom maxPages=1): ${d.name}`);
    t.assert(!/\.zip$/i.test(d.name), `download is not default ZIP bundle: ${d.name}`);
    t.assert(d.magic === 'webp', `download magic is webp/RIFF-WEBP (got ${d.magic})`);
  }

  // Browser codec check for honest BLOCKED: if webp encoding unsupported, tool errors.
  const webpSupport = await t.page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 4;
    const url = c.toDataURL('image/webp');
    return url.startsWith('data:image/webp');
  }).catch(() => false);
  t.note(`browser webp canvas support=${webpSupport}`);
  if (!webpSupport && (!saved.length || saved[0].magic !== 'webp')) {
    t.blocked('browser codec missing: canvas image/webp encoding unsupported in this browser');
  }
}
