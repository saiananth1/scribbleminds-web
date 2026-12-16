export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/small caps/i.test(h), `heading mentions Small Caps (got: ${h})`);

  // Verify controls: textarea present, primary action button present
  const controls = await t.page.evaluate(() => {
    const tas = [...document.querySelectorAll('textarea')].map(e => ({ name: e.getAttribute('name') || '', id: e.id || '', placeholder: e.placeholder || '' }));
    const btns = [...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(Boolean);
    return { tas, btns };
  });
  t.note(`controls=${JSON.stringify(controls)}`);
  t.assert(controls.tas.length >= 1, `at least one textarea control present (found ${controls.tas.length})`);
  t.assert(controls.btns.some(b => /small caps/i.test(b)), `primary 'Small Caps Text' button present (buttons: ${controls.btns.join(' | ')})`);

  // Primary real use case: custom realistic input (NOT just Try sample)
  const input = 'Hello Summer Vibes';
  // a->ᴀ b->ʙ c->ᴄ d->ᴅ e->ᴇ f->ꜰ g->ɢ h->ʜ i->ɪ j->ᴊ k->ᴋ l->ʟ m->ᴍ n->ɴ o->ᴏ p->ᴘ q->ǫ r->ʀ s->ꜱ t->ᴛ u->ᴜ v->ᴠ w->ᴡ x->x y->ʏ z->ᴢ ; input lowercased first
  const expected = 'ʜᴇʟʟᴏ ꜱᴜᴍᴍᴇʀ ᴠɪʙᴇꜱ';
  t.note(`input=${input} expected=${expected}`);

  // Fill by field name if available, else first textarea
  try {
    await t.fill('input', input);
  } catch (e) {
    t.note(`fill('input') failed, fallback first textarea: ${e.message}`);
    await t.fillFirstTextarea(input);
  }
  await t.page.waitForTimeout(400);

  // Confirm textarea actually holds our custom value (guards against sample/default)
  const taValue = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"], textarea#input, textarea');
    return ta ? ta.value : '';
  });
  t.note(`textarea value after fill=${JSON.stringify(taValue)}`);
  t.assert(taValue.includes(input), `textarea holds custom input (got: ${JSON.stringify(taValue)})`);

  // Run the way a customer would: click primary button if present
  let clicked = false;
  try {
    await t.clickButton(/small caps text/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Small Caps Text failed (may be live-run): ${e.message}`);
  }
  t.note(`primary button clicked=${clicked}`);

  // Poll until output reflects OUR custom input (waitSettled alone can false-positive on placeholder)
  let output = '';
  let found = false;
  for (let i = 0; i < 40; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (out) return (out.textContent || '').trim();
      // fallback: any output/textarea that's not the input? search body text nodes in result area
      return '';
    }).catch(() => '');
    // Also consider full body if output element empty but result rendered elsewhere
    if (!output) {
      const bodyText = await t.page.evaluate(() => document.body.innerText || '');
      if (bodyText.includes(expected)) output = bodyText;
    }
    if (output && output.includes(expected)) { found = true; break; }
    // also check for error early
    const err = await (t.errorText ? t.errorText().catch(() => '') : '');
    if (err) { t.note(`error seen while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  // If still not found, try waitSettled then re-read once
  if (!found) {
    const settled = await t.waitSettled(8000).catch(() => ({ kind: 'none' }));
    t.note(`waitSettled kind=${settled.kind} err=${settled.error || ''}`);
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : (document.body.innerText || '');
    }).catch(() => output);
    found = output.includes(expected);
  }

  t.note(`output=${JSON.stringify(output.slice(0, 500))}`);
  t.assert(found, `output contains correctly transformed "${expected}" for input "${input}"`);
  // Negative guard: original plain text should not be the sole output (transformation happened)
  // (We don't assert absence in body because body contains input textarea text, so only check output element if present)
  const outElText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => '');
  if (outElText) {
    t.assert(outElText !== input, `output element differs from plain input (transformed)`);
    t.assert(outElText.length > 0, 'output element non-empty');
  } else {
    t.note('no [data-wb-output] element; relied on body text containing expected');
  }

  // Try download/copy if a download link appears; text tool may only offer copy - not required if text verified.
  // Attempt clickDownloadLink but don't fail solely if absent when text output verified.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked=${dlClicked}`);
  if (dlClicked) {
    const saved = await t.saveDownloads();
    t.note(`downloads=${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every(d => d.bytes > 0), 'download(s) non-empty');
    }
  }
  const errText = t.errorText ? await t.errorText().catch(() => '') : '';
  t.note(`final errorText=${JSON.stringify(errText)}`);
  if (errText) t.assert(false, `no tool error (got: ${errText})`);
}
