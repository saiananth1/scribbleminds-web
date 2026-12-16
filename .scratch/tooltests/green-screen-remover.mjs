import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/green screen remover/i.test(h), `heading mentions Green Screen Remover: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const keyLoc = t.page.locator('select[name="keyColor"]').first();
  t.assert(await keyLoc.count() > 0, 'keyColor select present (name=keyColor: green/blue/magenta)');
  const tolLoc = t.page.locator('input[name="tolerance"]').first();
  t.assert(await tolLoc.count() > 0, 'tolerance input present (name=tolerance)');
  const customLoc = t.page.locator('input[name="customColor"]').first();
  t.assert(await customLoc.count() > 0, 'customColor input present (name=customColor)');

  const btn = t.page.getByRole('button', { name: /Green Screen Remover/i });
  t.assert(await btn.count() > 0, 'primary Green Screen Remover run button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/key color|green/i.test(bodyText) && /tolerance/i.test(bodyText), 'page labels key color and tolerance controls');

  // PRIMARY real use case: customer's OWN green-screen photo, generated here.
  // 400x300 solid chroma green #00c83c (= tool's green key 0,200,60) backdrop
  // with a red-orange subject (#e83a1e) in the centre — like a presenter/product
  // shot against a green screen. Distinct from any built-in sample.
  const b64 = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 300;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00c83c'; ctx.fillRect(0, 0, 400, 300);
    // subject: rounded-ish red rectangle + circle in middle
    ctx.fillStyle = '#e83a1e';
    ctx.fillRect(150, 90, 100, 120);
    ctx.beginPath(); ctx.arc(200, 150, 32, 0, Math.PI * 2); ctx.fillStyle = '#f59e0b'; ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRESENTER', 200, 255);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  t.assert(b64 && b64.length > 500, `custom green-screen fixture generated (${b64 ? b64.length : 0} b64 chars)`);
  const fixturePath = path.join(t.fixtures, 'custom-green-qa.png');
  fs.writeFileSync(fixturePath, Buffer.from(b64, 'base64'));
  t.note(`wrote custom fixture: ${fixturePath} (${fs.statSync(fixturePath).size} bytes)`);

  await t.uploadFirst([fixturePath]);
  await t.page.waitForTimeout(400);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  t.note(`uploaded file name: ${uploadedName}`);
  t.assert(/custom-green-qa\.png/i.test(uploadedName), `custom file loaded into upload control: ${uploadedName}`);

  // Custom settings (not defaults): green key, tolerance 100 (default 80),
  // explicit custom key colour #00c83c matching our backdrop.
  await t.fill('keyColor', 'green');
  const keyVal = await keyLoc.inputValue().catch(() => '');
  t.assert(keyVal === 'green', `keyColor set to green (got "${keyVal}")`);

  await t.fill('tolerance', '100');
  const tolVal = await tolLoc.inputValue().catch(() => '');
  t.note(`tolerance after fill: ${tolVal}`);
  t.assert(tolVal === '100', `custom tolerance 100 set (got "${tolVal}")`);

  await t.fill('customColor', '#00c83c');
  const customVal = await customLoc.inputValue().catch(() => '');
  t.note(`customColor after fill: ${customVal}`);
  t.assert(customVal.toLowerCase() === '#00c83c', `customColor #00c83c set (got "${customVal}")`);

  await t.clickButton(/Green Screen Remover/i);

  // Poll until output reflects OUR custom input (custom-green-qa-keyed.png),
  // not placeholder/default output. NOTE: for image tools the meta line is in
  // [data-wb-meta] (sibling of [data-wb-output] preview stage) and the
  // download button text carries the filename — check both, like a customer sees.
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const metaText = meta ? (meta.textContent || '') : '';
      const anchors = [...document.querySelectorAll('a')];
      const hasResult = anchors.some((a) => /download/i.test(a.textContent || '') && /custom-green-qa-keyed\.png/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return /custom-green-qa-keyed\.png/i.test(metaText) && hasResult;
    }, null, { timeout: 30000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced download link for custom-green-qa-keyed.png after run');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const dl = [...document.querySelectorAll('a')].find((a) => /download/i.test(a.textContent || ''));
    return `${meta ? (meta.textContent || '') : ''} | ${dl ? (dl.textContent || '') : ''}`;
  }).catch(() => '');
  const harnessOut = await t.outputText().catch(() => '');
  t.note(`meta+downloadText: ${outText.slice(0, 300)} harnessOutputTextLen=${harnessOut.length}`);
  t.assert(/custom-green-qa-keyed\.png/i.test(outText), `output meta names custom-green-qa-keyed.png: ${outText.slice(0, 160)}`);
  t.assert(/400\s*×\s*300|400 x 300/i.test(outText), `output meta reports 400x300 dimensions: ${outText.slice(0, 160)}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/custom-green-qa-keyed\.png$/i.test(dl.name), `download filename is custom-green-qa-keyed.png: ${dl.name}`);

  // Semantic verification in-browser: background green corner must be
  // transparent (alpha ~0) in output but opaque green in original, while the
  // red subject centre must stay opaque red.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'green-screen-remover', dl.name);
  const outB64 = fs.readFileSync(dlPath).toString('base64');
  const origB64 = fs.readFileSync(fixturePath).toString('base64');
  const m = await t.page.evaluate(async ([origB64, outB64]) => {
    async function load(b64, mime) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: mime });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, data: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
    }
    const orig = await load(origB64, 'image/png');
    const out = await load(outB64, 'image/png');
    const px = (img, x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      origCorner: px(orig, 8, 8), outCorner: px(out, 8, 8),
      origCorner2: px(orig, 392, 292), outCorner2: px(out, 392, 292),
      origSubject: px(orig, 175, 120), outSubject: px(out, 175, 120),
      origCentre: px(orig, 200, 150), outCentre: px(out, 200, 150),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(m)}`);

  t.assert(m.outW === 400 && m.outH === 300 && m.origW === 400 && m.origH === 300,
    `dimensions preserved 400x300 (orig ${m.origW}x${m.origH}, out ${m.outW}x${m.outH})`);

  const [ocR, ocG, ocB, ocA] = m.origCorner;
  t.assert(ocG > 170 && ocR < 60 && ocB < 100 && ocA === 255,
    `original corner is opaque green (R=${ocR},G=${ocG},B=${ocB},A=${ocA}) - sanity of custom fixture`);

  const [cR, cG, cB, cA] = m.outCorner;
  t.assert(cA < 30, `green background corner keyed transparent: output alpha=${cA} (R=${cR},G=${cG},B=${cB})`);
  t.assert(m.outCorner2[3] < 30, `opposite green corner also transparent: alpha=${m.outCorner2[3]}`);

  const [sR, sG, sB, sA] = m.outSubject;
  t.assert(sA > 240, `red subject stays opaque: output alpha=${sA} (R=${sR},G=${sG},B=${sB})`);
  t.assert(sR > 180 && sG < 110 && sB < 110,
    `red subject colour preserved: R=${sR},G=${sG},B=${sB} (was #e83a1e)`);

  t.assert(m.outCentre[3] > 240, `amber centre subject stays opaque: alpha=${m.outCentre[3]}`);
}
