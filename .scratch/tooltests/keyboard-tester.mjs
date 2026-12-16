export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.assert(/Keyboard Inspector/i.test(heading || ''), `page heading is Keyboard Inspector: ${heading}`);

  const pad = t.page.locator('[data-pad]').first();
  t.assert(await pad.isVisible().catch(() => false), 'keyboard test pad [data-pad] is visible');
  t.assert((await pad.getAttribute('tabindex').catch(() => null)) === '0', 'pad is keyboard-focusable (tabindex=0)');
  t.assert((await pad.getAttribute('aria-label').catch(() => '')) === 'Keyboard test area', 'pad aria-label is Keyboard test area');

  const readout = t.page.locator('[data-readout]').first();
  const initial = ((await readout.textContent().catch(() => '')) || '').trim();
  t.assert(initial === 'Press a key…', `initial readout prompts to press a key: ${initial}`);

  const bodyText = ((await t.page.locator('body').textContent().catch(() => '')) || '').toLowerCase();
  t.assert(/key/.test(bodyText) && /code/.test(bodyText) && /modifiers/.test(bodyText), 'meta fields Key/Code/Modifiers are present');
  t.assert(await t.page.locator('[data-key]').first().isVisible().catch(() => false), '[data-key] field visible');
  t.assert(await t.page.locator('[data-code]').first().isVisible().catch(() => false), '[data-code] field visible');
  t.assert(await t.page.locator('button[data-action="clear"]').first().isVisible().catch(() => false), 'Clear History button visible');

  async function txt(sel) {
    return ((await t.page.locator(sel).first().textContent().catch(() => '')) || '').trim();
  }
  async function pollReadout(expected, timeoutMs = 6000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const v = await txt('[data-readout]');
      if (v === expected) return v;
      await t.page.waitForTimeout(100);
    }
    return txt('[data-readout]');
  }
  async function histFirst() {
    return ((await t.page.locator('[data-history] li').first().textContent().catch(() => '')) || '').trim();
  }

  // Primary use case: click pad to focus, then press real keys.
  await pad.click();
  await t.page.waitForTimeout(200);

  // 1) Plain letter 'a'
  await t.page.keyboard.press('a');
  t.assert((await pollReadout('a')) === 'a', 'readout shows "a" after pressing a');
  t.assert((await txt('[data-key]')) === 'a', `[data-key] is a: ${await txt('[data-key]')}`);
  t.assert((await txt('[data-code]')) === 'KeyA', `[data-code] is KeyA: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-keycode]')) === '65', `[data-keycode] is 65: ${await txt('[data-keycode]')}`);
  t.assert((await txt('[data-modifiers]')) === 'none', `[data-modifiers] is none for plain a: ${await txt('[data-modifiers]')}`);
  t.assert((await txt('[data-count]')) === '1 key event(s)', `count is 1 after a: ${await txt('[data-count]')}`);
  t.assert(/a\s*·\s*KeyA/.test(await histFirst()), `history newest entry records a/KeyA: ${await histFirst()}`);

  // 2) Digit '7' (custom, not just sample letter)
  await t.page.keyboard.press('7');
  t.assert((await pollReadout('7')) === '7', 'readout shows "7" after pressing 7');
  t.assert((await txt('[data-key]')) === '7', `[data-key] is 7: ${await txt('[data-key]')}`);
  t.assert((await txt('[data-code]')) === 'Digit7', `[data-code] is Digit7: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-keycode]')) === '55', `[data-keycode] is 55 for 7: ${await txt('[data-keycode]')}`);
  t.assert((await txt('[data-count]')) === '2 key event(s)', `count is 2 after 7: ${await txt('[data-count]')}`);

  // 3) Enter
  await t.page.keyboard.press('Enter');
  t.assert((await pollReadout('Enter')) === 'Enter', 'readout shows Enter after pressing Enter');
  t.assert((await txt('[data-code]')) === 'Enter', `[data-code] is Enter: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-keycode]')) === '13', `[data-keycode] is 13 for Enter: ${await txt('[data-keycode]')}`);
  t.assert((await txt('[data-count]')) === '3 key event(s)', `count is 3 after Enter: ${await txt('[data-count]')}`);

  // 4) Space — readout is described as "Space", code is Space, keycode 32
  await t.page.keyboard.press(' ');
  t.assert((await pollReadout('Space')) === 'Space', 'readout shows Space after pressing spacebar');
  t.assert((await txt('[data-code]')) === 'Space', `[data-code] is Space: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-keycode]')) === '32', `[data-keycode] is 32 for Space: ${await txt('[data-keycode]')}`);
  t.assert((await txt('[data-count]')) === '4 key event(s)', `count is 4 after Space: ${await txt('[data-count]')}`);

  // 5) Capital K + Shift modifier. Playwright cannot synthesize both in one event:
  // press('K') yields key 'K' with shiftKey=false, while press('Shift+k') yields
  // key 'k' with shiftKey=true (verified in earlier runs). A real physical
  // Shift+K produces both together, and the app reads e.key / e.shiftKey
  // independently, so verify each facet with the press that carries it.
  // Shift keydown itself may also be recorded, so no exact-count assert here.
  await t.page.keyboard.press('K');
  t.assert((await pollReadout('K')) === 'K', 'readout shows K (capital) after pressing K');
  t.assert((await txt('[data-key]')) === 'K', `[data-key] is K: ${await txt('[data-key]')}`);
  t.assert((await txt('[data-code]')) === 'KeyK', `[data-code] is KeyK for K: ${await txt('[data-code]')}`);

  await t.page.keyboard.press('Shift+k');
  // poll until modifiers field reflects this press (may land on 'k' or the Shift keydown itself)
  {
    const start = Date.now();
    while (Date.now() - start < 6000) {
      if ((await txt('[data-modifiers]')) === 'Shift') break;
      await t.page.waitForTimeout(100);
    }
  }
  t.assert((await txt('[data-code]')) === 'KeyK', `[data-code] is KeyK for Shift+k: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-modifiers]')) === 'Shift', `[data-modifiers] reports Shift: ${await txt('[data-modifiers]')}`);
  const histShift = await histFirst();
  t.assert(/k\s*·\s*KeyK/.test(histShift) && /modifiers:\s*Shift/.test(histShift), `history newest entry records k/KeyK with Shift modifier: ${histShift}`);
  const histCount = await t.page.locator('[data-history] li').count().catch(() => 0);
  t.assert(histCount >= 5, `history has at least 5 entries after sequence: ${histCount}`);
  t.note(`after Shift+k count text: ${await txt('[data-count]')} key=${await txt('[data-key]')} (Playwright Shift+k sends lowercase k with shiftKey; press('K') above verified capital K)`);

  // 6) Clear History resets readout/count/history, then pad is reusable
  await t.page.locator('button[data-action="clear"]').first().click();
  await t.page.waitForTimeout(300);
  t.assert((await txt('[data-readout]')) === 'Press a key…', `readout reset after Clear History: ${await txt('[data-readout]')}`);
  t.assert((await txt('[data-count]')) === '0 key event(s)', `count reset to 0 after Clear: ${await txt('[data-count]')}`);
  t.assert((await t.page.locator('[data-history] li').count().catch(() => -1)) === 0, 'history emptied after Clear History');

  await pad.click();
  await t.page.keyboard.press('q');
  t.assert((await pollReadout('q')) === 'q', 'readout shows q after Clear + re-click pad + press q (pad reusable)');
  t.assert((await txt('[data-code]')) === 'KeyQ', `[data-code] is KeyQ after clear: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-keycode]')) === '81', `[data-keycode] is 81 for q: ${await txt('[data-keycode]')}`);
  t.assert((await txt('[data-count]')) === '1 key event(s)', `count restarts at 1 after clear: ${await txt('[data-count]')}`);

  // 7) ArrowDown — named key
  await t.page.keyboard.press('ArrowDown');
  t.assert((await pollReadout('ArrowDown')) === 'ArrowDown', 'readout shows ArrowDown after pressing ArrowDown');
  t.assert((await txt('[data-code]')) === 'ArrowDown', `[data-code] is ArrowDown: ${await txt('[data-code]')}`);
  t.assert((await txt('[data-modifiers]')) === 'none', `[data-modifiers] back to none for ArrowDown: ${await txt('[data-modifiers]')}`);
  t.assert((await txt('[data-count]')) === '2 key event(s)', `count is 2 after ArrowDown post-clear: ${await txt('[data-count]')}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error banner: ${err || '(none)'}`);
  t.note(`final readout=${await txt('[data-readout]')} code=${await txt('[data-code]')} count=${await txt('[data-count]')} historyFirst=${await histFirst()}`);
}
