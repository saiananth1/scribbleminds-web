export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Neo-Brutalism CSS Card Generator/i.test(heading), `heading is Neo-Brutalism CSS Card Generator: "${heading.trim()}"`);

  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  }).catch(() => ({ names: [], labels: [], btns: [] }));
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('background'), 'has background (Surface fill) field');
  t.assert(fields.names.includes('borderColor'), 'has borderColor (Border & shadow ink) field');
  t.assert(fields.names.includes('offset'), 'has offset (Shadow offset) field');
  t.assert(fields.labels.some((l) => /Surface fill/i.test(l)), 'label Surface fill present');
  t.assert(fields.labels.some((l) => /Border & shadow ink/i.test(l)), 'label Border & shadow ink present');
  t.assert(fields.labels.some((l) => /Shadow offset/i.test(l)), 'label Shadow offset present');
  t.assert(fields.btns.some((b) => /Generate Neo-Brutal CSS/i.test(b)), 'Generate Neo-Brutal CSS button present');

  const colorCount = await t.page.locator('input[type="color"]').count().catch(() => 0);
  t.assert(colorCount >= 2, `at least 2 color inputs present (count=${colorCount})`);

  // Helper: set a color/numeric input reliably
  async function setField(name, value) {
    try {
      await t.fill(name, String(value));
    } catch (e) {
      t.note(`t.fill(${name}) failed: ${String(e).slice(0, 200)}`);
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, String(value)]);
    }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    if ((cur || '').toLowerCase() !== String(value).toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, String(value)]);
      try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    }
    t.note(`field ${name}=${cur}`);
    return cur;
  }

  async function readOutput() {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out || !/box-shadow/i.test(out)) {
      try { out = ((await t.page.evaluate(() => document.body.innerText || '')) || out); } catch {}
    }
    return out.replace(/\s+/g, ' ');
  }
  async function waitForText(needle, timeoutMs = 12000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(250);
    }
    return out;
  }

  // PRIMARY real use case: vivid pink card, black ink, chunky 10px hard shadow
  // distinct from defaults (#fadd7c, #111111, 6)
  // Expected:
  // background: #ff90e8;
  // border: 2px solid #000000;
  // box-shadow: 10px 10px 0 #000000;
  // border-radius: 4px;
  const bg1 = await setField('background', '#ff90e8');
  const border1 = await setField('borderColor', '#000000');
  const offset1 = await setField('offset', '10');
  t.assert((bg1 || '').toLowerCase() === '#ff90e8', `background set to #ff90e8 (got ${bg1})`);
  t.assert((border1 || '').toLowerCase() === '#000000', `borderColor set to #000000 (got ${border1})`);
  t.assert(String(offset1) === '10', `offset set to 10 (got ${offset1})`);

  await t.clickButton(/Generate Neo-Brutal CSS/i);
  const settled1 = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled1: ${settled1.kind} ${settled1.error || ''}`);

  const expectedBg1 = 'background: #ff90e8;';
  const expectedBorder1 = 'border: 2px solid #000000;';
  const expectedShadow1 = 'box-shadow: 10px 10px 0 #000000;';
  const expectedRadius = 'border-radius: 4px;';

  let out1 = await waitForText(expectedShadow1, 12000);
  t.note(`output1 excerpt: ${out1.slice(0, 1000)}`);
  const raw1 = ((await t.outputText().catch(() => '')) || '');
  t.note(`raw output1: ${raw1.replace(/\s+/g, ' ').slice(0, 600)}`);

  t.assert(settled1.kind !== 'error', `no tool error on first generate (settled=${settled1.kind})`);
  t.assert(!(await t.errorText()), `no error text after first generate${(await t.errorText()) ? ': ' + (await t.errorText()) : ''}`);
  t.assert(out1.includes(expectedBg1), `output contains exact "${expectedBg1}"`);
  t.assert(out1.includes(expectedBorder1), `output contains exact "${expectedBorder1}"`);
  t.assert(out1.includes(expectedShadow1), `output contains exact "${expectedShadow1}"`);
  t.assert(out1.includes(expectedRadius), `output contains exact "${expectedRadius}"`);
  t.assert(!out1.includes('background: #fadd7c'), 'result is not the default background #fadd7c (custom values took effect)');
  t.assert(!out1.includes('box-shadow: 6px 6px 0 #111111'), 'result is not the default 6px/#111111 shadow');

  // SECOND real use case: sky-blue surface, red ink, tighter 4px offset
  // background: #88aaee; border: 2px solid #ff0000; box-shadow: 4px 4px 0 #ff0000;
  const bg2 = await setField('background', '#88aaee');
  const border2 = await setField('borderColor', '#ff0000');
  const offset2 = await setField('offset', '4');
  t.assert((bg2 || '').toLowerCase() === '#88aaee', `second background set to #88aaee (got ${bg2})`);
  t.assert((border2 || '').toLowerCase() === '#ff0000', `second borderColor set to #ff0000 (got ${border2})`);
  t.assert(String(offset2) === '4', `second offset set to 4 (got ${offset2})`);

  await t.clickButton(/Generate Neo-Brutal CSS/i);
  await t.waitSettled(15000).catch(() => {});
  const expectedShadow2 = 'box-shadow: 4px 4px 0 #ff0000;';
  let out2 = await waitForText(expectedShadow2, 12000);
  t.note(`output2 excerpt: ${out2.slice(0, 1000)}`);
  t.assert(out2.includes('background: #88aaee;'), 'second output contains background: #88aaee;');
  t.assert(out2.includes('border: 2px solid #ff0000;'), 'second output contains border: 2px solid #ff0000;');
  t.assert(out2.includes(expectedShadow2), `second output contains exact "${expectedShadow2}"`);
  t.assert(!out2.includes('background: #ff90e8'), 'second result replaced first custom values');
  t.assert(!(await t.errorText()), 'no error text after second generate');

  // Downloads are not expected for this CSS text tool, but capture if present
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  if (clicked) {
    const dl = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link present (expected for CSS text generator; output text verified above)');
  }
}
