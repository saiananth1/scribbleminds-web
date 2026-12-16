import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const custom1 = 'https://example.com/scribble-qr-qa42/menu?ref=spring-promo';
  const custom2 = 'ScribbleQA table 12 wifi-guest-pass-98765';

  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/QR/i.test(heading || ''), `heading mentions QR: ${heading}`);

  const controlInfo = await t.page.evaluate(() => {
    const tas = [...document.querySelectorAll('textarea')].map((e) => ({ name: e.getAttribute('name'), id: e.id, placeholder: e.getAttribute('placeholder') }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 20);
    const links = [...document.querySelectorAll('a')].map((a) => (a.textContent || '').trim()).filter(Boolean).slice(0, 10);
    return { tas, buttons, links };
  });
  t.note(`controls: ${JSON.stringify(controlInfo)}`);
  t.assert(controlInfo.tas.length >= 1, `textarea control present (${controlInfo.tas.length})`);

  // Helper: extract SVG signature info from whatever the workbench renders.
  async function svgInfo() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const scope = out || document;
      const svgEl = scope.querySelector('svg');
      const text = out ? (out.textContent || '') : '';
      const bodyText = document.body ? document.body.innerText : '';
      let rectCount = 0;
      let width = null;
      let height = null;
      let sig = '';
      if (svgEl) {
        width = svgEl.getAttribute('width') || svgEl.getAttribute('viewBox') || '';
        height = svgEl.getAttribute('height') || '';
        const rects = [...svgEl.querySelectorAll('rect')];
        // first rect may be full-size background
        const dims = svgEl.viewBox && svgEl.viewBox.baseVal ? `${svgEl.viewBox.baseVal.width}x${svgEl.viewBox.baseVal.height}` : '';
        const dark = rects.filter((r) => {
          const w = r.getAttribute('width');
          const h = r.getAttribute('height');
          // background rect spans whole svg
          return !(dims && w === String(svgEl.viewBox.baseVal.width) && h === String(svgEl.viewBox.baseVal.height));
        });
        rectCount = dark.length;
        sig = dark.map((r) => `${r.getAttribute('x')},${r.getAttribute('y')}`).join('|');
        if (!sig) sig = rects.map((r) => `${r.getAttribute('x')},${r.getAttribute('y')},${r.getAttribute('width')}`).join('|');
      } else if (text.includes('<rect') || text.includes('<svg')) {
        const rectMatches = text.match(/<rect[^>]*>/g) || [];
        rectCount = Math.max(0, rectMatches.length - 1);
        const wh = text.match(/width="(\d+)"[^>]*height="(\d+)"/);
        if (wh) { width = wh[1]; height = wh[2]; }
        // signature = dark-module coordinates (skip first full-size background rect)
        sig = rectMatches.slice(1).map((r) => {
          const m = r.match(/x="([\d.]+)"[^>]*y="([\d.]+)"/);
          return m ? `${m[1]},${m[2]}` : r;
        }).join('|');
        if (!sig) sig = text.slice(0, 5000);
      }
      return { text, bodyText, rectCount, width, height, sig: (sig || '').slice(0, 8000), sigLen: (sig || '').length, hasSvgEl: !!svgEl };
    });
  }

  async function clickPrimary() {
    // Real customer clicks the primary action button (label = action).
    const clicked = await t.page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const b = btns.find((x) => /QR Code Generator/i.test(x.textContent || '')) || btns.find((x) => /generate/i.test(x.textContent || ''));
      if (b) { b.click(); return (b.textContent || '').trim(); }
      return '';
    });
    t.note(`primary button clicked: ${clicked || '(none found / live-run)'}`);
    if (!clicked) {
      try { await t.clickButton(/QR Code Generator/); } catch (e) { t.note(`clickButton fallback failed: ${String(e).slice(0, 120)}`); }
    }
    await t.page.waitForTimeout(400);
    return clicked;
  }

  async function pollForPayload(payload, prevSig) {
    let info = null;
    for (let i = 0; i < 40; i++) {
      info = await svgInfo();
      const hay = `${info.text}\n${info.bodyText}`;
      const hasPayload = hay.includes(payload);
      const sigChanged = !prevSig || info.sig !== prevSig;
      if (hasPayload && info.rectCount > 0 && sigChanged) return info;
      await t.page.waitForTimeout(500);
    }
    return info;
  }

  // ---- Primary custom payload ----
  try {
    await t.fill('input', custom1);
  } catch (e) {
    t.note(`fill(input) failed (${String(e).slice(0, 120)}), falling back to first textarea`);
    await t.fillFirstTextarea(custom1);
  }
  // Verify the field actually holds our value
  const fieldVal = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"], textarea');
    return ta ? ta.value : '';
  });
  t.note(`field value after fill: ${fieldVal}`);
  t.assert(fieldVal === custom1, 'textarea holds custom payload 1');

  await clickPrimary();
  const info1 = await pollForPayload(custom1, null);
  t.note(`after1 rects=${info1?.rectCount} w=${info1?.width} h=${info1?.height} svgEl=${info1?.hasSvgEl} textStart=${(info1?.text || '').slice(0, 300).replace(/\s+/g, ' ')}`);

  const hay1 = `${info1?.text || ''}\n${info1?.bodyText || ''}`;
  t.assert(hay1.includes(custom1), 'output reflects custom payload 1 verbatim (meta/payload)');
  t.assert(/QR/i.test(`${info1?.text || ''}\n${info1?.bodyText || ''}`), 'output mentions QR');
  t.assert(info1 && info1.rectCount > 100, `SVG dark-module rect count >100 (got ${info1?.rectCount})`);
  t.assert(info1 && String(info1.width) === String(info1.height) && Number(info1.width) > 0, `SVG square dimensions width=height>0 (${info1?.width}x${info1?.height})`);
  // dimensions hint like 33x33 / version in meta if present — note only, payload+rects above are core
  const dimsMatch = (info1?.text || '').match(/(\d+)\s*[×x]\s*(\d+)/);
  t.note(`meta dims: ${dimsMatch ? dimsMatch[0] : '(none in output text)'}`);

  // ---- Download the QR (customer would save the file) ----
  const svgBeforeDl = info1 ? { rects: info1.rectCount, w: info1.width, h: info1.height } : null;
  let saved = [];
  try {
    const dlClicked = await t.clickDownloadLink();
    t.note(`clickDownloadLink returned ${dlClicked}`);
    await t.page.waitForTimeout(1000);
    saved = await t.saveDownloads();
  } catch (e) {
    t.note(`download attempt error: ${String(e).slice(0, 200)}`);
  }
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `at least one download captured (${saved.map((s) => s.name).join(',') || 'none'})`);
  t.assert(saved.some((s) => s.bytes > 0), 'downloaded file(s) non-empty');

  //_inspect downloaded files on disk semantically
  let svgFileOk = false;
  let txtPayloadOk = false;
  let dlRectCount = 0;
  for (const s of saved) {
    try {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'qr', s.name);
      if (!fs.existsSync(p)) continue;
      const content = fs.readFileSync(p, 'utf8');
      const rects = (content.match(/<rect/g) || []).length;
      t.note(`file ${s.name}: bytes=${s.bytes} rects=${rects} head=${content.slice(0, 120).replace(/\s+/g, ' ')}`);
      if (content.trimStart().startsWith('<svg') && rects > 100) { svgFileOk = true; dlRectCount = Math.max(0, rects - 1); }
      if (content.trim() === custom1) txtPayloadOk = true;
    } catch (e) { t.note(`read ${s.name} failed: ${String(e).slice(0, 120)}`); }
  }
  // SVG download OR txt payload download both prove payload encoding; require one + on-screen SVG above
  t.assert(svgFileOk || txtPayloadOk, `downloaded file semantically correct (svgWithRects=${svgFileOk} rects=${dlRectCount}, txtExactPayload=${txtPayloadOk})`);
  if (svgFileOk && svgBeforeDl) {
    t.assert(dlRectCount === svgBeforeDl.rects || Math.abs(dlRectCount - svgBeforeDl.rects) <= 1, `downloaded SVG rect count matches on-screen (${dlRectCount} vs ${svgBeforeDl.rects})`);
  }

  // ---- Second, different payload must yield a different matrix ----
  try {
    await t.fill('input', custom2);
  } catch (e) {
    await t.fillFirstTextarea(custom2);
  }
  const fieldVal2 = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"], textarea');
    return ta ? ta.value : '';
  });
  t.assert(fieldVal2 === custom2, 'textarea holds custom payload 2');
  await clickPrimary();
  const info2 = await pollForPayload(custom2, info1?.sig);
  t.note(`after2 rects=${info2?.rectCount} w=${info2?.width} h=${info2?.height} sigLen=${info2?.sigLen}`);
  const hay2 = `${info2?.text || ''}\n${info2?.bodyText || ''}`;
  t.assert(hay2.includes(custom2), 'output reflects custom payload 2 verbatim');
  t.assert(info2 && info2.rectCount > 50, `second QR SVG rect count >50 (got ${info2?.rectCount})`);
  t.assert(info1 && info2 && info1.sig && info2.sig && info1.sig !== info2.sig, 'different payloads yield different QR matrices (SVG rect signatures differ)');
  t.assert(info2 && info2.width && String(info2.width) === String(info2.height), `second SVG square (${info2?.width}x${info2?.height})`);
}
