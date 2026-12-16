export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/DTMF/i.test(h), `heading is DTMF Telephone Tone Generator: ${h}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Digits/i.test(bodyText), 'digits control present');
  t.assert(/Generate DTMF/i.test(bodyText), 'Generate DTMF action present');

  const counts = await t.page.evaluate(() => {
    const c = (name) => document.querySelectorAll(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).length;
    return { digits: c('digits') };
  });
  t.note(`field counts: ${JSON.stringify(counts)}`);
  t.assert(counts.digits === 1, 'digits field exists');

  // PRIMARY real use case: dial a realistic toll-free number ending with #
  const custom = '18005550142#';
  try {
    await t.fill('digits', custom);
  } catch (e) {
    t.note(`t.fill(digits) failed fallback fillFirstInput: ${e.message}`);
    await t.fillFirstInput(custom);
  }

  const val = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="digits"]');
    return el ? el.value : '';
  });
  t.note(`filled digits value: ${val}`);
  t.assert(val === custom, `digits filled with custom ${custom} (got ${val})`);

  // Run the tool the way a customer would
  await t.clickButton(/Generate DTMF/i);

  // Poll until output semantically reflects the custom sequence
  let output = '';
  let found = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (output.includes(`Generated DTMF sequence for "${custom}"`)) { found = true; break; }
    const settled = await t.waitSettled(1000).catch(() => null);
    if (settled && settled.kind === 'error') break;
  }
  t.note(`output found custom sequence: ${found}`);
  t.note(`output snippet: ${output.slice(0, 800)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error shown: ${err}`);
  t.assert(found, `output contains Generated DTMF sequence for "${custom}"`);

  // Also check harness output element if present
  let outText = '';
  try { outText = await t.outputText(); } catch {}
  t.note(`data-wb-output: ${outText.slice(0, 400)}`);
  // body check above is authoritative if wb-output empty due to preview layout

  // Download and verify WAV
  const clicked = await t.clickDownloadLink();
  t.note(`clicked download link: ${clicked}`);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 1, 'at least one download captured');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    // harness magicOf returns 'wave' for RIFF/WAVE wav files
    t.assert(d.magic === 'wave' || d.magic === 'wav', `download magic is wav/wave (got ${d.magic})`);
    t.assert(/dtmf-sequence\.wav/i.test(d.name), `download filename dtmf-sequence.wav (got ${d.name})`);
    // 12 digits * (0.14s tone + 0.06s gap) * 22050 Hz * 2 bytes PCM16 + 44 header = 105884
    t.note(`expected bytes 105884 for ${custom.length} digits`);
    t.assert(d.bytes === 105884, `download size matches 12-digit DTMF WAV 105884 bytes (got ${d.bytes})`);
  }
}
