export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/Screenshot Studio/i.test(heading), `heading is Screenshot Studio (got: ${heading.trim()})`);

  const root = t.page.locator('#studio-screenshot-studio');
  t.assert((await root.count()) > 0, 'studio root present');

  const statusLoc = root.locator('[data-status]');
  const initialStatus = ((await statusLoc.textContent().catch(() => '')) || '').trim();
  t.assert(/Capture a window or screen tab/i.test(initialStatus), `initial status explains capture (got: ${initialStatus})`);
  t.note(`initialStatus=${initialStatus}`);

  const captureBtn = root.locator('[data-action="capture"]');
  const stopBtn = root.locator('[data-action="stop"]');
  t.assert((await captureBtn.count()) > 0 && /Capture Screen/i.test((await captureBtn.textContent().catch(() => '')) || ''), 'Capture Screen button present');
  t.assert((await stopBtn.count()) > 0 && /Stop Sharing/i.test((await stopBtn.textContent().catch(() => '')) || ''), 'Stop Sharing button present');
  t.assert(await captureBtn.isEnabled().catch(() => false), 'Capture Screen enabled initially');
  t.assert(!(await stopBtn.isEnabled().catch(() => true)), 'Stop Sharing disabled initially (no stream)');
  t.assert((await root.locator('[data-video]').count()) > 0, 'video preview element present');

  const noteText = ((await root.locator('.studio-note').textContent().catch(() => '')) || '').trim();
  t.assert(/Screen sharing is requested only when you press/i.test(noteText), `privacy note present (got: ${noteText.slice(0, 120)})`);

  const support = await t.page.evaluate(() => ({
    hasGetDisplayMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia),
    isSecureContext: window.isSecureContext,
  })).catch(() => ({}));
  t.note(`support=${JSON.stringify(support)}`);

  // PRIMARY customer action: click Capture Screen (this is the tool's only input path;
  // there is no file/text input — a real customer grants the browser picker here).
  await t.clickButton(/Capture Screen/i);

  // Poll until status reflects OUR click (not placeholder): either Captured N×M or Screenshot failed: <reason>
  let status = initialStatus;
  let outcome = 'timeout';
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    status = ((await statusLoc.textContent().catch(() => '')) || '').trim();
    if (/^Screenshot failed:/i.test(status)) { outcome = 'failed'; break; }
    if (/^Captured \d+×\d+/i.test(status)) { outcome = 'captured'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`captureOutcome=${outcome} status=${status}`);

  if (outcome === 'captured') {
    t.assert(/^Captured \d+×\d+/i.test(status), `capture succeeded with dimensions: ${status}`);
    const dlLink = root.getByRole('link', { name: /Download PNG/i });
    t.assert((await dlLink.count()) > 0, 'Download PNG link appears after capture');
    t.assert((await root.locator('[data-result] img').count()) > 0, 'captured screenshot preview img shown');
    const clicked = await t.clickDownloadLink(/Download PNG/i);
    t.assert(clicked, 'Download PNG link clicked');
    const saved = await t.saveDownloads();
    t.note(`downloads=${JSON.stringify(saved)}`);
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download captured and non-empty');
    t.assert(saved.length > 0 && saved.every((d) => d.magic === 'png'), 'download has PNG magic bytes');
    // Stop handler on the real stream path
    t.assert(await stopBtn.isEnabled().catch(() => false), 'Stop Sharing enabled while sharing');
    await t.clickButton(/Stop Sharing/i);
    await t.page.waitForTimeout(500);
    const afterStop = ((await statusLoc.textContent().catch(() => '')) || '').trim();
    t.assert(/Screen sharing stopped\./i.test(afterStop), `stop handler status (got: ${afterStop})`);
    t.assert(await captureBtn.isEnabled().catch(() => false), 'Capture re-enabled after stop');
    t.assert(!(await stopBtn.isEnabled().catch(() => true)), 'Stop disabled again after stop');
    return; // genuine PASS — core capture exercised
  }

  if (outcome === 'failed') {
    // Designed graceful handling of permission-denied / unavailable headless
    t.assert(/^Screenshot failed:/i.test(status), `graceful designed error status shown: ${status}`);
    t.assert(status.length > 'Screenshot failed:'.length + 3, 'error status includes a reason, not blank');
    t.assert(await captureBtn.isEnabled().catch(() => false), 'Capture Screen still enabled after failure (retryable)');
    t.assert(!(await stopBtn.isEnabled().catch(() => true)), 'Stop Sharing still disabled after failed capture (no stream)');
    t.assert((await root.locator('[data-result]').textContent().catch(() => '') || '').trim() === '' || (await root.locator('[data-result] a').count()) === 0, 'no fake download/result fabricated on failure');

    // Non-permission part: exercise the Stop handler itself. Headless has no stream to
    // stop, so force-enable the button only to fire its click handler, then verify it
    // restores the idle state. This does NOT fake a capture.
    await t.page.evaluate(() => {
      const b = document.querySelector('#studio-screenshot-studio [data-action="stop"]');
      if (b) { b.disabled = false; b.click(); }
    });
    await t.page.waitForTimeout(400);
    const afterStop = ((await statusLoc.textContent().catch(() => '')) || '').trim();
    t.note(`afterStopHandler=${afterStop}`);
    t.assert(/Screen sharing stopped\./i.test(afterStop), `stop handler fires and reports stopped (got: ${afterStop})`);
    t.assert(await captureBtn.isEnabled().catch(() => false), 'Capture enabled after stop handler');
    t.assert(!(await stopBtn.isEnabled().catch(() => true)), 'Stop disabled again after stop handler ran');

    t.blocked(`headless getDisplayMedia unavailable/denied — designed status: "${status}" (hasGetDisplayMedia=${!!support.hasGetDisplayMedia}); controls, error handling and stop handler verified but core screen-capture-to-PNG path cannot be exercised headless`);
    return;
  }

  // Timeout: neither success nor designed error — record evidence and block on env picker hang
  t.assert(false, `Capture Screen produced neither Captured nor Screenshot failed status within 15s (status: ${status})`);
  t.blocked(`Capture Screen click left status unchanged within 15s headless (status: "${status}", hasGetDisplayMedia=${!!support.hasGetDisplayMedia}) — likely headless display-picker unavailable`);
}
