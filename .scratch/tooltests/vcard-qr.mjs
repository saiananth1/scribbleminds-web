import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const page = t.page;
  const NAME1 = 'Elena Rossi';
  const NAME2 = 'Marcus Chen';
  const PHONE = '+39-555-0147';
  const EMAIL = 'elena@northwind.co';
  const ORG = 'Northwind';

  async function getState() {
    return page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? (out.textContent || '') : '';
      let svgText = '';
      const m = outText.match(/<svg[\s\S]*?<\/svg>/);
      if (m) svgText = m[0];
      else {
        const svgEl = out ? out.querySelector('svg') : null;
        if (svgEl) svgText = svgEl.outerHTML;
      }
      const wm = svgText.match(/<svg[^>]*\bwidth="(\d+)"/) || svgText.match(/width="(\d+)"/);
      const hm = svgText.match(/<svg[^>]*\bheight="(\d+)"/);
      const svgEl = out ? out.querySelector('svg') : null;
      const links = [...document.querySelectorAll('a')]
        .filter((a) => /download/i.test(a.textContent || '') || a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))
        .map((a) => ({ text: (a.textContent || '').trim().slice(0, 160), download: a.getAttribute('download'), hrefHead: (a.getAttribute('href') || '').slice(0, 30) }));
      const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120));
      return {
        outText,
        bodyText: document.body ? document.body.innerText || '' : '',
        svgText,
        svgLen: svgText.length,
        rectCount: (svgText.match(/<rect/g) || []).length,
        rectDom: svgEl ? svgEl.querySelectorAll('rect').length : 0,
        width: wm ? wm[1] : (svgEl ? svgEl.getAttribute('width') : null),
        height: hm ? hm[1] : (svgEl ? svgEl.getAttribute('height') : null),
        links,
        buttons,
      };
    }).catch((e) => ({ outText: '', bodyText: '', svgText: '', svgLen: 0, rectCount: 0, rectDom: 0, width: null, height: null, links: [], buttons: [], evalError: String(e) }));
  }

  async function pollFor(needle, timeoutMs = 20000) {
    const started = Date.now();
    let s = await getState();
    while (Date.now() - started < timeoutMs) {
      s = await getState();
      const hay = s.outText + '\n' + s.bodyText;
      if (hay.includes(needle)) return s;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`poll saw error: ${err}`); break; }
      await page.waitForTimeout(500);
    }
    return s;
  }

  async function tryClickPrimary() {
    const s = await getState();
    t.note(`buttons: ${JSON.stringify(s.buttons.slice(0, 20))}`);
    // Primary action for this tool is its title/action text; avoid "Try sample"
    const clicked = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const b = btns.find((x) => /contact qr|vcard|generate|create qr/i.test(x.textContent || '') && !/try sample/i.test(x.textContent || ''));
      if (b) { b.click(); return (b.textContent || '').trim(); }
      return null;
    }).catch(() => null);
    t.note(`primary button clicked: ${clicked}`);
    if (clicked) await page.waitForTimeout(600);
    return clicked;
  }

  await t.goto();
  await page.waitForTimeout(800);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /contact qr|vcard/i.test(h), `heading mentions Contact QR/vCard: ${h}`);

  const fields = await page.evaluate(() => [...document.querySelectorAll('input[name], textarea[name], select[name]')].map((e) => e.getAttribute('name')));
  t.note(`fields: ${JSON.stringify(fields)}`);
  t.assert(fields.includes('name'), 'field name present');
  t.assert(fields.includes('phone'), 'field phone present');
  t.assert(fields.includes('email'), 'field email present');
  t.assert(fields.includes('org'), 'field org present');

  // Custom realistic contact (distinct from sample Ada Lovelace)
  await t.fill('name', NAME1);
  await t.fill('phone', PHONE);
  await t.fill('email', EMAIL);
  await t.fill('org', ORG);
  await page.waitForTimeout(400);
  await tryClickPrimary();

  let s1 = await pollFor(NAME1, 20000);
  let hay1 = (s1.outText || '') + '\n' + (s1.bodyText || '');
  t.note(`after custom fill outText head: ${(s1.outText || '').slice(0, 600)}`);
  t.note(`svgLen1=${s1.svgLen} rects=${s1.rectCount}/${s1.rectDom} width=${s1.width} links=${JSON.stringify(s1.links)}`);
  t.assert(hay1.includes(NAME1), `output reflects custom name ${NAME1}`);
  t.assert(hay1.includes(EMAIL), `output reflects custom email ${EMAIL}`);
  t.assert(hay1.includes(PHONE), `output reflects custom phone ${PHONE}`);
  t.assert(hay1.includes(ORG), `output reflects custom org ${ORG}`);
  t.assert(/BEGIN:VCARD|FN:/.test(hay1), 'output meta/payload contains VCARD/FN markers');

  // SVG structure / dimensions vs meta size (NxN)
  const sizeMatch = (s1.outText || '').match(/(\d+)\s*×\s*(\d+)/) || (s1.bodyText || '').match(/(\d+)\s*×\s*(\d+)/);
  const qrSize = sizeMatch ? Number(sizeMatch[1]) : null;
  t.note(`meta QR size: ${qrSize}`);
  const expectedDim = qrSize ? String((qrSize + 8) * 8) : null;
  t.assert(s1.svgLen > 500, `SVG markup present len=${s1.svgLen}`);
  t.assert(s1.rectCount > 100 || s1.rectDom > 100, `SVG rect count >100 text=${s1.rectCount} dom=${s1.rectDom}`);
  if (expectedDim) {
    t.assert(String(s1.width) === expectedDim && String(s1.height) === expectedDim, `SVG dimensions ${s1.width}x${s1.height} == expected ${expectedDim} for ${qrSize}x${qrSize} QR + quiet zone`);
  } else {
    t.note('no meta size parsed; width check skipped');
  }
  t.assert(s1.rectCount === s1.rectDom || s1.rectCount > 100, 'rect count consistent (text vs DOM)');

  // Downloads: try specific txt/svg links, then generic download link
  t.note(`links before download: ${JSON.stringify(s1.links)}`);
  let dlClicked = false;
  // Try txt payload link if present by accessible name
  for (const pat of [/contact-qr\.txt/i, /\.txt/i, /contact-qr\.svg/i, /\.svg/i]) {
    try {
      const loc = page.getByRole('link', { name: pat });
      if (await loc.count().catch(() => 0)) {
        t.note(`clicking download link pattern ${pat}`);
        await loc.first().click({ timeout: 4000 }).catch((e) => t.note(`link click err ${String(e).slice(0, 160)}`));
        await page.waitForTimeout(700);
        dlClicked = true;
      }
    } catch (e) { t.note(`download pattern err ${String(e).slice(0, 160)}`); }
  }
  if (!dlClicked) {
    dlClicked = await t.clickDownloadLink().catch(() => false);
    t.note(`generic clickDownloadLink=${dlClicked}`);
  }
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `at least one download captured (${saved.length})`);
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty bytes>0');

  // Verify downloaded txt/svg contents semantically if files landed in harness dir
  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'vcard-qr');
  try {
    const files = fs.existsSync(dlDir) ? fs.readdirSync(dlDir) : [];
    t.note(`download dir files: ${JSON.stringify(files)}`);
    const txtFile = files.find((f) => f.toLowerCase().endsWith('.txt'));
    if (txtFile) {
      const txt = fs.readFileSync(path.join(dlDir, txtFile), 'utf8');
      t.note(`txt payload: ${JSON.stringify(txt.slice(0, 400))}`);
      t.assert(txt.includes('BEGIN:VCARD'), 'txt download starts/contains BEGIN:VCARD');
      t.assert(txt.includes(`FN:${NAME1}`), `txt contains FN:${NAME1}`);
      t.assert(txt.includes(`TEL;TYPE=CELL:${PHONE}`), `txt contains TEL phone ${PHONE}`);
      t.assert(txt.includes(`EMAIL:${EMAIL}`), `txt contains EMAIL ${EMAIL}`);
      t.assert(txt.includes(`ORG:${ORG}`), `txt contains ORG ${ORG}`);
      t.assert(txt.includes('END:VCARD'), 'txt contains END:VCARD');
    } else {
      t.note('no .txt download file captured; relying on output/meta payload assertions');
      // Meta payload slice should still prove transform; already asserted above
      t.assert(hay1.includes(`FN:${NAME1}`) || hay1.includes(NAME1), 'payload FN present in output (txt download absent)');
    }
    const svgFile = files.find((f) => f.toLowerCase().endsWith('.svg'));
    if (svgFile) {
      const svg = fs.readFileSync(path.join(dlDir, svgFile), 'utf8');
      const rc = (svg.match(/<rect/g) || []).length;
      t.note(`svg download ${svgFile} len=${svg.length} rects=${rc} head=${svg.slice(0, 160)}`);
      t.assert(svg.trim().startsWith('<svg'), 'svg download starts with <svg');
      t.assert(rc > 100, `svg download rect count >100 (${rc})`);
      if (expectedDim) t.assert(svg.includes(`width="${expectedDim}"`), `svg download width=${expectedDim}`);
    }
  } catch (e) {
    t.note(`download content check error: ${String(e).slice(0, 300)}`);
  }

  // Second, different payload must yield a different QR matrix
  const svg1 = s1.svgText || '';
  await t.fill('name', NAME2);
  await page.waitForTimeout(300);
  await tryClickPrimary();
  let s2 = await pollFor(NAME2, 20000);
  t.note(`svgLen2=${s2.svgLen} rects2=${s2.rectCount}/${s2.rectDom} width2=${s2.width} outHead=${(s2.outText || '').slice(0, 400)}`);
  t.assert(((s2.outText || '') + (s2.bodyText || '')).includes(NAME2), `second output reflects ${NAME2}`);
  t.assert(s2.svgLen > 500 && (s2.rectCount > 100 || s2.rectDom > 100), 'second SVG present with rects>100');
  t.assert(!!svg1 && !!s2.svgText && svg1 !== s2.svgText, `different payload yields different QR matrix (len1=${svg1.length} len2=${(s2.svgText || '').length} rects1=${s1.rectCount} rects2=${s2.rectCount})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error (errorText="${err}")`);
  await t.screenshot().catch(() => {});
}
