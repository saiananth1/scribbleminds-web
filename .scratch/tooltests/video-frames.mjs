import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/video frame extractor/i.test(h), `heading is Video Frame Extractor: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `video file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/\.webm|\.mp4|video/i.test(accept || ''), `file accept covers video (.mp4/.webm): ${accept}`);

  const countInputCount = await t.page.locator('input[name="count"]').count();
  t.note(`input[name=count] count=${countInputCount}`);
  t.assert(countInputCount > 0, `count input present (count=${countInputCount})`);

  const hasAction = (await t.page.getByRole('button', { name: /Video Frame Extractor/i }).count()) > 0;
  t.assert(hasAction, 'primary Video Frame Extractor button present');

  // Generate our OWN realistic video (not Try sample): 480x270, ~2.2s WebM
  // with distinctive text, via canvas captureStream + MediaRecorder.
  let b64 = '';
  try {
    b64 = await t.page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 480; canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
      if (!mime || typeof MediaRecorder === 'undefined') return '';
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1200000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });
      const started = performance.now();
      const draw = () => {
        const el = (performance.now() - started) / 1000;
        const grad = ctx.createLinearGradient(0, 0, 480, 270);
        grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 30px sans-serif';
        ctx.fillText('Customer QA Frames 42', 36, 90);
        ctx.font = '400 20px monospace';
        ctx.fillText(`QA t = ${el.toFixed(1)}s`, 36, 130);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(60 + el * 120, 210, 18, 0, Math.PI * 2); ctx.fill();
        if (el < 2.2) requestAnimationFrame(draw); else rec.stop();
      };
      rec.start(100);
      draw();
      await stopped;
      const blob = new Blob(chunks, { type: mime });
      return await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.readAsDataURL(blob);
      });
    });
  } catch (e) {
    t.note(`video generation evaluate failed: ${String(e).slice(0, 200)}`);
  }
  if (!b64 || b64.length < 1000) {
    t.blocked(`browser cannot record a WebM custom video (MediaRecorder/canvas capture unavailable, b64 len=${b64 ? b64.length : 0})`);
    return;
  }
  const videoPath = path.join(t.fixtures, 'customer-qa-frames.webm');
  fs.writeFileSync(videoPath, Buffer.from(b64, 'base64'));
  const videoBytes = fs.statSync(videoPath).size;
  t.note(`generated custom video: ${videoPath} bytes=${videoBytes}`);
  t.assert(videoBytes > 5000, `custom generated WebM non-trivial (bytes=${videoBytes})`);
  // WebM magic sanity (EBML header 1A 45 DF A3)
  const head = fs.readFileSync(videoPath).subarray(0, 4);
  t.assert(head[0] === 0x1a && head[1] === 0x45, `custom WebM has EBML magic (${[...head].join(',')})`);

  // PRIMARY customer use case: upload own video, ask for exactly 3 frames (default is 6)
  await t.uploadFirst([videoPath]);
  await t.page.waitForTimeout(600);
  const labelAfterUpload = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  t.note(`file label after custom upload: ${labelAfterUpload}`);
  // label may show filename somewhere in body/file area; non-fatal if empty, checked via later output
  if (labelAfterUpload) {
    t.assert(/customer-qa-frames\.webm/i.test(labelAfterUpload), `file label shows uploaded custom filename: ${labelAfterUpload}`);
  }

  // Set count field to custom 3
  let countVal = '';
  try {
    await t.fill('count', '3');
    countVal = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill count via name failed: ${String(e).slice(0, 200)}`);
  }
  if (countVal !== '3') {
    // fallback: first number input
    try {
      const num = t.page.locator('input[type="number"]').first();
      await num.fill('3');
      countVal = await num.inputValue().catch(() => '');
      t.note(`fallback number fill countVal=${countVal}`);
    } catch (e) {
      t.note(`fallback number fill failed: ${String(e).slice(0, 200)}`);
    }
  }
  t.assert(countVal === '3', `count field set to custom 3 (got "${countVal}")`);

  await t.clickButton(/Video Frame Extractor/i);

  // Poll until output reflects OUR custom input (3 frames), not placeholder/default 6.
  // waitSettled can false-positive on placeholder, so poll manually up to 90s.
  let outText = '';
  let metaText = '';
  let errText = '';
  let produced = false;
  for (let i = 0; i < 120; i++) {
    await t.page.waitForTimeout(500);
    outText = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    errText = await t.errorText().catch(() => '');
    const combined = `${outText} ${metaText || ''}`;
    if (/Extracted 3 frame\(s\)/i.test(combined)) { produced = true; break; }
    if (errText) break;
    // also check body as fallback
    if (i % 10 === 9) {
      const body = await t.page.locator('body').innerText().catch(() => '');
      if (/Extracted 3 frame\(s\)/i.test(body)) { produced = true; outText = body; break; }
    }
  }
  if (!produced && !errText) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (/Extracted 3 frame\(s\)/i.test(body)) { produced = true; if (!outText) outText = body; }
    t.note(`body excerpt: ${body.slice(0, 1200).replace(/\s+/g, ' ')}`);
  }
  const fullOut = `${outText} ${metaText || ''}`;
  t.note(`polled produced=${produced} err=${errText} out=${fullOut.slice(0, 400)}`);
  if (errText) {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(produced, 'tool produced Extracted 3 frame(s) output for custom video');
  t.assert(/Extracted 3 frame\(s\) evenly across \d+\.\d+s/i.test(fullOut), `output meta says Extracted 3 frame(s) evenly across <duration>s: ${fullOut.slice(0, 300)}`);
  t.assert(!/Extracted 6 frame/i.test(fullOut), 'output is not default 6-frame placeholder result');

  // Inspect download links present in UI
  const linkInfo = await t.page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a')];
    return anchors.map((a) => ({
      text: (a.textContent || '').trim().slice(0, 120),
      download: a.getAttribute('download') || '',
      hrefPrefix: (a.getAttribute('href') || '').slice(0, 30),
    })).filter((x) => x.download || /download/i.test(x.text) || x.hrefPrefix.startsWith('blob:'));
  }).catch(() => []);
  t.note(`download links: ${JSON.stringify(linkInfo)}`);
  const frameLinks = linkInfo.filter((x) => /customer-qa-frames-frame-\d+\.png/i.test(x.download || x.text));
  t.assert(frameLinks.length >= 3 || linkInfo.length >= 3, `at least 3 frame download links present (frameLinks=${frameLinks.length} allDownloadLinks=${linkInfo.length})`);
  if (frameLinks.length) {
    t.assert(/frame-1\.png/i.test(frameLinks.map(x=>x.download+x.text).join(' ')), 'frame-1 link present');
    t.assert(/frame-3\.png/i.test(frameLinks.map(x=>x.download+x.text).join(' ')), 'frame-3 link present');
  }

  // Click download links (try each a[download] blob link, fallback to harness helper)
  let clickedCount = 0;
  const dlLocator = t.page.locator('a[download]');
  const dlCount = await dlLocator.count().catch(() => 0);
  t.note(`a[download] count=${dlCount}`);
  if (dlCount > 0) {
    const toClick = Math.min(dlCount, 3);
    for (let i = 0; i < toClick; i++) {
      try {
        await dlLocator.nth(i).click({ timeout: 5000 });
        clickedCount++;
        await t.page.waitForTimeout(700);
      } catch (e) {
        t.note(`click a[download] nth=${i} failed: ${String(e).slice(0, 200)}`);
        break;
      }
    }
  }
  if (clickedCount === 0) {
    const clicked = await t.clickDownloadLink();
    t.assert(clicked, 'download link clicked (fallback)');
    if (clicked) clickedCount = 1;
  } else {
    t.assert(clickedCount > 0, `download link(s) clicked (count=${clickedCount})`);
  }
  await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 1000), `all downloads non-empty >1000 bytes (${saved.map(d=>d.bytes).join(',')})`);
    t.assert(saved.every((d) => d.magic === 'png'), `all downloads magic png (${saved.map(d=>d.magic).join(',')})`);
    t.assert(saved.some((d) => /customer-qa-frames-frame-1\.png/i.test(d.name)), `first frame filename customer-qa-frames-frame-1.png present (${saved.map(d=>d.name).join(',')})`);
    // If UI offered 3 frames, expect 3 downloads when all clicks succeeded
    if (clickedCount >= 3) {
      t.assert(saved.length >= 3, `3 frame downloads captured (count=${saved.length})`);
      t.assert(saved.some((d) => /frame-3\.png/i.test(d.name)), `frame-3 download present (${saved.map(d=>d.name).join(',')})`);
    }
  }
}
