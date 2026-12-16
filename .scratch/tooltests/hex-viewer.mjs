import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/hex viewer/i.test(h), `heading is Hex Viewer: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"], textarea').count();
  t.assert(textareaCount > 0, `textarea input present (count=${textareaCount})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Hex Viewer/i }).count();
  t.assert(btnCount > 0, `primary "Hex Viewer" button present (count=${btnCount})`);

  const getOutput = async () => {
    const out = await t.outputText().catch(() => '');
    if (out && out.trim().length > 0) return out;
    const wb = t.page.locator('[data-wb-output]').first();
    if (await wb.count()) {
      const txt = await wb.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return await t.page.locator('body').innerText().catch(() => '');
  };

  const waitForIncludes = async (needles, ms = 20000) => {
    const list = Array.isArray(needles) ? needles : [needles];
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (list.every((n) => out.includes(n))) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom text use case (no file uploaded yet, so text is encoded)
  const custom = 'Order-7391-QA!'; // 14 printable chars, fits one 16-byte line
  const customBytes = Buffer.from(custom, 'utf8');
  const expectedHexLine = [...customBytes].map((b) => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`custom text: ${custom} len=${customBytes.length} expectedHex=${expectedHexLine}`);
  t.assert(customBytes.length === 14, `custom sanity length 14 (got ${customBytes.length})`);
  t.assert(expectedHexLine.startsWith('4f 72 64 65 72 2d 37 33 39 31'), 'expected hex sanity for Order-7391');

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  await t.page.waitForTimeout(300);
  await t.clickButton(/Hex Viewer/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (not placeholder/sample)
  let out1 = await waitForIncludes(['00000000', expectedHexLine, custom], 20000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ').slice(0, 1000)}`);
  t.assert(out1.length > 0, 'output non-empty after custom text Hex Viewer run');
  t.assert(/00000000/.test(out1), 'output starts with offset 00000000 for first line');
  t.assert(out1.includes(expectedHexLine), `output contains correct hex for custom text: ${expectedHexLine}`);
  t.assert(out1.includes(custom), 'output ASCII column contains the exact custom text Order-7391-QA!');

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  const combined1 = `${out1}\n${body1}`;
  t.assert(/14\s*byte/i.test(combined1), 'output/meta reports 14 bytes for custom text');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after custom text run${err1 ? ': ' + err1 : ''}`);

  // 2) PRIMARY file use case: upload real PNG fixture, file bytes should override text
  const pngBuf = fs.readFileSync(path.join(t.fixtures, 'sample.png'));
  const pngFirst16 = [...pngBuf.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`sample.png bytes=${pngBuf.length} first16=${pngFirst16}`);
  t.assert(pngBuf[0] === 0x89 && pngBuf[1] === 0x50 && pngBuf[2] === 0x4e && pngBuf[3] === 0x47, 'fixture sample.png has PNG magic');
  t.assert(pngFirst16.startsWith('89 50 4e 47 0d 0a 1a 0a'), 'fixture PNG first bytes are 89 50 4e 47 0d 0a 1a 0a');

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(500);
  await t.clickButton(/Hex Viewer/i);
  await t.page.waitForTimeout(500);

  let out2 = await waitForIncludes(['89 50 4e 47', 'IHDR'], 20000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ').slice(0, 1200)}`);
  t.assert(out2.includes(pngFirst16), `file output contains correct first-16-bytes hex for sample.png: ${pngFirst16}`);
  t.assert(out2.includes('89 50 4e 47'), 'file output contains PNG magic hex 89 50 4e 47');
  t.assert(out2.includes('IHDR'), 'file output ASCII column contains IHDR at bytes 12-15 of PNG');

  const body2 = await t.page.locator('body').innerText().catch(() => '');
  const combined2 = `${out2}\n${body2}`;
  const sizeStr = pngBuf.length.toLocaleString('en-US');
  t.assert(combined2.includes(sizeStr) || combined2.includes(String(pngBuf.length)), `file output/meta reports sample.png size ${sizeStr} bytes`);
  t.assert(!out2.includes(expectedHexLine) && !out2.includes(custom), 'file output does not retain stale custom-text hex/ascii (not stale)');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after PNG file run${err2 ? ': ' + err2 : ''}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
