export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Frequency Sweep/i.test(h), `heading is Frequency Sweep Generator: ${h}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Start frequency/i.test(bodyText), 'start frequency control present');
  t.assert(/End frequency/i.test(bodyText), 'end frequency control present');
  t.assert(/Duration/i.test(bodyText), 'duration control present');
  t.assert(/Generate Sweep/i.test(bodyText), 'Generate Sweep action present');

  // Count the three numeric fields by their name attributes
  const counts = await t.page.evaluate(() => {
    const c = (name) => document.querySelectorAll(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).length;
    return { startHz: c('startHz'), endHz: c('endHz'), duration: c('duration') };
  });
  t.note(`field counts: ${JSON.stringify(counts)}`);
  t.assert(counts.startHz === 1, 'startHz field exists');
  t.assert(counts.endHz === 1, 'endHz field exists');
  t.assert(counts.duration === 1, 'duration field exists');

  // PRIMARY real use case: custom speaker-test chirp 100 Hz -> 8000 Hz, 3 seconds
  await t.fill('startHz', '100');
  await t.fill('endHz', '8000');
  await t.fill('duration', '3');

  const vals = await t.page.evaluate(() => {
    const v = (name) => document.querySelector(`input[name="${name}"]`)?.value || '';
    return { startHz: v('startHz'), endHz: v('endHz'), duration: v('duration') };
  });
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.startHz === '100', `startHz filled with 100 (got ${vals.startHz})`);
  t.assert(vals.endHz === '8000', `endHz filled with 8000 (got ${vals.endHz})`);
  t.assert(vals.duration === '3', `duration filled with 3 (got ${vals.duration})`);

  // Run the tool the way a customer would
  await t.clickButton(/Generate Sweep/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled: ${JSON.stringify(settled).slice(0, 500)}`);
  t.assert(settled.kind === 'output', `tool produced output (settled kind=${settled.kind})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error shown: ${err}`);

  // Wait for the UI meta text to catch up (early poll saw stale default 20-2000 text)
  await t.page.waitForFunction(() => /100\s*Hz/.test(document.body.innerText || '') && /8000\s*Hz/.test(document.body.innerText || ''), null, { timeout: 10000 }).catch(() => {});
  await t.page.waitForTimeout(500);
  let output = '';
  try { output = await t.outputText(); } catch {}
  const bodyNow = await t.page.evaluate(() => document.body.innerText || '');
  const hzSnippets = await t.page.evaluate(() => [...document.querySelectorAll('*')].map((e) => (e.textContent || '').trim()).filter((s) => /Hz/.test(s) && s.length < 300).slice(0, 20));
  t.note(`Hz snippets: ${JSON.stringify(hzSnippets)}`);
  if (!output || !/100\s*Hz/.test(output)) output = bodyNow;
  t.note(`output text (first 600): ${output.slice(0, 600)}`);
  // Semantic check: meta string is `Logarithmic frequency sweep ${startHz} Hz -> ${endHz} Hz (${duration}s).`
  t.assert(/100\s*Hz/.test(output), 'output mentions 100 Hz start');
  t.assert(/8000\s*Hz/.test(output), 'output mentions 8000 Hz end');
  t.assert(/3\s*s/i.test(output) || /3s/.test(output), 'output mentions 3s duration');

  // Download and verify WAV
  const clicked = await t.clickDownloadLink();
  t.note(`clicked download link: ${clicked}`);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 1, 'at least one download captured');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'wave' || d.magic === 'wav', `download magic is wav/wave (got ${d.magic})`);
    t.assert(/sweep-100-8000hz\.wav/i.test(d.name), `download filename sweep-100-8000hz.wav (got ${d.name})`);
    // 3s * 44100 samples * 2 bytes mono PCM16 + 44 header = ~264644 bytes; allow slack
    t.assert(d.bytes > 200000, `download size plausible for 3s at 44.1kHz (>200k, got ${d.bytes})`);
  }
}
