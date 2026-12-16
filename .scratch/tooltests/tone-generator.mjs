export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Test Tone Generator/i.test(h), `heading is Test Tone Generator: ${h}`);

  const controls = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => e.textContent.trim());
    const buttons = [...document.querySelectorAll('button')].map((e) => e.textContent.trim());
    return { names, labels, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.names.includes('frequency'), 'frequency input present');
  t.assert(controls.names.includes('duration'), 'duration input present');
  t.assert(controls.names.includes('waveform'), 'waveform select present');
  t.assert(controls.labels.some((l) => /Frequency \(Hz\)/.test(l)), 'Frequency (Hz) label present');
  t.assert(controls.labels.some((l) => /Duration \(seconds\)/.test(l)), 'Duration (seconds) label present');
  t.assert(controls.labels.some((l) => /Waveform/.test(l)), 'Waveform label present');
  t.assert(controls.buttons.some((b) => /Synthesize Tone/.test(b)), 'Synthesize Tone button present');

  // PRIMARY real use case with OWN realistic input (not just Try sample / defaults):
  // 880 Hz square-wave test tone, 1.2 seconds (A5-ish tuning / speaker test)
  await t.fill('frequency', '880');
  await t.fill('duration', '1.2');
  await t.fill('waveform', 'square');
  await t.page.waitForTimeout(300);

  const vals = await t.page.evaluate(() => ({
    frequency: document.querySelector('input[name="frequency"]')?.value,
    duration: document.querySelector('input[name="duration"]')?.value,
    waveform: document.querySelector('select[name="waveform"]')?.value,
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.frequency === '880', `frequency filled to 880 (got ${vals.frequency})`);
  t.assert(vals.duration === '1.2', `duration filled to 1.2 (got ${vals.duration})`);
  t.assert(vals.waveform === 'square', `waveform filled to square (got ${vals.waveform})`);

  // Run the tool the way a customer would
  await t.clickButton(/Synthesize Tone/);

  // wait for updated output (page auto-shows default 440 output initially, so poll for 880)
  // Note: [data-wb-output] holds only the <audio> preview for this tool; the
  // synthesized meta line ("Synthesized 880 Hz square wave (1.2s WAV).") is
  // rendered as sibling text in the Output panel, so read visible body text.
  let output = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => document.body.innerText || '');
    const err = await t.errorText();
    if (err) { t.note(`error during run: ${err}`); break; }
    if (/880\s*Hz/.test(output) && /square/i.test(output)) break;
  }
  t.note(`output: ${output.slice(0, 500)}`);
  t.assert(!/(^|\s)error/i.test(output) || /880/.test(output), 'no blocking error text in output');
  t.assert(/880\s*Hz/.test(output), `output contains 880 Hz (got: ${output.slice(0, 200)})`);
  t.assert(/square/i.test(output), 'output contains square waveform');
  t.assert(/1\.2s/.test(output), 'output contains 1.2s duration');

  const settled = await t.waitSettled(10000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled: ${JSON.stringify(settled).slice(0, 300)}`);

  // Verify download link semantically
  const linkInfo = await t.page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /tone-880hz\.wav/i.test(x.textContent || '') || /tone-880hz\.wav/i.test(x.getAttribute('download') || ''));
    return a ? { text: a.textContent.trim(), download: a.getAttribute('download'), href: (a.getAttribute('href') || '').slice(0, 40) } : null;
  });
  t.note(`download link: ${JSON.stringify(linkInfo)}`);
  t.assert(!!linkInfo, 'Download tone-880hz.wav link present');
  if (linkInfo) t.assert(/tone-880hz\.wav/.test(linkInfo.text), 'download link text names tone-880hz.wav');

  const clicked = await t.clickDownloadLink(/tone-880hz\.wav/);
  t.assert(clicked, 'clicked tone-880hz.wav download link');
  await t.page.waitForTimeout(800);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 1, `at least one download captured (got ${dl.length})`);
  const wav = dl.find((d) => /tone-880hz\.wav/i.test(d.name)) || dl[0];
  t.assert(!!wav, 'tone-880hz.wav download found');
  if (wav) {
    t.assert(wav.bytes > 0, `download non-empty (${wav.bytes} bytes)`);
    t.assert(wav.magic === 'wave', `download magic is wave/RIFF (got ${wav.magic})`);
    // 44100 Hz * 1.2s * 2 bytes/sample + 44 byte header = 105884
    t.assert(wav.bytes === 105884, `WAV size matches 1.2s at 44.1kHz (expected 105884, got ${wav.bytes})`);
    t.assert(/tone-880hz\.wav/i.test(wav.name), `download filename is tone-880hz.wav (got ${wav.name})`);
  }
}
