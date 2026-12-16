import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PDF Resize/i.test(h), `heading is PDF Resize: ${h.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'PDF file input present');

  const selectInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="paper"]');
    if (!sel) return null;
    return {
      value: sel.value,
      options: [...sel.options].map((o) => o.value),
    };
  });
  t.note(`paper select: ${JSON.stringify(selectInfo)}`);
  t.assert(!!selectInfo, 'paper select present');
  t.assert(
    selectInfo && ['a4', 'a5', 'a3', 'letter', 'legal'].every((v) => selectInfo.options.includes(v)),
    `paper options include a4/a5/a3/letter/legal: ${selectInfo ? selectInfo.options.join(',') : 'none'}`
  );

  const runBtn = t.page.getByRole('button', { name: /PDF Resize/i }).first();
  t.assert((await runBtn.count()) > 0, 'primary PDF Resize button present');

  // PRIMARY real use case with OWN custom input:
  // upload the 2-page sample.pdf (originally A4 595x842) and resize to A5 (420x595),
  // NOT the default a4, so output must reflect this custom choice.
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);

  await t.fill('paper', 'a5');
  const chosen = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="paper"]');
    return sel ? sel.value : '';
  });
  t.note(`chosen paper value: ${chosen}`);
  t.assert(chosen === 'a5', `paper set to custom a5 (got ${chosen})`);

  await t.clickButton(/PDF Resize/i);

  // Poll the whole workbench/body until output reflects OUR a5 + 2-page input.
  // ([data-wb-output] alone kept the placeholder text in the first run, while the
  //  result/download appeared elsewhere, so we scan document.body.)
  let bodyText = '';
  let err = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    err = await t.errorText();
    if (err) break;
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (/Resized\s+2\s+page/i.test(bodyText) && /A5/i.test(bodyText)) break;
    if (t.downloads && t.downloads.length > 0 && /Download/i.test(bodyText)) {
      // give body one more tick to render meta, then break below if still present
      await t.page.waitForTimeout(400);
      bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (/Resized/i.test(bodyText)) break;
    }
    await t.page.waitForTimeout(500);
  }
  const outText = await t.outputText().catch(() => '');
  const resultSnippet = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-output], .results, [data-wb-result]');
    return el ? (el.textContent || '').trim().slice(0, 800) : '';
  }).catch(() => '');
  t.note(`wb-output element: ${outText}`);
  t.note(`result element: ${resultSnippet}`);
  t.note(`body contains Resized: ${/Resized/i.test(bodyText)}` );
  // Build the searchable output from body + elements (meta message is rendered in results area)
  const output = `${bodyText}\n${outText}\n${resultSnippet}`;
  const m = output.match(/Resized[^\n]{0,120}/i);
  t.note(`resized line: ${m ? m[0] : '(not found)'}`);

  if (err) {
    t.assert(false, `no tool error (got: ${err})`);
    return;
  }

  t.assert(/Resized\s+2\s+page/i.test(output), `output says Resized 2 page(s) for sample.pdf: ${m ? m[0] : output.slice(0, 300)}`);
  t.assert(/to\s+A5\b/i.test(output), `output says resized to custom A5: ${m ? m[0] : output.slice(0, 300)}`);

  const clickedDl = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clickedDl}`);
  let saved = await t.saveDownloads();
  // If link click races download registration, give it a moment and retry once
  if (!saved.length) {
    await t.page.waitForTimeout(1000);
    saved = await t.saveDownloads();
  }
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf: ${saved.map((d) => d.magic).join(',')}`);
  t.assert(saved.some((d) => /resized/i.test(d.name || '')), `download name indicates resized pdf: ${saved.map((d) => d.name).join(',')}`);

  // Semantic check: downloaded PDF pages are A5 420x595, 2 pages.
  // pdf-lib compresses page objects into an ObjStm, so decompress FlateDecode streams and search there.
  let mediaOk = false;
  let pageCountOk = false;
  let mediaSnippet = '';
  for (const d of saved) {
    if (!d.name || d.bytes <= 0) continue;
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-resize', d.name);
    try {
      const buf = fs.readFileSync(p);
      let combined = buf.toString('latin1');
      const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let match;
      const inflatedParts = [];
      while ((match = streamRe.exec(combined)) !== null) {
        const chunk = Buffer.from(match[1], 'latin1');
        for (const cand of [chunk, chunk.subarray(0, chunk.length - 1)]) {
          try { inflatedParts.push(zlib.inflateSync(cand).toString('latin1')); break; } catch {}
        }
      }
      const all = combined + '\n' + inflatedParts.join('\n');
      const boxes = all.match(/\/MediaBox\s*\[[^\]]+\]/g) || [];
      mediaSnippet = boxes.join(' | ').slice(0, 400);
      t.note(`MediaBoxes in ${d.name}: ${mediaSnippet}`);
      if (boxes.some((s) => {
        const nums = s.match(/[\d.]+/g) || [];
        if (nums.length >= 4) {
          const w = parseFloat(nums[nums.length - 2]); const hh = parseFloat(nums[nums.length - 1]);
          return Math.abs(w - 420) < 2 && Math.abs(hh - 595) < 2;
        }
        return false;
      })) mediaOk = true;
      const countM = all.match(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/) || all.match(/\/Count\s+(\d+)/);
      t.note(`page count match: ${countM ? countM[0].slice(0, 120) : 'none'}`);
      if (countM && parseInt(countM[1], 10) === 2) pageCountOk = true;
    } catch (e) {
      t.note(`could not read downloaded file ${d.name}: ${String(e).slice(0, 200)}`);
    }
  }
  t.assert(mediaOk, `downloaded PDF page size is A5 420x595 (MediaBox: ${mediaSnippet})`);
  t.assert(pageCountOk, 'downloaded PDF has 2 pages (from sample.pdf)');
}
