export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || "";
  t.note(`heading: ${heading}`);
  t.assert(/Random/i.test(heading), `heading mentions Random: "${heading.trim()}"`);
  t.assert(/Picker/i.test(heading), `heading mentions Picker: "${heading.trim()}"`);

  // Controls a customer would look for.
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `Choices textarea present (count=${textareaCount})`);

  const pickBtnCount = await t.page.getByRole("button", { name: "Pick Random" }).count();
  t.assert(pickBtnCount >= 1, `Pick Random button present (count=${pickBtnCount})`);

  const bodyText = await t.page.locator("body").innerText().catch(() => "");
  t.assert(/Choices \(one per line\)/.test(bodyText), "Choices (one per line) label visible");

  async function pollOutput(predicate, timeoutMs = 15000) {
    const start = Date.now();
    let out = "";
    while (Date.now() - start < timeoutMs) {
      if (typeof t.outputText === "function") out = await t.outputText();
      else out = await t.page.locator("[data-wb-output]").first().textContent().catch(() => "");
      out = (out || "").trim();
      if (predicate(out)) return out;
      await t.page.waitForTimeout(250);
    }
    return out;
  }

  async function metaText() {
    return (await t.page.locator("[data-wb-meta]").first().textContent().catch(() => "")) || "";
  }

  // PRIMARY real use case with my OWN realistic input: a raffle / winner draw
  // among six named entrants (not Try sample).
  const choices = [
    "Maya Chen",
    "Jordan Patel",
    "Sofia Ramirez",
    "Liam O'Connor",
    "Priya Nair",
    "Alex Kim",
  ];
  await t.fill("input", choices.join("\n"));

  const entered = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => "");
  t.assert(entered === choices.join("\n"), `custom choices entered verbatim: ${entered.replace(/\n/g, " | ")}`);

  // Run the way a customer would: click the primary action.
  await t.clickButton("Pick Random");
  const settled1 = await t.waitSettled(8000).catch(() => null);
  t.note(`settled1: ${settled1 ? `${settled1.kind} ${settled1.error || ""}` : "n/a"}`);

  const firstOutput = await pollOutput((o) => choices.includes(o), 15000);
  const firstMeta = (await metaText()).trim();
  t.note(`first pick output="${firstOutput}" meta="${firstMeta}"`);
  t.assert(
    choices.includes(firstOutput),
    `picked output is exactly one submitted choice: "${firstOutput}" in [${choices.join(", ")}]`,
  );
  t.assert(/Selected from 6 choice\(s\)/.test(firstMeta), `meta reports 6 choices: "${firstMeta}"`);

  // Deterministic control case: single entry must always be the pick.
  // This proves the output is the correctly transformed (selected) value,
  // not just any text on the page.
  const single = "Priya Nair - Grand Prize Winner";
  await t.fill("input", single);
  await t.clickButton("Pick Random");
  await t.waitSettled(8000).catch(() => null);

  const secondOutput = await pollOutput((o) => o === single, 15000);
  const secondMeta = (await metaText()).trim();
  t.note(`single-entry output="${secondOutput}" meta="${secondMeta}"`);
  t.assert(secondOutput === single, `single-entry pick is exactly "${single}" (got "${secondOutput}")`);
  t.assert(/Selected from 1 choice\(s\)/.test(secondMeta), `meta reports 1 choice: "${secondMeta}"`);

  const errText = await t.page.evaluate(() => {
    const el = document.querySelector("[data-wb-error]");
    return el && !el.hidden ? (el.textContent || "").trim() : "";
  }).catch(() => "");
  t.assert(!errText, `no tool error shown${errText ? `: ${errText}` : ""}`);
}
