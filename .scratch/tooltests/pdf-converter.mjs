import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Converter/i.test(h || ''), `heading is PDF Converter: ${h}`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert file/i.test(bodyText), 'Convert file control present on page');
  t.assert(/Choose file/i.test(bodyText), 'Choose file control present on page');

  // Own realistic custom input (not Try sample): a TXT note with a unique token.
  const token = 'ConverterAudit98765';
  const customName = 'qa-converter-note.txt';
  const customPath = path.join(t.fixtures, customName);
  fs.mkdirSync(t.fixtures, { recursive: true });
  fs.writeFileSync(
    customPath,
    `Quarterly invoice note\nAccount token: ${token}\nAmount due: 42 EUR\nPlease archive this copy.\n`,
  );
  t.assert(fs.existsSync(customPath) && fs.statSync(customPath).size > 0, 'custom TXT fixture written');

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  // Poll until workspace/meta reflects OUR file (avoid placeholder false-positives).
  let meta = '';
  for (let i = 0; i < 20; i++) {
    meta = await t.page.locator('[data-converter-meta]').first().textContent().catch(() => '');
    if (meta && meta.includes('qa-converter-note')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`converter meta after upload: ${meta}`);
  t.assert(/qa-converter-note/.test(meta || ''), `workspace shows uploaded custom filename: ${meta}`);

  // Customer primary action.
  await t.clickButton('Convert file');

  // Poll for our download link / result reflecting this custom file, or an error.
  // Filename may live in aria-label/download attr, not visible textContent.
  let linkText = '';
  let linkInfo = '';
  let err = '';
  for (let i = 0; i < 60; i++) {
    err = await t.errorText();
    if (err) break;
    const links = t.page.getByRole('link', { name: /Download converted file/i });
    const count = await links.count().catch(() => 0);
    if (count > 0) {
      linkInfo = await links.first().evaluate((a) => {
        const el = a;
        return [el.textContent || '', el.getAttribute('aria-label') || '', el.getAttribute('download') || '', el.title || ''].join(' | ');
      }).catch(() => '');
      linkText = linkInfo;
      if (/qa-converter-note\.pdf/i.test(linkInfo) || /blob:/.test(linkInfo)) break;
      if (linkInfo && i > 4) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`download link info: ${linkText}; error: ${err}`);
  t.assert(!err, `no tool error after Convert file (err=${err})`);
  t.assert(/qa-converter-note\.pdf/i.test(linkText || '') || (await t.page.getByRole('link', { name: /Download converted file/i }).count()) > 0, `download link present for custom conversion (info=${linkText})`);

  const clicked = await t.clickDownloadLink(/Download converted file/i);
  t.assert(clicked, 'clicked Download converted file link');

  // saveDownloads is also called by harness at end; call now to inspect bytes.
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  t.assert(dl.every((d) => d.bytes > 0), 'download non-empty');
  t.assert(dl.some((d) => d.magic === 'pdf'), `download magic is pdf: ${dl.map((d) => d.magic).join(',')}`);
  t.assert(dl.some((d) => /qa-converter-note\.pdf$/i.test(d.name)), `download filename matches custom input: ${dl.map((d) => d.name).join(',')}`);

  // Semantic check: PDF bytes contain our unique token text.
  const pdfDownload = dl.find((d) => d.magic === 'pdf') || dl[0];
  let pdfTextHit = false;
  let pdfSnippet = '';
  if (pdfDownload) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, pdfDownload.name);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      const latin = buf.toString('latin1');
      pdfTextHit = latin.includes(token);
      if (!pdfTextHit) {
        // Content streams are FlateDecode-compressed; inflate each stream and search.
        let decoded = '';
        let pos = 0;
        while (true) {
          const s = buf.indexOf(Buffer.from('stream\n'), pos);
          if (s < 0) break;
          const e = buf.indexOf(Buffer.from('\nendstream'), s);
          if (e < 0) break;
          const chunk = buf.subarray(s + 7, e);
          try { decoded += zlib.inflateSync(chunk).toString('latin1') + '\n'; } catch { /* not flate */ }
          pos = e + 10;
        }
        pdfTextHit = decoded.includes(token);
        if (!pdfTextHit) {
          // pdf-lib encodes Tj strings as hex <...> — decode them.
          const hexTexts = [...decoded.matchAll(/<([0-9A-Fa-f\s]+)>/g)]
            .map((m) => { try { return Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('utf8'); } catch { return ''; } })
            .join('\n');
          pdfTextHit = hexTexts.includes(token);
          t.note(`hex-decoded texts: ${hexTexts.replace(/\n/g, ' | ').slice(0, 500)}`);
        }
        t.note(`inflated streams contain token=${pdfTextHit} snippet=${decoded.replace(/\s+/g, ' ').slice(0, 400)}`);
      }
      pdfSnippet = latin.slice(0, 400);
      t.note(`pdf head: ${pdfSnippet.replace(/\s+/g, ' ').slice(0, 300)}`);
    }
  }
  t.assert(pdfTextHit, `downloaded PDF contains custom token ${token}`);

  const out = await t.outputText().catch(() => '');
  t.note(`outputText: ${(out || '').slice(0, 300)}`);
}
