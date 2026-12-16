// Per-tool browser test harness for the 612-tool subagent sweep.
// Usage:
//   node .scratch/tool-harness.mjs fixtures
//   node .scratch/tool-harness.mjs sample <route> <slug>
//   node .scratch/tool-harness.mjs script <route> <slug> <scriptPath>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const BASE = process.env.TOOL_TEST_BASE || 'http://127.0.0.1:4361';
const FIX = path.join(ROOT, '.scratch', 'fixtures');
const DL_DIR = (slug) => path.join(ROOT, '.scratch', 'downloads', slug);
const SHOT_DIR = path.join(ROOT, '.scratch', 'shots');
const RES_DIR = path.join(ROOT, '.scratch', 'results');
fs.mkdirSync(FIX, { recursive: true });
fs.mkdirSync(SHOT_DIR, { recursive: true });
fs.mkdirSync(RES_DIR, { recursive: true });

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function writeStoredZip(filePath, entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(filePath, Buffer.concat([...chunks, ...central, end]));
}

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  // 1 catalog, 2 pages, 3 font, then per page: page obj + content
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
  fs.writeFileSync(filePath, out);
}

function writeWav(filePath, seconds = 1.2, freq = 440) {
  const sr = 22050;
  const len = Math.floor(sr * seconds);
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * freq * (i / sr)) * 0.5 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

