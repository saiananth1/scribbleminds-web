export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/ipv4|ip converter|decimal.*binary.*hex/i.test(h), `heading mentions IPv4/IP converter: ${h}`);

  // Controls present: input field (text or textarea named input) and Convert IP button
  const inputCount = await t.page.locator('textarea[name="input"], input[name="input"]').count();
  const buttonCount = await t.page.getByRole('button', { name: /convert ip/i }).count();
  t.note(`inputCount=${inputCount} buttonCount=${buttonCount}`);
  t.assert(inputCount > 0, `input field present (count=${inputCount})`);
  t.assert(buttonCount > 0, `Convert IP button present (count=${buttonCount})`);

  // PRIMARY real use case: custom realistic IP, not the default 192.168.1.10 and not Try sample
  const ip = '172.16.254.89';
  const parts = ip.split('.').map(Number);
  const intVal = (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0).toString();
  const hexBody = parts.map((p) => p.toString(16).padStart(2, '0')).join('');
  const hexUpper = `0x${hexBody.toUpperCase()}`;
  const binary = parts.map((p) => p.toString(2).padStart(8, '0')).join('.');
  const ipv6Mapped = `::ffff:${hexBody.slice(0, 4)}:${hexBody.slice(4)}`;
  t.note(`custom ip=${ip} int=${intVal} hex=${hexUpper} binary=${binary} ipv6=${ipv6Mapped}`);

  // Fill custom input the way a customer would
  let filled = false;
  try {
    await t.fill('input', ip);
    filled = true;
  } catch (e) {
    t.note(`fill('input') failed: ${e.message}, trying fallback`);
  }
  if (!filled) {
    // fallback: first text input or textarea
    try { await t.fillFirstInput(ip); filled = true; }
    catch (e) { t.note(`fillFirstInput failed: ${e.message}`); }
  }
  if (!filled) {
    try { await t.fillFirstTextarea(ip); filled = true; }
    catch (e) { t.note(`fillFirstTextarea failed: ${e.message}`); }
  }
  t.assert(filled, 'custom IP filled into input');

  // Verify field value reflects custom input before running
  const fieldVal = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"], input[name="input"]');
    return el ? (el.value || '') : '';
  }).catch(() => '');
  t.note(`field value after fill: ${fieldVal}`);
  t.assert(fieldVal === ip, `field value is custom IP ${ip}`);

  // Run primary action
  await t.clickButton(/convert ip/i);

  // Poll until output reflects OUR custom input (waitSettled alone can false-positive on placeholder)
  let output = '';
  let combined = '';
  for (let i = 0; i < 50; i++) {
    await t.page.waitForTimeout(300);
    output = (await t.outputText().catch(() => '')) || '';
    if (!output) {
      output = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    combined = output;
    if (!combined.includes(intVal)) {
      // also check body as fallback for row-rendered tables outside data-wb-output
      const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      // only use body slice containing row labels to avoid header false positives; still record note
      if (bodyText.includes(intVal) || bodyText.includes(hexUpper)) {
        combined = bodyText;
        t.note(`found expected in body text while outputText empty/short`);
      }
    }
    if (combined.includes(intVal) && combined.includes(hexUpper)) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during poll: ${errNow}`); break; }
  }
  t.note(`output: ${output.slice(0, 600)}`);
  t.note(`combined contains int=${combined.includes(intVal)} hex=${combined.includes(hexUpper)} binary=${combined.includes(binary)} ipv6=${combined.includes(ipv6Mapped)} ip=${combined.includes(ip)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error shown${err ? ': ' + err : ''}`);

  // Semantic assertions: correctly transformed expected values for 172.16.254.89
  t.assert(combined.includes(ip), `output contains dotted decimal ${ip}`);
  t.assert(combined.includes(intVal), `output contains 32-bit integer ${intVal}`);
  t.assert(combined.includes(hexUpper), `output contains hex ${hexUpper}`);
  t.assert(combined.includes(binary), `output contains binary ${binary}`);
  t.assert(combined.includes(ipv6Mapped), `output contains IPv6-mapped ${ipv6Mapped}`);

  // Guard against stale placeholder/default: output must NOT be still showing default-only conversion exclusively
  // Default 192.168.1.10 int is 3232235786, hex 0xC0A8010A — ensure our custom result replaced it in output area if present
  // (We already asserted custom values; this is an extra note/assert only if outputText is non-empty)
  if (output) {
    t.assert(!output.includes('3232235786'), 'output is not stale default 192.168.1.10 integer 3232235786');
  }
}
