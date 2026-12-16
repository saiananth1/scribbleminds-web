import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/HTML Entity/i.test(heading), `page heading is HTML Entity Encoder/Decoder (got: "${heading.trim()}")`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const selectCount = await t.page.locator('select[name="action"]').count();
  t.assert(selectCount > 0, `select[name=action] present (count=${selectCount})`);

  const options = await t.page.locator('select[name="action"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
  t.note(`action options: ${options.join(',')}`);
  t.assert(options.includes('encode') && options.includes('decode'), 'action select offers encode and decode options');

  const btnCount = await t.page.getByRole('button', { name: /Convert Entities/i }).count();
  t.assert(btnCount > 0, `"Convert Entities" primary button present (count=${btnCount})`);

  const getOutput = async () => {
    return (await t.outputText().catch(() => '')) || (await t.page.locator('[data-wb-output]').textContent().catch(() => '') || '');
  };

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      const err = await t.errorText().catch(() => '');
      if (err) return out;
      out = await getOutput();
      if (out.includes(needle)) return out;
      // Fallback to body text if output panel rendering differs
      if (!out || out.includes('Enter input') || out.includes('Try sample')) {
        const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
        if (body.includes(needle)) return body;
      }
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case: ENCODE realistic HTML snippet with &, <, >, ", '
  const customEncode = `<p class="note">Tom & Jerry's "Best" Picks > Others</p>`;
  const expectedEncoded = `&lt;p class=&quot;note&quot;&gt;Tom &amp; Jerry&#39;s &quot;Best&quot; Picks &gt; Others&lt;/p&gt;`;
  t.note(`encode input: ${customEncode}`);
  t.note(`expected encoded: ${expectedEncoded}`);

  await t.fill('input', customEncode);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }

  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1.includes(`Tom & Jerry's`), 'custom encode input entered into textarea');

  await t.clickButton(/Convert Entities/i);

  let out1 = await waitForIncludes('&lt;p', 20000);
  if (!out1.includes('&lt;p')) {
    // broader fallback for diagnostics
    out1 = await getOutput();
    const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (body.includes('&lt;p')) out1 = body;
  }
  t.note(`encode output: ${(out1 || '').slice(0, 600).replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'encode output non-empty');
  t.assert(out1.includes('&lt;p class=&quot;note&quot;&gt;'), 'encoded: <p class="note"> -> &lt;p class=&quot;note&quot;&gt;');
  t.assert(out1.includes('Tom &amp; Jerry&#39;s'), 'encoded: & -> &amp; and \' -> &#39;');
  t.assert(out1.includes('&quot;Best&quot;'), 'encoded: " -> &quot;');
  t.assert(out1.includes('Picks &gt; Others'), 'encoded: > -> &gt;');
  t.assert(out1.includes('&lt;/p&gt;'), 'encoded: </p> -> &lt;/p&gt;');
  t.assert(out1.includes(expectedEncoded), 'encode output equals fully expected encoded string');
  t.assert(!out1.includes(customEncode), 'encode output does not contain raw unescaped input');

  // Capture download if the workbench offers one (bonus; output text is primary evidence)
  const clicked1 = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked after encode: ${clicked1}`);
  const saved1 = await t.saveDownloads().catch(() => []);
  t.note(`saved downloads after encode: ${JSON.stringify(saved1)}`);
  if (saved1.length > 0) {
    t.assert(saved1.every((d) => d.bytes > 0), 'encode download(s) non-empty');
    let dlText1 = '';
    for (const d of saved1) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'html-entities', d.name);
      try { dlText1 += fs.readFileSync(p, 'utf8') + '\n'; } catch {}
    }
    if (dlText1) {
      t.assert(dlText1.includes(expectedEncoded), 'downloaded encode file contains expected encoded text');
    } else {
      t.note('encode download file not readable from expected path; relied on output text');
    }
  } else {
    t.note('no download captured after encode; relied on output text verification');
  }

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after encode${err1 ? ': ' + err1 : ''}`);

  // 2) DECODE custom realistic entity-encoded snippet
  const customDecode = `&lt;section id=&quot;hero&quot;&gt;Fish &amp; Chips &#39;Deluxe&#39;&lt;/section&gt;`;
  const expectedDecoded = `<section id="hero">Fish & Chips 'Deluxe'</section>`;
  t.note(`decode input: ${customDecode}`);
  t.note(`expected decoded: ${expectedDecoded}`);

  await t.fill('input', customDecode);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'decode'); } catch (e) { t.note(`select decode failed: ${e.message}`); }

  const filled2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2.includes('&lt;section'), 'custom decode input entered into textarea');

  await t.clickButton(/Convert Entities/i);

  let out2 = await waitForIncludes('<section id="hero">', 20000);
  if (!out2.includes('<section')) {
    out2 = await getOutput();
    const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (body.includes('<section')) out2 = body;
  }
  t.note(`decode output: ${(out2 || '').slice(0, 600).replace(/\n/g, ' | ')}`);
  t.assert(out2.length > 0, 'decode output non-empty');
  t.assert(out2.includes('<section id="hero">'), 'decoded: &lt;section id=&quot;hero&quot;&gt; -> <section id="hero">');
  t.assert(out2.includes(`Fish & Chips 'Deluxe'`), 'decoded: &amp; -> & and &#39; -> \'');
  t.assert(out2.includes(expectedDecoded), 'decode output equals fully expected decoded string');
  t.assert(!out2.includes('&lt;section'), 'decode output no longer contains &lt;section entity');

  // Round-trip sanity within assertions: encoded form decodes back (already covered by explicit decode above)
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after decode${err2 ? ': ' + err2 : ''}`);
}