async function makeFixtures() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('about:blank');
  const drawImage = async (w, h, colors) => page.evaluate(async ([w, h, colors]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, colors[0]); grad.addColorStop(1, colors[1]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 28px sans-serif';
    ctx.fillText('ScribbleTest', 24, 48);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 50, h - 40, 22, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }, [w, h, colors]);
  const jpgB64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2251ff'; ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 34px sans-serif'; ctx.fillText('Photo Sample', 28, 100);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  const webpB64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 200; canvas.height = 140;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#10b981'; ctx.fillRect(0, 0, 200, 140);
    ctx.fillStyle = '#fff'; ctx.font = '700 26px sans-serif'; ctx.fillText('WebP', 60, 76);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.9));
    return blob ? await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); }) : '';
  });
  const png1 = await drawImage(480, 300, ['#2251ff', '#00a9f4']);
  const png2 = await drawImage(300, 220, ['#f59e0b', '#ef4444']);
  await browser.close();
  fs.writeFileSync(path.join(FIX, 'sample.png'), Buffer.from(png1, 'base64'));
  fs.writeFileSync(path.join(FIX, 'sample2.png'), Buffer.from(png2, 'base64'));
  fs.writeFileSync(path.join(FIX, 'photo.jpg'), Buffer.from(jpgB64, 'base64'));
  if (webpB64) fs.writeFileSync(path.join(FIX, 'sample.webp'), Buffer.from(webpB64, 'base64'));
  writePdf(path.join(FIX, 'sample.pdf'), ['Scribbleminds sample page one', 'Scribbleminds sample page two']);
  writePdf(path.join(FIX, 'sample2.pdf'), ['Second document page']);
  writeWav(path.join(FIX, 'sample.wav'));
  writeStoredZip(path.join(FIX, 'sample.zip'), [
    { name: 'notes.txt', data: Buffer.from('Extracted locally in your browser.\n') },
    { name: 'data.csv', data: Buffer.from('name,city,score\nAlice,New York,98\nBob,Tokyo,85\n') },
  ]);
  fs.writeFileSync(path.join(FIX, 'data.csv'), 'name,city,score,active\n"Alice, A.",New York,98,true\nBob,Tokyo,85,false\nCarol,Berlin,90,true\n');
  fs.writeFileSync(path.join(FIX, 'data.json'), JSON.stringify([{ name: 'Alice', role: 'Editor', score: 98 }, { name: 'Bob', role: 'Reviewer', score: 91 }], null, 2));
  fs.writeFileSync(path.join(FIX, 'notes.txt'), 'Scribbleminds runs locally in your browser.\nAll processing happens on your device — no uploads, ever.\nSecond line for tools.\n');
  fs.writeFileSync(path.join(FIX, 'sample.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100"><rect width="160" height="100" fill="#2251ff"/><circle cx="80" cy="50" r="24" fill="#ffffff"/></svg>');
  fs.writeFileSync(path.join(FIX, 'sample.html'), '<h1>Sample Heading</h1><p>Runs <strong>locally</strong> in your browser.</p><ul><li>Zero uploads</li><li>Fast</li></ul>');
  fs.writeFileSync(path.join(FIX, 'sample.md'), '# Scribbleminds Sample\n\nSome **markdown** text.\n\n- item one\n- item two\n');
  fs.writeFileSync(path.join(FIX, 'sample.yaml'), 'site: Scribbleminds\noffline: true\ncount: 612\ntags:\n  - pdf\n  - image\n');
  fs.writeFileSync(path.join(FIX, 'sample.gif'), Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64'));
  console.log('fixtures:', fs.readdirSync(FIX).join(', '));
}

function magicOf(buf) {
  if (buf.length >= 4 && buf.subarray(0, 4).toString() === '%PDF') return 'pdf';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpeg';
  if (buf.subarray(0, 4).toString() === 'RIFF') return buf.subarray(8, 12).toString().toLowerCase();
  if (buf[0] === 0x50 && buf[1] === 0x4b) return 'zip';
  if (buf.subarray(0, 6).toString().startsWith('GIF8')) return 'gif';
  return 'data';
}

async function runSession(route, slug, runner) {
  fs.mkdirSync(DL_DIR(slug), { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const downloads = [];
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${String(e).slice(0, 300)}`));
  page.on('download', (dl) => {
    downloads.push(dl);
  });
  const assertions = [];
  const notes = [];
  let blockedReason = null;
  const t = {
    page,
    route,
    slug,
    fixtures: FIX,
    downloads,
    assertions,
    notes,
    assert(cond, label) { assertions.push({ label, pass: !!cond }); },
    note(s) { notes.push(String(s)); },
    blocked(reason) { blockedReason = String(reason); },
    async goto() { await page.goto(`${BASE}${route.startsWith('/') ? route : '/' + route}`, { timeout: 45000, waitUntil: 'domcontentloaded' }); await page.waitForTimeout(600); },
    async heading() { return page.locator('h1').first().textContent().catch(() => ''); },
    async fill(name, value) {
      const loc = page.locator(`textarea[name="${name}"], input[name="${name}"], select[name="${name}"]`).first();
      const tag = await loc.evaluate((el) => el.tagName).catch(() => '');
      if (tag === 'SELECT') await loc.selectOption(String(value));
      else await loc.fill(String(value));
    },
    async fillFirstTextarea(value) { await page.locator('textarea').first().fill(String(value)); },
    async fillFirstInput(value) { await page.locator('input[type="text"], input[type="url"], input:not([type])').first().fill(String(value)); },
    async upload(selector, files) {
      const list = (Array.isArray(files) ? files : [files]).map((f) => path.isAbsolute(f) ? f : path.join(FIX, f));
      await page.locator(selector).first().setInputFiles(list);
      await page.waitForTimeout(400);
    },
    async uploadFirst(files) { await t.upload('input[type="file"]', files); },
    async clickButton(text) {
      if (text instanceof RegExp) await page.getByRole('button', { name: text }).first().click();
      else await page.getByRole('button', { name: text }).first().click();
    },
    async clickSample() {
      const btn = page.getByRole('button', { name: 'Try sample' });
      if (await btn.count() === 0) { notes.push('no Try sample button'); return false; }
      await btn.click();
      return true;
    },
    async errorText() {
      return page.evaluate(() => {
        const err = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
        if (!err) return '';
        const el = err;
        return el.hidden === true || el.offsetParent === null && el.textContent.trim() === '' ? '' : (el.textContent || '').trim();
      }).catch(() => '');
    },
    async outputText() {
      return page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '').trim() : '';
      }).catch(() => '');
    },
    async waitSettled(timeoutMs = 30000) {
      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        const err = await t.errorText();
        const out = await t.outputText();
        if (err) return { kind: 'error', error: err };
        if (out || downloads.length) return { kind: 'output', output: out };
        const hasResultLink = await page.evaluate(() => {
          const anchors = [...document.querySelectorAll('a')];
          return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
        }).catch(() => false);
        if (hasResultLink) return { kind: 'output', output: await t.outputText() };
        await page.waitForTimeout(500);
      }
      return { kind: 'timeout', output: await t.outputText() };
    },
    async clickDownloadLink(namePattern) {
      const link = namePattern ? page.getByRole('link', { name: namePattern }).first() : page.getByRole('link', { name: /Download/i }).first();
      if (await link.count()) {
        try { await link.click({ timeout: 5000 }); } catch { /* ignore */ }
        await page.waitForTimeout(800);
        return true;
      }
      return false;
    },
    async saveDownloads() {
      const saved = [];
      for (const dl of downloads) {
        try {
          const name = dl.suggestedFilename();
          const dest = path.join(DL_DIR(slug), name);
          await dl.saveAs(dest);
          const buf = fs.readFileSync(dest);
          saved.push({ name, bytes: buf.length, magic: magicOf(buf) });
        } catch (e) {
          saved.push({ name: 'unknown', bytes: 0, error: String(e).slice(0, 200) });
        }
      }
      return saved;
    },
    async screenshot() {
      const p = path.join(SHOT_DIR, `${slug}.png`);
      await page.screenshot({ path: p, fullPage: false }).catch(() => {});
      return p;
    },
  };
  let runnerError = null;
  try {
    await runner(t);
  } catch (e) {
    runnerError = e instanceof Error ? `${e.message}\n${(e.stack || '').slice(0, 800)}` : String(e);
  }
  const savedDownloads = await t.saveDownloads();
  await t.screenshot().catch(() => {});
  const failedAsserts = assertions.filter((a) => !a.pass);
  const finalError = await t.errorText().catch(() => '');
  let status;
  if (blockedReason) status = 'BLOCKED';
  else if (runnerError || failedAsserts.length) status = 'FAIL';
  else if (finalError && !assertions.some((a) => a.pass)) status = 'FAIL';
  else status = 'PASS';
  const result = {
    slug, route, status,
    blockedReason, runnerError,
    assertions, failedAssertions: failedAsserts,
    finalError: finalError || null,
    downloads: savedDownloads,
    consoleErrors: consoleErrors.slice(0, 8),
    notes,
    checkedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(RES_DIR, `${slug}.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  return result;
}

const mode = process.argv[2];
if (mode === 'fixtures') {
  await makeFixtures();
} else if (mode === 'sample') {
  const [, , , route, slug] = process.argv;
  const result = await runSession(route, slug, async (t) => {
    await t.goto();
    const h = await t.heading();
    t.assert(h && h.trim().length > 0, `page heading present: ${h}`);
    const had = await t.clickSample();
    const settled = await t.waitSettled(45000);
    t.note(`settled: ${settled.kind}`);
    if (settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
    t.assert(settled.kind === 'output', 'produced output or download from sample');
    const dl = await t.saveDownloads();
    t.assert(dl.length > 0 || (settled.output || '').length > 0, 'non-empty result');
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  });
  process.exit(result.status === 'PASS' ? 0 : result.status === 'BLOCKED' ? 3 : 1);
} else if (mode === 'script') {
  const [, , , route, slug, scriptPath] = process.argv;
  const abs = path.isAbsolute(scriptPath) ? scriptPath : path.join(ROOT, scriptPath);
  const mod = await import(pathToFileURL(abs).href);
  const runner = mod.default || mod.run;
  if (typeof runner !== 'function') { console.error(`script ${scriptPath} must export default async function run(t)`); process.exit(4); }
  const result = await runSession(route, slug, runner);
  process.exit(result.status === 'PASS' ? 0 : result.status === 'BLOCKED' ? 3 : 1);
} else {
  console.error('usage: fixtures | sample <route> <slug> | script <route> <slug> <scriptPath>');
  process.exit(4);
}
