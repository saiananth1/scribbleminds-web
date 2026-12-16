import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/File Type Detector/i.test(h || ''), `heading is File Type Detector: ${h}`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);

  const buttons = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons: ${JSON.stringify(buttons.map((b) => b.trim()))}`);
  t.assert(buttons.some((b) => /File Type Detector/i.test(b)), 'primary action button "File Type Detector" present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Identify a file by its contents/i.test(bodyText) || /contents, not its name/i.test(bodyText), 'intro copy about identifying by contents present');

  async function getOut() {
    let out = await t.outputText().catch(() => '');
    if (!out || out.length < 20) out = await t.page.locator('body').innerText().catch(() => '');
    return out || '';
  }

  async function pollFor(predicate, label, timeoutMs = 30000) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`${label}: error seen: ${err}`); return { out: last, error: err }; }
      last = await getOut();
      if (predicate(last)) return { out: last, error: '' };
      await t.page.waitForTimeout(500);
    }
    t.note(`${label}: timeout; last output excerpt: ${last.slice(0, 800)}`);
    return { out: last, error: 'timeout' };
  }

  function hexOf(buf) {
    return [...buf.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
  }

  // ---- Case 1 (PRIMARY custom): real PDF bytes disguised with a .txt name ----
  // Customer scenario: "this invoice-notes.txt won't open in Notepad — what is it really?"
  const pdfSrc = fs.readFileSync(path.join(t.fixtures, 'sample.pdf'));
  const case1Name = 'ftd-disguised-invoice.txt';
  const case1Path = path.join(t.fixtures, case1Name);
  fs.writeFileSync(case1Path, pdfSrc);
  const pdfHex = hexOf(pdfSrc);
  t.note(`case1 pdf-as-txt size=${pdfSrc.length} hex=${pdfHex} magic0-3=${pdfSrc.subarray(0,4).toString()}`);
  t.assert(pdfSrc.subarray(0, 4).toString() === '%PDF', 'fixture source really is PDF (%PDF header)');

  await t.uploadFirst([case1Path]);
  await t.page.waitForTimeout(500);
  await t.clickButton(/File Type Detector/i);
  const r1 = await pollFor(
    (out) => out.includes(case1Name) && /PDF Document/i.test(out) && out.includes('application/pdf'),
    'case1 pdf-as-txt'
  );
  t.note(`case1 output: ${r1.out.slice(0, 1000)}`);
  t.assert(!r1.error, `case1 no tool error/timeout (error=${r1.error || 'none'})`);
  t.assert(r1.out.includes(case1Name), 'case1 output contains disguised filename');
  t.assert(/PDF Document/i.test(r1.out), 'case1 detects PDF Document from magic bytes despite .txt name');
  t.assert(r1.out.includes('application/pdf'), 'case1 detected MIME application/pdf despite .txt name');
  t.assert(r1.out.includes(pdfHex), `case1 output shows correct PDF magic hex (${pdfHex})`);
  t.assert(r1.out.includes(`${pdfSrc.length.toLocaleString('en-US')} bytes`) || r1.out.includes(String(pdfSrc.length)), `case1 output shows exact PDF size ${pdfSrc.length} bytes`);

  // ---- Case 2: real JPEG bytes disguised with a .png name ----
  const jpgSrc = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
  const case2Name = 'ftd-disguised-receipt.png';
  const case2Path = path.join(t.fixtures, case2Name);
  fs.writeFileSync(case2Path, jpgSrc);
  const jpgHex = hexOf(jpgSrc);
  t.note(`case2 jpg-as-png size=${jpgSrc.length} hex=${jpgHex} bytes0-1=${jpgSrc[0].toString(16)},${jpgSrc[1].toString(16)}`);
  t.assert(jpgSrc[0] === 0xff && jpgSrc[1] === 0xd8, 'fixture source really is JPEG (FF D8 header)');

  await t.uploadFirst([case2Path]);
  await t.page.waitForTimeout(500);
  await t.clickButton(/File Type Detector/i);
  const r2 = await pollFor(
    (out) => out.includes(case2Name) && /JPEG Image/i.test(out) && out.includes('image/jpeg') && !/PDF Document/i.test(out),
    'case2 jpg-as-png'
  );
  t.note(`case2 output: ${r2.out.slice(0, 1000)}`);
  t.assert(!r2.error, `case2 no tool error/timeout (error=${r2.error || 'none'})`);
  t.assert(r2.out.includes(case2Name), 'case2 output contains disguised filename');
  t.assert(/JPEG Image/i.test(r2.out), 'case2 detects JPEG Image from magic bytes despite .png name');
  t.assert(r2.out.includes('image/jpeg'), 'case2 detected MIME image/jpeg despite .png name');
  t.assert(r2.out.includes(jpgHex), `case2 output shows correct JPEG magic hex (${jpgHex})`);
  t.assert(r2.out.includes(`${jpgSrc.length.toLocaleString('en-US')} bytes`) || r2.out.includes(String(jpgSrc.length)), `case2 output shows exact JPEG size ${jpgSrc.length} bytes`);

  // ---- Case 3: real WAV bytes disguised with a .txt name ----
  const wavSrc = fs.readFileSync(path.join(t.fixtures, 'sample.wav'));
  const case3Name = 'ftd-voicenote.txt';
  const case3Path = path.join(t.fixtures, case3Name);
  fs.writeFileSync(case3Path, wavSrc);
  const wavHex = hexOf(wavSrc);
  t.note(`case3 wav-as-txt size=${wavSrc.length} hex=${wavHex} riff=${wavSrc.subarray(0,4).toString()}/${wavSrc.subarray(8,12).toString()}`);
  t.assert(wavSrc.subarray(0, 4).toString() === 'RIFF' && wavSrc.subarray(8, 12).toString() === 'WAVE', 'fixture source really is WAV (RIFF/WAVE header)');

  await t.uploadFirst([case3Path]);
  await t.page.waitForTimeout(500);
  await t.clickButton(/File Type Detector/i);
  const r3 = await pollFor(
    (out) => out.includes(case3Name) && /WAV Audio/i.test(out) && out.includes('audio/wav'),
    'case3 wav-as-txt'
  );
  t.note(`case3 output: ${r3.out.slice(0, 1000)}`);
  t.assert(!r3.error, `case3 no tool error/timeout (error=${r3.error || 'none'})`);
  t.assert(r3.out.includes(case3Name), 'case3 output contains disguised filename');
  t.assert(/WAV Audio/i.test(r3.out), 'case3 detects WAV Audio from RIFF/WAVE header despite .txt name');
  t.assert(r3.out.includes('audio/wav'), 'case3 detected MIME audio/wav despite .txt name');
  t.assert(r3.out.includes(wavHex), `case3 output shows correct RIFF magic hex (${wavHex})`);

  const dl = await t.saveDownloads();
  t.note(`downloads (none expected, text-result tool): ${JSON.stringify(dl)}`);
}
