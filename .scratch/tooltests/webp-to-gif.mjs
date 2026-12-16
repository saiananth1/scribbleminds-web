import fs from 'node:fs';
import path from 'node:path';

function webpDims(buf) {
  if (!buf || buf.length < 21 || buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WEBP') return null;
  const chunk = buf.subarray(12, 16).toString();
  try {
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { chunk, w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const v = buf.readUInt32LE(21);
      return { chunk, w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { chunk, w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    }
  } catch {}
  return { chunk, w: null, h: null };
}

export default async function run(t) {
  const SRC_W = 320, SRC_H = 200;
  const EXP_W = 160, EXP_H = 100;
  const customName = 'custom-webp-to-gif-qa7741.webp';
  const customBase = 'custom-webp-to-gif-qa7741';
  const customPath = path.join(t.fixtures, customName);

  // 1) Page loads with right heading/controls
  await t.goto();
  await t.page.waitForTimeout(800);
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert webp to gif/i.test(h), `heading is "Convert WebP to GIF" (got: ${h})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `WebP file picker present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/webp/i.test(accept || ''), `file input accepts WebP: ${accept}`);
  const btnText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.note(`primary button [data-run] text: ${(btnText || '').trim()}`);
  const convertBtnCount = await t.page.getByRole('button', { name: /convert webp to gif/i }).count().catch(() => 0);
  t.assert(convertBtnCount > 0 || /convert webp to gif/i.test(btnText || ''), `primary "Convert WebP to GIF" button present (roleCount=${convertBtnCount}, data-run=${(btnText || '').trim()})`);

  // 2) Generate a REAL custom WebP input in-page via canvas (distinct 320x200, not Try sample / not sample.webp)
  const webpB64 = await t.page.evaluate(async ([w, hgt]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, hgt);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 34px sans-serif';
    ctx.fillText('WEBP QA7741', 24, 84);
    ctx.fillStyle = '#111827'; ctx.fillRect(0, hgt - 36, w, 36);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 52, hgt - 52, 26, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return '';
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }, [SRC_W, SRC_H]).catch((e) => { t.note(`canvas webp gen error: ${String(e).slice(0, 300)}`); return ''; });

  t.assert(!!webpB64, 'generated custom WebP base64 from canvas (browser webp encoder)');
  if (!webpB64) return;
  const webpBuf = Buffer.from(webpB64, 'base64');
  fs.writeFileSync(customPath, webpBuf);
  const isWebp = webpBuf.length > 12 && webpBuf.subarray(0, 4).toString() === 'RIFF' && webpBuf.subarray(8, 12).toString() === 'WEBP';
  t.assert(isWebp, `custom input is real WebP (RIFF/WEBP, ${webpBuf.length} bytes) at ${customPath}`);
  t.assert(webpBuf.length > 500, `custom WebP non-empty (${webpBuf.length} bytes)`);
  if (!isWebp) return;
  const srcDims = webpDims(webpBuf);
  t.note(`custom WebP dims parse: ${JSON.stringify(srcDims)}`);
  if (srcDims && srcDims.w) {
    t.assert(srcDims.w === SRC_W && srcDims.h === SRC_H, `custom WebP source is ${SRC_W}x${SRC_H} (chunk=${srcDims.chunk}, got ${srcDims.w}x${srcDims.h})`);
  } else {
    t.assert(false, `custom WebP dimensions parseable (got ${JSON.stringify(srcDims)})`);
  }

  // 3) Upload OWN custom WebP like a customer
  await t.uploadFirst([customPath]);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const txt = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (txt.includes(customName)) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom WebP filename is shown/recognized');

  // Custom customer action: resize to exactly half 160x100 (fields may appear after upload)
  let hasWidth = 0, hasHeight = 0;
  for (let i = 0; i < 20; i++) {
    hasWidth = await t.page.locator('input[name="width"]').count().catch(() => 0);
    hasHeight = await t.page.locator('input[name="height"]').count().catch(() => 0);
    if (hasWidth > 0 && hasHeight > 0) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`width/height fields w=${hasWidth} h=${hasHeight}`);
  t.assert(hasWidth > 0 && hasHeight > 0, 'width and height resize fields present after upload');
  let expectedW = SRC_W, expectedH = SRC_H;
  if (hasWidth > 0 && hasHeight > 0) {
    await t.fill('width', String(EXP_W));
    await t.fill('height', String(EXP_H));
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.assert(wVal === String(EXP_W) && hVal === String(EXP_H), `custom resize fields set to ${EXP_W}x${EXP_H} (${wVal}x${hVal})`);
    if (wVal === String(EXP_W) && hVal === String(EXP_H)) { expectedW = EXP_W; expectedH = EXP_H; }
  }

  const convertCount = await t.page.getByRole('button', { name: /convert webp to gif/i }).count().catch(() => 0);
  t.assert(convertCount > 0, `Convert WebP to GIF button present after upload (count=${convertCount})`);

  // 4) Run primary action
  const downloadsBefore = t.downloads.length;
  await t.clickButton(/convert webp to gif/i);
  t.note('clicked Convert WebP to GIF');

  // Poll until download link reflects OUR custom input (avoid waitSettled placeholder false-positive)
  let settledKind = 'timeout';
  let lastError = '';
  let dlInfo = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    dlInfo = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { text: (a.textContent || '').trim(), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    if (dlInfo && (/\.gif/i.test(dlInfo.text) || /\.gif/i.test(dlInfo.download))) {
      settledKind = 'output';
      // require our filename in link/body if present; give brief grace then accept gif link
      if (dlInfo.text.includes(customBase) || dlInfo.download.includes(customBase)) break;
      const bodyNow = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (bodyNow.includes(customBase) && /\.gif/i.test(bodyNow)) break;
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} dl=${JSON.stringify(dlInfo)} expected=${expectedW}x${expectedH}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared for custom GIF (settled=${settledKind})`);
  if (settledKind !== 'output') {
    const bodyNow = await t.page.locator('body').innerText().catch(() => '');
    t.note(`body snippet on failure: ${bodyNow.slice(0, 1000).replace(/\s+/g, ' ')}`);
    return;
  }

  // 5) Download and verify semantically: GIF magic + filename + header dimensions
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  for (let i = 0; i < 30 && t.downloads.length <= downloadsBefore; i++) await t.page.waitForTimeout(500);
  t.assert(t.downloads.length > downloadsBefore, `GIF download captured (${t.downloads.length} total)`);

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  const gifDls = saved.filter((d) => /\.gif$/i.test(d.name || '') && d.bytes > 0);
  t.assert(gifDls.length > 0, 'GIF download captured (.gif, non-empty)');
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  if (gifDls.length) {
    const d = gifDls[gifDls.length - 1];
    t.assert(d.bytes > 100, `GIF download non-empty (${d.bytes} bytes, name=${d.name})`);
    t.assert(d.name.includes(customBase), `download filename derived from custom input ${customBase}.gif (got ${d.name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'webp-to-gif', d.name);
    t.assert(fs.existsSync(dlPath), `saved GIF exists on disk: ${dlPath}`);
    if (fs.existsSync(dlPath)) {
      const gif = fs.readFileSync(dlPath);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === expectedW && gh === expectedH, `GIF dimensions are expected ${expectedW}x${expectedH} (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${d.name}`);
    }
  }
}
