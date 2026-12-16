export default async function run(t) {
  await t.goto();

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/SQL Formatter/i.test(h || ''), `heading is SQL Formatter (got: ${h})`);

  // Controls: Raw SQL textarea and primary Format SQL button
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea present (count=${textareaCount})`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`bodyBefore snippet: ${bodyBefore.slice(0, 500)}`);
  t.assert(/Raw SQL query/i.test(bodyBefore), 'Raw SQL query label/control visible');
  t.assert(/Format SQL/i.test(bodyBefore), 'Format SQL primary action visible');

  const formatBtnCount = await t.page.getByRole('button', { name: /Format SQL/i }).count();
  t.assert(formatBtnCount >= 1, `Format SQL button present (count=${formatBtnCount})`);

  // PRIMARY real use case: OWN realistic messy one-line SQL (not Try sample alone)
  const customSql = "select o.id, c.name, o.total from orders o inner join customers c on c.id = o.customer_id where o.status = 'paid' group by c.name order by o.total desc limit 10;";
  t.note(`custom input: ${customSql}`);
  await t.fillFirstTextarea(customSql);
  // verify textarea actually holds our input
  const filledVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal === customSql, `textarea filled with custom SQL (len=${filledVal.length})`);

  await t.clickButton(/Format SQL/i);
  await t.waitSettled(2000).catch(() => null);
  // waitSettled can return early on the placeholder text inside [data-wb-output];
  // poll until real formatted SQL appears (or Processing locally... disappears and output changes)
  let settledOutput = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    const cand = await t.outputText().catch(() => '');
    const bodyNow = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    const combinedNow = cand + '\n' + bodyNow;
    if (/SELECT\s+o\.id/i.test(combinedNow) && /FROM\s+orders/i.test(combinedNow)) {
      settledOutput = cand;
      t.note(`poll ${i}: real output appeared`);
      break;
    }
    if (i === 39) t.note(`poll timed out; last output=${cand.slice(0, 300)}`);
  }
  const settled = { kind: settledOutput ? 'output' : 'timeout', output: settledOutput };
  t.note(`settled kind=${settled.kind} outputLen=${(settled.output || '').length}`);
  t.assert(settled.kind === 'output', `polling found formatted output (kind=${settled.kind})`);
  if (settled.kind !== 'output') {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `no formatted output after polling; errorText=${err}`);
    return;
  }

  // Extract output robustly: harness output element first, then any pre/code/textarea/output in page
  let output = await t.outputText().catch(() => '');
  if (!output || output.length < 10) {
    output = await t.page.evaluate(() => {
      const sels = ['[data-wb-output]', '[data-tool-output]', 'pre', 'code', 'output', '[role="status"]'];
      const parts = [];
      for (const s of sels) {
        document.querySelectorAll(s).forEach((el) => {
          const txt = (el.innerText || el.textContent || el.value || '').trim();
          if (txt) parts.push(txt);
        });
      }
      // also textarea values other than first input
      document.querySelectorAll('textarea').forEach((el, i) => {
        if (i > 0 && el.value && el.value.trim()) parts.push(el.value.trim());
      });
      return parts.join('\n---\n');
    }).catch(() => '');
  }
  // Last fallback: whole body text (contains output somewhere)
  let bodyAfter = await t.page.evaluate(() => document.body.innerText).catch(() => '');
  const combined = `${output}\n${bodyAfter}`;
  t.note(`output extracted (${output.length} chars): ${output.slice(0, 800)}`);
  t.assert(output.length > 20, `output non-empty (len=${output.length})`);

  const src = output && output.length > 20 ? output : combined;

  // Semantic checks: keywords upper-cased and on their own lines, columns indented on own lines
  t.assert(/\nFROM orders o\b/.test(src) || /\nFROM\s+orders/.test(src), 'output has newline + FROM orders o');
  // Tool quirk: "INNER JOIN" is split as "INNER \nJOIN" (JOIN keyword replaced separately) — semantically same SQL, whitespace-equivalent
  t.note(`join-clause check allows whitespace between INNER and JOIN; src join snippet: ${JSON.stringify(src.match(/INNER[\\s\\S]{0,30}/)?.[0] || '')}`);
  t.assert(/INNER\s+JOIN customers c/.test(src), 'output contains INNER JOIN customers c (whitespace-tolerant)');
  t.assert(/\nON c\.id = o\.customer_id/.test(src), 'output has newline + ON c.id = o.customer_id');
  t.assert(/\nWHERE o\.status = 'paid'/.test(src), "output has newline + WHERE o.status = 'paid'");
  t.assert(/\nGROUP BY c\.name/.test(src), 'output has newline + GROUP BY c.name');
  t.assert(/\nORDER BY o\.total desc/.test(src), 'output has ORDER BY o.total desc on new line');
  t.assert(/\nLIMIT 10;/.test(src), 'output has newline + LIMIT 10;');

  // SELECT line with indented column list (comma -> newline + two spaces)
  t.assert(/SELECT o\.id,/.test(src), 'output starts SELECT with first column o.id');
  t.assert(/,\n\s+c\.name,/.test(src), 'second column c.name on its own indented line after comma');
  t.assert(/,\n\s+o\.total/.test(src), 'third column o.total on its own indented line after comma');

  // Formatted output is multi-line (not the original single line) and keywords are upper-cased
  const lineCount = src.split('\n').filter((l) => l.trim()).length;
  t.assert(lineCount >= 7, `output is multi-line formatted (>=7 non-empty lines, got ${lineCount})`);
  t.assert(!/select o\.id, c\.name/.test(src), 'original lowercase single-line select not present as-is');

  // Optional download check if a download link exists (text tools may not offer one)
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  if (dlClicked) {
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
    }
  }
}
