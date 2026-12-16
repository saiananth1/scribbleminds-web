import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Media File Inspector/i.test(h || ''), `heading is Media File Inspector: ${h}`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  t.assert((await t.page.getByRole('button', { name: /Inspect Media/i }).count()) > 0, 'primary Inspect Media button present');
  t.assert((await t.page.getByRole('button', { name: /Try sample/i }).count()) > 0, 'Try sample button present');
  const body0 = await t.page.locator('body').innerText();
  t.assert(/Choose audio or video file/i.test(body0), 'choose audio/video file label present');
  // accept attr should cover audio/video
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept');
  t.note(`accept=${accept}`);
  t.assert(/audio\/\*/.test(accept || '') && /video\/\*/.test(accept || ''), `file accept covers audio/* and video/*: ${accept}`);

  // PRIMARY custom use case: generate my own realistic voice-note WAV (2.0s, 22050 Hz mono)
  // 44 header + 44100 samples * 2 bytes = 88244 bytes => 86.2 KB, duration 2.000s
  const sr = 22050;
  const seconds = 2;
  const len = sr * seconds;
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const time = i / sr;
    const env = Math.min(1, i / 800, (len - i) / 800);
    const freq = time < 1 ? 440 : 660;
    const v = Math.sin(2 * Math.PI * freq * time) * 0.45 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  const customName = 'voicenote-meeting.wav';
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, buf);
  const expectedKB = `${(buf.length / 1024).toFixed(1)} KB`;
  t.note(`custom ${customName} bytes=${buf.length} expectedKB=${expectedKB} duration=${seconds}.000s`);
  t.assert(buf.length === 88244, `custom wav synthetic size is 88244 bytes (got ${buf.length})`);
  t.assert(expectedKB === '86.2 KB', `expected size text is 86.2 KB (got ${expectedKB})`);

  const waitForFilename = async (name, label) => {
    let out = '';
    for (let i = 0; i < 60; i++) {
      out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      t.note(`${label} poll${i} meta=${meta} outSnippet=${(out || '').slice(0, 200).replace(/\s+/g, ' ')}`);
      if (out && out.includes(name) && !/Enter input or click Try sample/i.test(out)) return out;
      await t.page.waitForTimeout(500);
      const err = await t.errorText();
      if (err) { t.note(`error seen: ${err}`); break; }
    }
    return out;
  };

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(400);
  const labelAfterUpload = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  t.note(`file label after custom upload: ${labelAfterUpload}`);
  t.assert(/voicenote-meeting\.wav/.test(labelAfterUpload || ''), `file label shows uploaded custom filename: ${labelAfterUpload}`);

  await t.clickButton(/Inspect Media/i);
  const out1 = await waitForFilename(customName, 'custom');
  t.note(`output1: ${out1.slice(0, 1000)}`);
  const meta1 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta1: ${meta1}`);
  t.assert(!/Enter input or click Try sample/i.test(out1), 'custom output is not just placeholder');
  t.assert(out1.includes(customName), 'output1 contains custom filename voicenote-meeting.wav');
  t.assert(/Filename/i.test(out1) && /Track Kind/i.test(out1) && /Duration/i.test(out1), 'output1 has Filename/Duration/Track Kind rows');
  t.assert(/2\.000 seconds/i.test(out1), 'output1 duration is exactly 2.000 seconds');
  t.assert(/Audio only/i.test(out1), 'output1 Track Kind is Audio only');
  t.assert(out1.includes(expectedKB), `output1 size is ${expectedKB}`);
  t.assert(/audio\/(wav|x-wav)/i.test(out1) || /Type\s+Unknown/i.test(out1), `output1 Type row shows wav audio type (or Unknown fallback): ${out1.slice(0, 300)}`);
  t.assert(/voicenote-meeting\.wav/.test(meta1 || '') && /2\.00s/.test(meta1 || ''), `meta line shows filename and 2.00s: ${meta1}`);
  const err1 = await t.errorText();
  t.assert(!err1, `no tool error after custom inspect (err="${err1}")`);

  // SECOND realistic check: shipped fixture sample.wav (1.2s, 52964 bytes => 51.7 KB)
  const fixPath = path.join(t.fixtures, 'sample.wav');
  const fixBuf = fs.readFileSync(fixPath);
  const fixKB = `${(fixBuf.length / 1024).toFixed(1)} KB`;
  t.note(`fixture sample.wav bytes=${fixBuf.length} expectedKB=${fixKB}`);
  await t.uploadFirst(['sample.wav']);
  await t.page.waitForTimeout(400);
  await t.clickButton(/Inspect Media/i);
  const out2 = await waitForFilename('sample.wav', 'fixture');
  t.note(`output2: ${out2.slice(0, 1000)}`);
  const meta2 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta2: ${meta2}`);
  t.assert(out2.includes('sample.wav'), 'output2 contains filename sample.wav');
  t.assert(/1\.200 seconds/i.test(out2), 'output2 duration is exactly 1.200 seconds');
  t.assert(/Audio only/i.test(out2), 'output2 Track Kind is Audio only');
  t.assert(out2.includes(fixKB), `output2 size is ${fixKB}`);
  t.assert(/sample\.wav/.test(meta2 || '') && /1\.20s/.test(meta2 || ''), `meta2 shows sample.wav and 1.20s: ${meta2}`);

  const dl = await t.saveDownloads();
  t.note(`downloads (none expected, rows-only tool): ${JSON.stringify(dl)}`);
}
