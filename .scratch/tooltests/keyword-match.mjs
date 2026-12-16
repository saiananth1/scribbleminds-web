export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/Keyword/i.test(heading) && /Match/i.test(heading), `heading mentions Keyword Matcher: ${heading.trim()}`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Résumé text/i.test(bodyText), 'label "Résumé text" present');
  t.assert(/Target job keywords/i.test(bodyText), 'label "Target job keywords" present');
  t.assert(/Check Keyword Match/i.test(bodyText), 'primary "Check Keyword Match" button present');

  const inputCount = await t.page.locator('textarea[name="input"]').count();
  const kwCount = await t.page.locator('textarea[name="keywords"]').count();
  t.assert(inputCount > 0, `textarea[name=input] (résumé) present count=${inputCount}`);
  t.assert(kwCount > 0, `textarea[name=keywords] present count=${kwCount}`);

  // PRIMARY real use case with OWN realistic input (not Try sample, which uses
  // TypeScript/Astro/WebAssembly/Playwright/Docker/GraphQL):
  // A product-manager résumé vs a job spec that overlaps partly.
  const resume =
    'Senior Product Manager with six years leading B2B SaaS roadmaps, A/B testing, SQL analytics, and Agile stakeholder management for fintech products. Built onboarding experiments that lifted activation by 32% and shipped a self-serve billing roadmap with design and engineering partners.';
  const keywords = 'Product Manager, B2B SaaS, SQL, A/B Testing, Roadmap, Kubernetes, Figma';

  // Expected semantics (case-insensitive substring, per tool):
  // Matched (5): Product Manager, B2B SaaS, SQL, A/B Testing, Roadmap (via "roadmaps"/"roadmap")
  // Missing (2): Kubernetes, Figma
  // Match rate: 71% (5 of 7 keywords)

  await t.fill('input', resume);
  await t.fill('keywords', keywords);
  t.note(`filled custom resume + keywords: ${keywords}`);

  const filledInput = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  const filledKw = await t.page.locator('textarea[name="keywords"]').first().inputValue().catch(() => '');
  t.assert(filledInput.includes('Senior Product Manager'), 'custom résumé text entered');
  t.assert(filledKw.includes('Kubernetes') && filledKw.includes('Figma'), 'custom keywords entered');

  // Run the way a customer would
  await t.clickButton('Check Keyword Match');

  // Poll for expected result (waitSettled alone can return early on placeholder/stale output)
  let output = '';
  let meta = '';
  let pageText = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText();
    meta = (await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '')) || '';
    pageText = await t.page.locator('body').innerText().catch(() => '');
    if (/71%/.test(output + ' ' + meta + ' ' + pageText) && /Kubernetes/.test(output + ' ' + pageText)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output: ${JSON.stringify(output.slice(0, 800))}`);
  t.note(`meta: ${JSON.stringify(meta.trim().slice(0, 300))}`);

  const combined = `${output}\n${meta}\n${pageText}`;

  t.assert(output.length > 0 && !/Enter input or click Try sample/i.test(output), 'produced output (not placeholder)');
  t.assert(/71%/.test(combined), 'match rate 71% shown (5 of 7)');
  t.assert(/5 of 7/.test(combined), 'counts "5 of 7 keywords" shown');
  t.assert(/Matched \(5\)/.test(combined), 'Matched (5) row shown');
  t.assert(/Missing \(2\)/.test(combined), 'Missing (2) row shown');
  t.assert(/Product Manager/.test(combined), 'matched contains Product Manager');
  t.assert(/B2B SaaS/.test(combined), 'matched contains B2B SaaS');
  t.assert(/SQL/.test(combined), 'matched contains SQL');
  t.assert(/A\/B Testing/.test(combined), 'matched contains A/B Testing');
  t.assert(/Roadmap/.test(combined), 'matched contains Roadmap');
  t.assert(/Kubernetes/.test(combined) && /Figma/.test(combined), 'missing contains Kubernetes and Figma');

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
