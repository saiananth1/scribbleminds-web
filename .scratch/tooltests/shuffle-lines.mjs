export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/shuffle/i.test(heading), `heading mentions shuffle: "${heading.trim()}"`);

  // Primary control: textarea named "input" labelled "Lines to shuffle"
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present for lines to shuffle');

  const shuffleBtn = t.page.getByRole('button', { name: /shuffle lines/i }).first();
  t.assert((await shuffleBtn.count()) > 0, '"Shuffle Lines" action button present');

  // Custom realistic input — NOT the built-in sample (Team A..D)
  const customLines = [
    'Priya Nair — Grand Prize Winner',
    'Marcus Chen — Runner Up',
    'Sofia Alvarez — Third Place',
    'Kenji Tanaka — Honorable Mention',
    'Aisha Bello — Audience Choice',
    "Liam O'Connor — Wildcard Entry",
  ];
  const customInput = customLines.join('\n');

  await t.fill('input', customInput);

  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customInput, 'custom input filled into input textarea verbatim');

  // Run the tool the way a customer would
  await t.clickButton(/shuffle lines/i);

  // Poll until output reflects OUR custom input (avoid waitSettled placeholder false-positive)
  let output = '';
  let sawAllLines = false;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    if (output && customLines.every((l) => output.includes(l))) {
      sawAllLines = true;
      break;
    }
    const err = await t.errorText();
    if (err) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`polled output: ${JSON.stringify(output.slice(0, 500))}`);

  const errorText = await t.errorText();
  t.assert(!errorText, `no tool error displayed (error="${errorText}")`);
  t.assert(sawAllLines, 'output contains every custom line after shuffle');
  t.assert(output.length > 0, 'output is non-empty');

  // Semantic verification: shuffled output is a permutation of the input
  // Output container may include meta text like "Shuffled 6 line(s)." — extract lines that match our set
  const outputLines = output.split('\n').map((s) => s.trim()).filter(Boolean);
  const extracted = outputLines.filter((l) => customLines.includes(l));
  const sortedExtracted = [...extracted].sort();
  const sortedExpected = [...customLines].sort();
  t.assert(extracted.length === customLines.length, `output contains exactly ${customLines.length} custom lines (found ${extracted.length})`);
  t.assert(JSON.stringify(sortedExtracted) === JSON.stringify(sortedExpected), 'sorted output lines exactly equal sorted input lines (permutation, nothing lost/added/duplicated)');
  t.assert(new Set(extracted).size === customLines.length, 'each custom line appears exactly once (no duplicates)');

  // Meta should report the count if present in output container
  if (/Shuffled\s+\d+/i.test(output)) {
    t.assert(/Shuffled\s+6\s+line/i.test(output), 'meta reports "Shuffled 6 line(s)"');
  } else {
    t.note('no "Shuffled N" meta found in output container text; permutation checks above are authoritative');
  }

  t.note(`order after shuffle: ${JSON.stringify(extracted)}`);
  const sameOrder = JSON.stringify(extracted) === JSON.stringify(customLines);
  t.note(sameOrder ? 'order coincidentally unchanged (valid shuffle outcome)' : 'order differs from input (shuffled)');
}
