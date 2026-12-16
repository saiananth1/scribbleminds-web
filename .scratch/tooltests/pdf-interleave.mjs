import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Minimal valid PDF writer (same style as harness fixtures) for CUSTOM inputs.
function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 24 Tf 56 760 Td (${safe}) Tj ET`;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out);
}

function decodeStream(buf, start, end) {
  const raw = buf.subarray(start, end);
  // trim leading newline after 'stream' and trailing newline before 'endstream'
  let data = raw;
  if (data[0] === 0x0d && data[1] === 0x0a) data = data.subarray(2);
  else if (data[0] === 0x0a || data[0] === 0x0d) data = data.subarray(1);
  if (data[data.length - 1] === 0x0a) data = data.subarray(0, data.length - 1);
  if (data[data.length - 1] === 0x0d) data = data.subarray(0, data.length - 1);
  try { return zlib.inflateSync(data).toString('latin1'); } catch { return data.toString('latin1'); }
}

function pageTextsInOrder(buf) {
  const latin = buf.toString('latin1');
  const extractText = (contentLatin) => {
    const out = [];
    const re = /\((?:\\.|[^\\()])*\)\s*Tj/g;
    let mm;
    while ((mm = re.exec(contentLatin)) !== null) {
      const rawLit = mm[0].match(/\(([\s\S]*)\)\s*Tj/)[1];
      out.push(rawLit.replace(/\\([()\\])/g, '$1'));
    }
    return out.join(' ');
  };
  // Plain object bodies: id -> body (latin1)
  const plain = new Map();
  const objRe = /(?:^|\n)(\d+) 0 obj\s*([\s\S]*?)\bendobj/g;
  let om;
  const streamObjs = []; // {id, dict, streamBuf}
  while ((om = objRe.exec(latin)) !== null) {
    const id = om[1]; const body = om[2];
    plain.set(id, body);
    const sIdx = body.indexOf('\nstream\n'); const sIdx2 = body.indexOf('\nstream\r\n');
    const dict = body.slice(0, body.indexOf('stream') < 0 ? body.length : body.indexOf('stream'));
    if (sIdx >= 0 || sIdx2 >= 0) {
      const start = body.indexOf('stream') + 6 + ((body[body.indexOf('stream') + 6] === '\r') ? 2 : 1);
      const end = body.lastIndexOf('endstream');
      const raw = Buffer.from(body.slice(start, end).replace(/\r?\n$/, ''), 'latin1');
      streamObjs.push({ id, dict, raw });
    }
  }
  // Decode object streams (/ObjStm) into id -> body
  const objStmBodies = new Map();
  let kidsStr = null;
  for (const so of streamObjs) {
    let dec;
    try { dec = zlib.inflateSync(so.raw); } catch { continue; }
    const decLatin = dec.toString('latin1');
    const km = decLatin.match(/\/Kids\s*\[([^\]]*)\]/);
    if (km && !kidsStr) kidsStr = km[1];
    const firstM = so.dict.match(/\/First\s+(\d+)/);
    const nM = so.dict.match(/\/N\s+(\d+)/);
    if (!firstM || !nM) continue;
    const first = parseInt(firstM[1], 10); const n = parseInt(nM[1], 10);
    const header = decLatin.slice(0, first).trim().split(/\s+/).map(Number).filter((v) => !Number.isNaN(v));
    const pairs = [];
    for (let i = 0; i + 1 < header.length && pairs.length < n; i += 2) pairs.push([header[i], header[i + 1]]);
    pairs.forEach(([oid, off], idx) => {
      const bodyStart = first + off;
      const bodyEnd = idx + 1 < pairs.length ? first + pairs[idx + 1][1] : decLatin.length;
      objStmBodies.set(String(oid), decLatin.slice(bodyStart, bodyEnd));
    });
  }
  if (!kidsStr) { const m = latin.match(/\/Kids\s*\[([^\]]*)\]/); if (m) kidsStr = m[1]; }
  const bodyFor = (id) => objStmBodies.get(String(id)) || plain.get(String(id)) || null;
  const contentTextFor = (cid) => {
    const body = plain.get(String(cid));
    if (!body) return '';
    const so = streamObjs.find((s) => s.id === String(cid));
    if (so) {
      try { return extractText(zlib.inflateSync(so.raw).toString('latin1')); } catch { return extractText(so.raw.toString('latin1')); }
    }
    const sIdx = body.indexOf('stream'); const eIdx = body.indexOf('endstream');
    if (sIdx < 0) return '';
    let cs = sIdx + 6; if (body[cs] === '\r') cs++; if (body[cs] === '\n') cs++;
    const rawBuf = Buffer.from(body.slice(cs, eIdx), 'latin1');
    return extractText(decodeStream(rawBuf, 0, rawBuf.length));
  };
  if (kidsStr) {
    const refs = [...kidsStr.matchAll(/(\d+)\s+0\s+R/g)].map((x) => x[1]);
    t_note(`Kids refs: ${refs.join(',')}`);
    const texts = refs.map((ref) => {
      const body = bodyFor(ref);
      if (!body) return '(missing page)';
      const cm = body.match(/\/Contents\s+(\d+)\s+0\s+R/);
      return cm ? contentTextFor(cm[1]) : '';
    });
    if (texts.length && texts.some((x) => x)) return texts;
  }
  t_note('Kids order unavailable, falling back to stream scan order');
  const found = [];
  for (const so of streamObjs) {
    let dec; try { dec = zlib.inflateSync(so.raw).toString('latin1'); } catch { dec = so.raw.toString('latin1'); }
    const txt = extractText(dec); if (txt) found.push(txt);
  }
  return found;
}
let t_note = (s) => { console.log(s); };

export default async function run(t) {
  t_note = (s) => t.note(s);

  const FRONT = ['FRONT-ALPHA-7741', 'FRONT-BETA-7743'];
  const BACK = ['BACK-GAMMA-7742', 'BACK-DELTA-7744'];
  const frontPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-interleave-front.pdf');
  const backPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-interleave-back.pdf');
  writePdf(frontPath, FRONT);
  writePdf(backPath, BACK);
  t.note(`custom inputs: ${frontPath} ${backPath}`);

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PDF Interleave/i.test(h), `heading is PDF Interleave (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, 'file input present');
  const multiple = await t.page.locator('input[type="file"]').first().getAttribute('multiple').catch(() => null);
  // multiple attribute may be "" when present
  const isMultiple = multiple !== null && multiple !== 'false';
  t.assert(isMultiple, `file input allows multiple files (multiple attr=${JSON.stringify(multiple)})`);

  const hasSelect = await t.page.locator('select[name="startWith"]').count();
  t.assert(hasSelect >= 1, 'startWith select present');
  if (hasSelect) {
    const opts = await t.page.locator('select[name="startWith"] option').evaluateAll((els) => els.map((e) => e.value));
    t.note(`startWith options: ${opts.join(',')}`);
    t.assert(opts.includes('first') && opts.includes('second'), 'startWith offers first/second');
  }
  const runBtnCount = await t.page.getByRole('button', { name: /PDF Interleave/i }).count();
  t.assert(runBtnCount >= 1, 'primary run button "PDF Interleave" present');

  await t.uploadFirst([frontPath, backPath]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`after upload body snippet: ${bodyAfterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/custom-interleave-front\.pdf/.test(bodyAfterUpload) || /2 file|custom-interleave/.test(bodyAfterUpload), 'upload reflected in UI (front filename / file count)');

  // Customer choice: start with first document
  if (hasSelect) {
    await t.fill('startWith', 'first');
    const val = await t.page.locator('select[name="startWith"]').inputValue().catch(() => '');
    t.assert(val === 'first', `startWith set to first (got ${val})`);
  }

  await t.clickButton(/PDF Interleave/i);

  // Poll specifically for OUR expected meta, avoiding placeholder false-positive from waitSettled
  const expectedMeta = 'Interleaved 2 + 2 pages into 4 pages.';
  let meta = '';
  let err = '';
  let output = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    err = await t.errorText().catch(() => '');
    output = await t.outputText().catch(() => '');
    if (meta.includes('Interleaved')) break;
    if (err) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${meta}; error: ${err}; output snippet: ${(output || '').slice(0, 300)}`);
  t.assert(!err, `no tool error (got "${err}")`);
  t.assert(meta.includes(expectedMeta), `meta reports "${expectedMeta}" (got "${meta}")`);

  // Download
  const hasDl = await t.clickDownloadLink(/Download/i);
  t.note(`clickDownloadLink returned ${hasDl}`);
  // wait briefly for download event (harness captures downloads array)
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  if (saved.length) {
    t.assert(saved[0].bytes > 500, `download non-empty >500b (bytes=${saved[0].bytes})`);
    t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0].magic})`);
    t.assert(/interleaved\.pdf$/i.test(saved[0].name), `download filename ends -interleaved.pdf (got ${saved[0].name})`);

    // Semantic order check on the downloaded file itself
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-interleave', saved[0].name);
    try {
      const buf = fs.readFileSync(dlPath);
      const pageTexts = pageTextsInOrder(buf);
      t.note(`downloaded page texts in order: ${JSON.stringify(pageTexts)}`);
      const expectedOrder = [FRONT[0], BACK[0], FRONT[1], BACK[1]];
      const joined = pageTexts.join(' | ');
      const allPresent = expectedOrder.every((s) => joined.includes(s));
      t.assert(allPresent, `all custom page texts present in download (joined="${joined.slice(0, 400)}")`);
      // Order check
      const idxs = expectedOrder.map((s) => joined.indexOf(s));
      const strictlyIncreasing = idxs.every((v, i) => v >= 0 && (i === 0 || v > idxs[i - 1]));
      t.assert(strictlyIncreasing, `interleave order FRONT1<BACK1<FRONT2<BACK2 (indices ${idxs.join(',')})`);
      t.assert(pageTexts.length === 4, `downloaded PDF has 4 pages parsed (got ${pageTexts.length})`);
    } catch (e) {
      t.note(`semantic parse error: ${String(e)}`);
      t.assert(false, `semantic parse of download failed: ${String(e).slice(0, 200)}`);
    }
  }
}
