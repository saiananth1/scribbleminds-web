export default async function run(t) {
  await t.goto();

  const h = ((await t.heading()) || '').trim();
  t.assert(/Browser Info/i.test(h), `heading is Browser Info: ${h}`);

  const runCount = await t.page.getByRole('button', { name: /Browser Info/ }).count();
  t.assert(runCount > 0, `primary Browser Info run button present (count=${runCount})`);

  // This tool has no text/file fields: its real input is the live browser env.
  // Custom realistic action: resize the window to a tablet-like viewport, then
  // click the primary button like a customer checking what the page reports.
  const before = await t.page.evaluate(() => ({
    vw: window.innerWidth,
    vh: window.innerHeight,
    ua: navigator.userAgent,
  }));
  t.note(`viewport before custom resize: ${before.vw}x${before.vh}`);

  await t.page.setViewportSize({ width: 1024, height: 768 });
  await t.page.waitForTimeout(300);

  const truth = await t.page.evaluate(() => ({
    ua: navigator.userAgent,
    platform: navigator.platform || '',
    language: navigator.language || '',
    cores: navigator.hardwareConcurrency,
    dpr: String(window.devicePixelRatio),
    screen: `${window.screen.width} × ${window.screen.height}`,
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    vw: window.innerWidth,
    vh: window.innerHeight,
  }));
  t.note(`truth after resize: viewport=${truth.viewport} screen=${truth.screen} ua=${truth.ua.slice(0, 120)}`);
  t.assert(truth.vw === 1024 && truth.vh === 768, `custom viewport 1024x768 applied (got ${truth.viewport})`);

  await t.clickButton('Browser Info');

  // Poll until output reflects OUR custom viewport + UA (waitSettled can
  // false-positive on the auto-run at the default 1280x900 size).
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    if (out.includes(truth.viewport) && out.includes(truth.ua)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output run1: ${out.slice(0, 800)}`);

  t.assert(out.length > 0, 'output non-empty after Browser Info click');
  t.assert(!/Enter input or click Try sample/i.test(out), 'placeholder replaced by real browser-info output');
  t.assert(out.includes('User agent'), 'output contains User agent row');
  t.assert(!!truth.ua && out.includes(truth.ua), `output contains exact userAgent: ${truth.ua.slice(0, 100)}`);
  t.assert(out.includes('Viewport'), 'output contains Viewport row');
  t.assert(out.includes(truth.viewport), `output contains custom viewport ${truth.viewport}`);
  t.assert(out.includes('Screen'), 'output contains Screen row');
  t.assert(out.includes(truth.screen), `output contains screen size ${truth.screen}`);
  if (truth.platform) t.assert(out.includes(truth.platform), `output contains platform ${truth.platform}`);
  if (truth.language) t.assert(out.includes(truth.language), `output contains language ${truth.language}`);
  t.assert(out.includes('Device pixel ratio'), 'output contains Device pixel ratio row');
  t.assert(out.includes(truth.dpr), `output contains devicePixelRatio ${truth.dpr}`);
  if (truth.cores != null) t.assert(out.includes(String(truth.cores)), `output contains hardwareConcurrency/cores ${truth.cores}`);
  t.assert(out.includes('Cookies enabled'), 'output contains Cookies enabled row');
  t.assert(out.includes('Online'), 'output contains Online row');
  t.assert(out.includes('WebGL'), 'output contains WebGL row');
  t.assert(out.includes('Cores'), 'output contains Cores row');

  const err1 = await t.errorText();
  t.assert(!err1, `no error after run1${err1 ? ': ' + err1 : ''}`);

  // Second custom action: resize again -> re-run must refresh the viewport row.
  await t.page.setViewportSize({ width: 800, height: 600 });
  await t.page.waitForTimeout(300);
  const truth2 = await t.page.evaluate(() => ({
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    vw: window.innerWidth,
    vh: window.innerHeight,
    ua: navigator.userAgent,
  }));
  t.assert(truth2.vw === 800 && truth2.vh === 600, `second custom viewport 800x600 applied (got ${truth2.viewport})`);

  await t.clickButton('Browser Info');

  let out2 = '';
  for (let i = 0; i < 40; i++) {
    out2 = await t.outputText();
    if (out2.includes(truth2.viewport) && out2.includes(truth2.ua)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output run2: ${out2.slice(0, 800)}`);
  t.assert(out2.includes(truth2.viewport), `second run contains refreshed viewport ${truth2.viewport}`);
  t.assert(!out2.includes('1024 × 768'), 'second run no longer shows stale 1024 × 768 viewport');
  t.assert(out2.includes(truth2.ua), 'second run still contains exact userAgent');

  const err2 = await t.errorText();
  t.assert(!err2, `no error after run2${err2 ? ': ' + err2 : ''}`);
}
