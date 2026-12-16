import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(/Mock CSV Generator/i.test(h || ''), `heading is Mock CSV Generator: ${h}`);

  // Inspect controls present
  const controls = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select, button')];
    return els.map((el) => `${el.tagName.toLowerCase()} name=${el.getAttribute('name') || ''} id=${el.id || ''} type=${el.getAttribute('type') || ''} text=${(el.textContent || '').trim().slice(0, 60)} value=${el.value || ''}`).join('\n');
  });
  t.note(`controls:\n${controls}`);
  t.assert(/name="count"|name=count|\bcount\b/i.test(controls), 'count field present');
  t.assert(/name="seed"|name=seed|\bseed\b/i.test(controls), 'seed field present');

  // Primary real use case: custom count=7, seed=777 (non-defaults 10/42)
  let filledByName = true;
  try {
    await t.fill('count', '7');
    await t.fill('seed', '777');
  } catch (e) {
    filledByName = false;
    t.note(`t.fill by name failed: ${e.message}; falling back to positional inputs`);
    const inputs = t.page.locator('input[type="number"], input:not([type])');
    const n = await inputs.count();
    t.note(`number inputs count=${n}`);
    if (n >= 2) {
      await inputs.nth(0).fill('7');
      await inputs.nth(1).fill('777');
    } else if (n === 1) {
      await inputs.nth(0).fill('7');
    }
  }
  t.note(`filledByName=${filledByName}`);

  const vals = await t.page.evaluate(() => {
    const get = (name) => {
      const el = document.querySelector(`[name="${name}"]`) || document.getElementById(name);
      return el ? String(el.value) : '';
    };
    const nums = [...document.querySelectorAll('input')].map((i) => `${i.getAttribute('name') || i.id}:${i.value}`);
    return { count: get('count'), seed: get('seed'), nums };
  });
  t.note(`values after fill: ${JSON.stringify(vals)}`);
  // Verify at least the inputs hold our custom values somewhere
  t.assert(vals.count === '7' || vals.nums.some((s) => s.endsWith(':7')), `count input set to 7 (got ${vals.count} / ${vals.nums.join(',')})`);
  t.assert(vals.seed === '777' || vals.nums.some((s) => s.endsWith(':777')), `seed input set to 777 (got ${vals.seed} / ${vals.nums.join(',')})`);

  // Run the tool the way a customer would
  let clicked = true;
  try {
    await t.clickButton(/Mock CSV Generator/i);
  } catch (e) {
    clicked = false;
    t.note(`clickButton Mock CSV Generator failed: ${e.message}`);
  }
  t.assert(clicked, 'clicked primary Mock CSV Generator button');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive).
  // Page live-runs defaults (10 rows, seed 42) on load, so require exactly
  // header+7 lines in wb-output AND body meta mentioning seed 777.
  let out = '';
  const start = Date.now();
  while (Date.now() - start < 30000) {
    const snap = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return { out: el ? (el.textContent || '').trim() : '', body: document.body.innerText || '' };
    }).catch(() => ({ out: '', body: '' }));
    out = snap.out;
    const lines = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const isCustom = lines.length === 8 && lines[0] === 'id,name,email,city,amount,active,created_at' && /^7,/.test(lines[7] || '') && /Generated 7 mock row/i.test(snap.body) && /seed 777/i.test(snap.body);
    if (isCustom) break;
    await t.page.waitForTimeout(500);
  }
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout', output: out }));
  t.note(`settled=${settled.kind} outPreview=${(out || settled.output || '').slice(0, 800)}`);

  const finalOut = out || settled.output || '';
  const fullText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`fullText meta snippet=${(fullText.match(/Generated[^\\n]*/)?.[0] || '')}`);
  t.assert(!/tool-form-error|role=.alert/i.test(settled.kind === 'error' ? String(settled.error) : ''), 'no immediate error surface');
  t.assert(finalOut.length > 0, `output non-empty len=${finalOut.length}`);
  t.assert(/Generated 7 mock row/i.test(finalOut + '\n' + fullText), 'output meta says Generated 7 mock row(s)');
  t.assert(/seed 777/i.test(finalOut + '\n' + fullText), 'output meta says seed 777 (custom input reflected)');
  t.assert(/id,name,email,city,amount,active,created_at/.test(finalOut), 'output contains expected CSV header id,name,email,city,amount,active,created_at');

  // Count data rows in output if CSV lines present there
  const headerIdx = finalOut.indexOf('id,name,email');
  if (headerIdx >= 0) {
    const allLines = finalOut.slice(headerIdx).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const csvPart = [];
    for (const l of allLines) {
      if (csvPart.length === 0 || /^\d+,/.test(l)) csvPart.push(l);
      else break;
    }
    t.note(`csv lines in output: ${csvPart.length} first=${csvPart[0]} second=${csvPart[1] || ''}`);
    t.assert(csvPart.length === 8, `output CSV has header + 7 data rows (got ${csvPart.length} lines)`);
    t.assert(csvPart.slice(1).every((l, i) => l.startsWith(`${i + 1},`)), 'output CSV data rows ids are 1..7 sequentially');
    t.assert(csvPart.slice(1).every((l) => /@/.test(l) && /,(true|false),2026-/.test(l)), 'output rows contain email @, active flag and 2026 date');
  }

  // Download verification
  const clickedDl = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${clickedDl} downloadsSoFar=${t.downloads.length}`);
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink/saveDownloads (${saved.length})`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty bytes=${saved.map((d) => d.bytes).join(',')}`);
    t.assert(saved.some((d) => /mock-data\.csv|\.csv$/i.test(d.name)), `download filename looks like CSV: ${saved.map((d) => d.name).join(',')}`);
    // Semantic check of file content
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'mock-csv', saved[0].name);
      const content = fs.readFileSync(dest, 'utf8');
      const lines = content.split(/\r?\n/).filter((s) => s.trim() !== '');
      t.note(`download content lines=${lines.length} header=${lines[0]} row1=${lines[1] || ''}`);
      t.assert(lines[0] === 'id,name,email,city,amount,active,created_at', `download header correct: ${lines[0]}`);
      t.assert(lines.length === 8, `download has header + 7 rows (got ${lines.length} lines)`);
      t.assert(lines.slice(1).every((l, i) => l.startsWith(`${i + 1},`)), 'download ids 1..7 sequential');
      t.assert(lines.slice(1).every((l) => l.split(',').length >= 7), 'download rows have >=7 columns');
    } catch (e) {
      t.note(`reading download failed: ${e.message}`);
      t.assert(false, `could read downloaded CSV content: ${e.message}`);
    }
  }
}
