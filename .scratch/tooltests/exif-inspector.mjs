export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/EXIF/i.test(h) && /Metadata/i.test(h), `heading mentions EXIF & Metadata Viewer: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose an image file/i.test(body0), 'page shows Choose an image file control/label');
  t.assert(/Inspect Metadata/i.test(body0), 'page shows Inspect Metadata primary action');

  const fileCount = await t.page.locator('input[type="file"]').count().catch(() => 0);
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Build a custom realistic JPEG: start from fixture photo.jpg (320x200),
  // splice in a known APP1 EXIF segment and a COM comment right after SOI.
  const fs = await import('node:fs');
  const path = await import('node:path');
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg starts with JPEG SOI');

  function jpegSegment(marker, payload) {
    const len = payload.length + 2;
    const head = Buffer.from([0xff, marker, (len >> 8) & 0xff, len & 0xff]);
    return Buffer.concat([head, payload]);
  }
  const exifPayload = Buffer.concat([
    Buffer.from('Exif', 'ascii'),
    Buffer.from([0, 0]),
    Buffer.from('QA-CAMERA-MODEL-X100 LEGO-EXIF', 'ascii'),
  ]);
  const commentText = 'QA-CUSTOM-COMMENT-12345 sunrise-at-coast';
  const app1 = jpegSegment(0xe1, exifPayload);
  const com = jpegSegment(0xfe, Buffer.from(commentText, 'ascii'));
  const crafted = Buffer.concat([src.subarray(0, 2), app1, com, src.subarray(2)]);
  const craftedPath = path.join(t.fixtures, 'custom-exif-qa.jpg');
  fs.writeFileSync(craftedPath, crafted);
  t.assert(crafted.length === src.length + app1.length + com.length && crafted.length > src.length,
    `crafted JPEG larger than original (${crafted.length} vs ${src.length})`);
  t.note(`crafted ${craftedPath} bytes=${crafted.length}`);

  // Primary customer flow: upload custom file, click primary action.
  await t.uploadFirst(craftedPath);
  await t.page.waitForTimeout(500);
  await t.clickButton(/Inspect Metadata/i);
  const settled = await t.waitSettled(20000);
  t.note(`settled1 kind=${settled.kind} error=${settled.error || ''}`);
  const out1 = (await t.outputText()) || '';
  const body1 = await t.page.locator('body').innerText().catch(() => '');
  const combined1 = `${out1}\n${settled.output || ''}\n${body1}`;
  t.note(`output1: ${out1.slice(0, 800)}`);
  t.assert(settled.kind !== 'error', `no tool error on custom EXIF JPEG (kind=${settled.kind})`);
  t.assert(/custom-exif-qa\.jpg/.test(combined1), 'output names uploaded custom-exif-qa.jpg');
  t.assert(/320\s*[×x]\s*200/.test(combined1), 'output reports 320 × 200 dimensions for photo.jpg');
  t.assert(/APP1 EXIF segment/.test(combined1), 'output detects APP1 EXIF segment we inserted');
  t.assert(/QA-CUSTOM-COMMENT-12345/.test(combined1), 'output surfaces inserted COM comment text');
  t.assert(/COM JPEG Comment/.test(combined1), 'output labels COM JPEG Comment segment');
  t.assert(new RegExp(`${crafted.length.toLocaleString('en-US')}\\s*bytes`).test(combined1) || combined1.includes(`${crafted.length} bytes`) || /Size:/.test(combined1),
    `output reports file size line (crafted=${crafted.length} bytes)`);
  t.assert(/Metadata segments:/.test(combined1), 'output has Metadata segments section');

  // Secondary semantic check: plain fixture photo.jpg has no EXIF/COM segments.
  await t.uploadFirst('photo.jpg');
  await t.page.waitForTimeout(500);
  await t.clickButton(/Inspect Metadata/i);
  const settled2 = await t.waitSettled(20000);
  t.note(`settled2 kind=${settled2.kind} error=${settled2.error || ''}`);
  const out2 = (await t.outputText()) || '';
  const body2 = await t.page.locator('body').innerText().catch(() => '');
  const combined2 = `${out2}\n${settled2.output || ''}\n${body2}`;
  t.note(`output2: ${out2.slice(0, 800)}`);
  t.assert(settled2.kind !== 'error', `no tool error on plain photo.jpg (kind=${settled2.kind})`);
  t.assert(/photo\.jpg/.test(combined2), 'second output names photo.jpg');
  t.assert(/320\s*[×x]\s*200/.test(combined2), 'second output reports 320 × 200 dimensions');
  // Plain fixture JPEG carries an APP2 ICC segment but no EXIF/COM we inserted.
  t.assert(/APP2 ICC Profile/.test(out2), 'second output correctly reports APP2 ICC segment in plain JPEG');
  t.assert(!/APP1 EXIF segment/.test(out2) && !/QA-CUSTOM-COMMENT/.test(out2),
    'second output has no APP1 EXIF or custom COM from first file (no stale result)');
}
