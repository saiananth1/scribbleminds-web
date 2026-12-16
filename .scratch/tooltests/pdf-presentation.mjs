import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = []; const contentIds = [];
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

async function pollCounter(t, expected, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const txt = await t.page.locator('#studio-pdf-presentation [data-counter]').textContent().catch(() => '');
    if ((txt || '').trim() === expected) return txt.trim();
    await t.page.waitForTimeout(300);
  }
  return (await t.page.locator('#studio-pdf-presentation [data-counter]').textContent().catch(() => ''))?.trim() || '';
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Presentation/i.test(h || ''), `page heading is PDF Presentation: ${h}`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Choose a PDF|Drop a PDF here/i.test(bodyText), 'drop/choose PDF control visible');
  const fsBtnCountPre = await t.page.locator('#studio-pdf-presentation [data-action="fullscreen"]').count();
  t.assert(fsBtnCountPre === 1, 'Present Fullscreen control present in DOM (revealed after PDF opens)');
  t.assert(/Arrow keys/.test(bodyText), 'keyboard navigation hint present');

  // Custom realistic 3-slide deck generated in-script (not the generic sample fixture)
  const customName = 'custom-present-qa9182-deck.pdf';
  const customPath = path.join(t.fixtures, customName);
  writePdf(customPath, [
    'QA Deck Slide One Agenda',
    'QA Deck Slide Two Results 9182',
    'QA Deck Slide Three Thanks',
  ]);
  const firstBytes = fs.readFileSync(customPath).subarray(0, 4).toString();
  t.assert(firstBytes === '%PDF', `custom generated file is a valid PDF (magic ${firstBytes})`);
  t.note(`custom pdf: ${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);

  const c1 = await pollCounter(t, 'Slide 1 / 3');
  t.assert(c1 === 'Slide 1 / 3', `counter shows Slide 1 / 3 after opening custom deck (got: ${c1})`);

  const status = await t.page.locator('#studio-pdf-presentation [data-status]').textContent().catch(() => '');
  t.note(`status after open: ${status}`);
  t.assert(/Presenting/.test(status || '') && /3 slides/.test(status || ''), `status reports presenting custom file with 3 slides: ${status}`);

  const stageVisible = await t.page.locator('#studio-pdf-presentation [data-stage]').isVisible().catch(() => false);
  t.assert(stageVisible, 'presentation stage visible after upload');

  const canvasCount = await t.page.locator('#studio-pdf-presentation [data-slide] canvas').count();
  t.assert(canvasCount >= 1, `rendered slide canvas present (count=${canvasCount})`);
  const box = canvasCount ? await t.page.locator('#studio-pdf-presentation [data-slide] canvas').first().boundingBox().catch(() => null) : null;
  t.assert(!!box && box.width > 50 && box.height > 50, `slide canvas has real size: ${JSON.stringify(box)}`);

  const prevDisabledAt1 = await t.page.locator('#studio-pdf-presentation [data-action="prev"]').isDisabled().catch(() => false);
  t.assert(prevDisabledAt1 === true, 'Previous disabled on slide 1');

  // Next button -> slide 2
  await t.page.getByRole('button', { name: /Next/i }).first().click();
  const c2 = await pollCounter(t, 'Slide 2 / 3');
  t.assert(c2 === 'Slide 2 / 3', `Next button advances to Slide 2 / 3 (got: ${c2})`);
  const canvas2 = await t.page.locator('#studio-pdf-presentation [data-slide] canvas').count();
  t.assert(canvas2 >= 1, 'canvas still rendered on slide 2');

  // Next -> slide 3, Next disabled
  await t.page.getByRole('button', { name: /Next/i }).first().click();
  const c3 = await pollCounter(t, 'Slide 3 / 3');
  t.assert(c3 === 'Slide 3 / 3', `Next button advances to Slide 3 / 3 (got: ${c3})`);
  const nextDisabledAt3 = await t.page.locator('#studio-pdf-presentation [data-action="next"]').isDisabled().catch(() => false);
  t.assert(nextDisabledAt3 === true, 'Next disabled on final slide 3');

  // Keyboard navigation: focus stage, ArrowLeft -> slide 2
  await t.page.locator('#studio-pdf-presentation [data-stage]').focus().catch(async () => {
    await t.page.locator('#studio-pdf-presentation [data-stage]').click();
  });
  await t.page.keyboard.press('ArrowLeft');
  const cKb1 = await pollCounter(t, 'Slide 2 / 3');
  t.assert(cKb1 === 'Slide 2 / 3', `ArrowLeft keyboard moves back to Slide 2 / 3 (got: ${cKb1})`);

  await t.page.keyboard.press('ArrowRight');
  const cKb2 = await pollCounter(t, 'Slide 3 / 3');
  t.assert(cKb2 === 'Slide 3 / 3', `ArrowRight keyboard moves forward to Slide 3 / 3 (got: ${cKb2})`);

  // Previous button -> slide 2
  await t.page.getByRole('button', { name: /Previous/i }).first().click();
  const cPrev = await pollCounter(t, 'Slide 2 / 3');
  t.assert(cPrev === 'Slide 2 / 3', `Previous button returns to Slide 2 / 3 (got: ${cPrev})`);

  // Present Fullscreen: should either enter fullscreen on stage or report gracefully
  await t.page.getByRole('button', { name: /Present Fullscreen/i }).first().click().catch((e) => t.note(`fullscreen click err ${e}`));
  await t.page.waitForTimeout(1200);
  const fsState = await t.page.evaluate(() => ({
    hasFs: !!document.fullscreenElement,
    fsId: document.fullscreenElement ? (document.fullscreenElement.id || document.fullscreenElement.getAttribute('data-stage') !== null ? 'stage' : document.fullscreenElement.tagName) : '',
    fsClass: document.fullscreenElement ? document.fullscreenElement.className : '',
  })).catch(() => ({}));
  const statusAfterFs = await t.page.locator('#studio-pdf-presentation [data-status]').textContent().catch(() => '');
  t.note(`fullscreen state=${JSON.stringify(fsState)} status=${statusAfterFs}`);
  t.assert(!!fsState.hasFs || /Fullscreen unavailable/i.test(statusAfterFs || ''), `Present Fullscreen enters fullscreen or reports unavailable gracefully: ${JSON.stringify(fsState)} / ${statusAfterFs}`);

  if (fsState.hasFs) {
    // counter should still be readable in fullscreen
    const cFs = await pollCounter(t, 'Slide 2 / 3', 8000).catch(() => '');
    t.note(`counter in fullscreen poll: ${cFs}`);
    await t.page.keyboard.press('Escape').catch(() => {});
    await t.page.evaluate(() => document.exitFullscreen && document.exitFullscreen()).catch(() => {});
    await t.page.waitForTimeout(800);
  }

  const cAfter = await pollCounter(t, 'Slide 2 / 3', 8000);
  // After fullscreen exit handler re-renders current page; accept 2/3 (or any valid Slide x/3 if re-render timing differed, but we poll specifically)
  t.assert(cAfter === 'Slide 2 / 3', `after fullscreen/exit counter still Slide 2 / 3 (got: ${cAfter})`);
  const canvasAfter = await t.page.locator('#studio-pdf-presentation [data-slide] canvas').count();
  t.assert(canvasAfter >= 1, 'canvas still present after fullscreen exit');

  const shot = await t.screenshot();
  t.note(`screenshot: ${shot}`);
}
