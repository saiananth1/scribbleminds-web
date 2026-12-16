export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/ASCII Table/i.test(h), `heading is ASCII Table: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /^ASCII Table$/i }).count();
  t.assert(btnCount > 0, `primary "ASCII Table" button present (count=${btnCount})`);

  const sampleCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(sampleCount > 0, `Try sample button present (count=${sampleCount})`);

  const getAll = async () => {
    const out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const outText = o ? (o.innerText || o.textContent || '') : '';
      const meta = m ? (m.textContent || '') : '';
      return `${meta}\n${outText}`;
    }).catch(() => '');
    return out || '';
  };

  const waitFor = async (predicate, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getAll();
      if (predicate(out)) return out;
      await t.page.waitForTimeout(350);
    }
    return out;
  };

  // 1) PRIMARY custom use case #1: customer looks up the '@' character.
  // ASCII 64 = '@', hex 0x40, octal 0100, binary 01000000, punctuation/symbol. Exactly 1 row.
  await t.fill('input', '@');
  await t.page.waitForTimeout(300);
  await t.clickButton(/^ASCII Table$/i);
  let out1 = await waitFor((s) => s.includes('0x40') && s.includes('01000000') && !s.includes('0x41'), 15000);
  t.note(`lookup @ output1: ${out1.replace(/\s+/g, ' | ').slice(0, 400)}`);
  t.assert(out1.length > 0, 'output non-empty after @ lookup');
  t.assert(out1.includes('0x40'), '@ lookup output contains hex 0x40');
  t.assert(out1.includes('01000000'), '@ lookup output contains binary 01000000');
  t.assert(out1.includes('0100'), '@ lookup output contains octal 0100');
  t.assert(out1.includes('@'), '@ lookup output contains @ character');
  t.assert(/punctuation/i.test(out1), '@ lookup output names punctuation/symbol');
  t.assert(out1.includes('1 ASCII'), '@ lookup meta says 1 ASCII character(s)');
  t.assert(!out1.includes('0x41'), '@ lookup filters out A row (0x41 absent) — output reflects custom input, not full/placeholder table');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after @ lookup${err1 ? ': ' + err1 : ''}`);

  // 2) PRIMARY custom use case #2: customer looks up decimal code 65.
  // ASCII 65 = 'A', hex 0x41, octal 0101, binary 01000001, letter. Exactly 1 row, @ row gone.
  await t.fill('input', '65');
  await t.page.waitForTimeout(300);
  await t.clickButton(/^ASCII Table$/i);
  let out2 = await waitFor((s) => s.includes('0x41') && s.includes('01000001') && !s.includes('0x40'), 15000);
  t.note(`lookup 65 output2: ${out2.replace(/\s+/g, ' | ').slice(0, 400)}`);
  t.assert(out2.includes('0x41'), '65 lookup output contains hex 0x41');
  t.assert(out2.includes('01000001'), '65 lookup output contains binary 01000001');
  t.assert(out2.includes('65'), '65 lookup output contains decimal 65');
  t.assert(/letter/i.test(out2), '65 lookup output names letter');
  t.assert(out2.includes('1 ASCII'), '65 lookup meta says 1 ASCII character(s)');
  t.assert(!out2.includes('0x40'), '65 lookup filters out @ row (0x40 absent)');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after 65 lookup${err2 ? ': ' + err2 : ''}`);

  // 3) Full-table sanity: clearing the filter returns all 128 characters
  // (first row 0x00, last DEL row 0x7F / 01111111).
  await t.fill('input', '');
  await t.page.waitForTimeout(300);
  await t.clickButton(/^ASCII Table$/i);
  let out3 = await waitFor((s) => s.includes('128 ASCII') && s.includes('0x7F') && s.includes('0x00'), 15000);
  t.note(`full table output3 snippet: ${out3.replace(/\s+/g, ' ').slice(0, 300)}`);
  t.assert(out3.includes('128 ASCII'), 'empty filter meta says 128 ASCII characters');
  t.assert(out3.includes('0x00'), 'full table contains first code 0x00');
  t.assert(out3.includes('0x7F'), 'full table contains last code 0x7F');
  t.assert(out3.includes('01111111'), 'full table contains DEL binary 01111111');

  const err3 = await t.errorText().catch(() => '');
  t.assert(!err3, `no final error shown${err3 ? ': ' + err3 : ''}`);
}
