import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const MARKER = 'KEYMARKER8472';
const CUSTOM_TXT = '/Users/sai/Documents/Scribbleminds/.scratch/fixtures/custom-txt-to-pdf-qa8472.txt';

function pdfTextHaystack(buf) {
  let hay = buf.toString('latin1');
  // Inflate any FlateDecode streams so pdf-lib compressed content can be searched.
  // pdf-lib encodes text as hex strings: <50726F...> Tj  -> decode those too.
  const streams = [];
  let idx = 0;
  while (true) {
    const s = buf.indexOf('stream\n', idx);
    if (s < 0) break;
    const start = s + 7;
    const e = buf.indexOf('\nendstream', start);
    if (e < 0) break;
    streams.push(buf.subarray(start, e));
    idx = e + 10;
  }
  for (const st of streams) {
    try {
      const inflated = zlib.inflateSync(st);
      const text = inflated.toString('latin1');
      hay += '\n' + text;
      // Decode hex Tj strings
      for (const m of text.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
        try { hay += '\n' + Buffer.from(m[1], 'hex').toString('latin1'); } catch {}
      }
    } catch (e) {
      // try trimmed variants
      try {
        const inflated = zlib.inflateSync(st.subarray(0, st.length - 1));
        hay += '\n' + inflated.toString('latin1');
      } catch {}
    }
  }
  return hay;
}

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/txt.*pdf|convert txt/i.test(heading), `heading mentions TXT to PDF: "${heading.trim()}"`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose TXT|TXT file/i.test(body1), 'page shows Choose TXT / TXT file control');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary real use case with OWN custom realistic input (not just Try sample)
  t.assert(fs.existsSync(CUSTOM_TXT), `custom fixture exists: ${CUSTOM_TXT}`);
  await t.uploadFirst([CUSTOM_TXT]);
  await t.page.waitForTimeout(800);

  // Poll until uploaded filename appears in UI
  let uploadedVisible = false;
  for (let i = 0; i < 20; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (/custom-txt-to-pdf-qa8472\.txt/i.test(txt)) { uploadedVisible = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`uploaded filename visible: ${uploadedVisible}`);
  t.assert(uploadedVisible, 'uploaded custom filename shown in UI');

  const btnCount = await t.page.getByRole('button', { name: /Convert TXT to PDF/i }).count();
  t.assert(btnCount > 0, `Convert TXT to PDF button present (count=${btnCount})`);

  await t.clickButton(/Convert TXT to PDF/i);

  // Poll until output reflects custom conversion - not placeholder
  let settledKind = 'timeout';
  let lastOutput = '';
  let lastError = '';
  let hasDownloadLink = false;
  for (let i = 0; i < 60; i++) {
    lastError = await t.errorText().catch(() => '');
    lastOutput = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download pdf/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (lastError) { settledKind = 'error'; break; }
    if (hasDownloadLink || /Your PDF is ready/i.test(body) || /Download PDF/i.test(body) && (lastOutput || '').length > 0) {
      // Prefer explicit download link + ready text
      if (hasDownloadLink && (/ready/i.test(body) || /ready/i.test(lastOutput))) { settledKind = 'output'; break; }
      if (hasDownloadLink && i > 4) { settledKind = 'output'; break; }
    }
    if ((body.match(/Download PDF/g) || []).length > 0 && /ready to download/i.test(body)) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} hasDownloadLink=${hasDownloadLink} output="${lastOutput.slice(0, 200)}" error="${lastError.slice(0, 200)}"`);
  t.assert(!lastError, `no tool error after convert${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output' || hasDownloadLink, 'conversion produced output/download link');

  if (hasDownloadLink) {
    const clicked = await t.clickDownloadLink(/Download PDF/i);
    t.note(`clickDownloadLink returned: ${clicked}`);
    t.assert(clicked, 'clicked Download PDF link');
  } else {
    // Fallback: try generic download link
    const clicked = await t.clickDownloadLink();
    t.assert(clicked, 'clicked generic Download link (fallback)');
  }
  await t.page.waitForTimeout(1200);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  if (saved.length > 0) {
    const d = saved[0];
    t.assert(d.bytes > 800, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'pdf', `download magic is pdf (got ${d.magic})`);
    t.assert(/\.pdf$/i.test(d.name), `download filename ends .pdf: ${d.name}`);
    const fpath = path.join(process.cwd(), '.scratch', 'downloads', 'txt-to-pdf', d.name);
    t.assert(fs.existsSync(fpath), `saved pdf exists on disk: ${fpath}`);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'file starts with %PDF');
      const hay = pdfTextHaystack(buf);
      t.note(`pdf haystack includes marker: ${hay.includes(MARKER)} includes Project Aurora: ${hay.includes('Project Aurora')} length=${hay.length}`);
      t.assert(hay.includes(MARKER), 'PDF text content contains custom marker KEYMARKER8472');
      t.assert(hay.includes('Project Aurora'), 'PDF text content contains "Project Aurora" from custom input');
      // fragments across wrapping: check words that should be present
      t.assert(hay.includes('harbor festival') || hay.includes('harbor'), 'PDF contains harbor festival phrase fragment');
    }
  }
}
