export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/YAML.*JSON/i.test(h), `heading mentions YAML to JSON: "${h}"`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert YAML \/ JSON/i.test(bodyText), 'primary Convert YAML / JSON button present in body');
  t.assert(/YAML or JSON input/i.test(bodyText), 'YAML or JSON input label present');
  t.assert(/Direction/i.test(bodyText), 'Direction control label present');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');
  const directionCount = await t.page.locator('select[name="direction"]').count();
  t.assert(directionCount > 0, 'select[name=direction] present');
  const buttonCount = await t.page.getByRole('button', { name: /Convert YAML \/ JSON/i }).count();
  t.assert(buttonCount > 0, 'Convert YAML / JSON button present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.note(`file input count: ${fileCount}`);
  t.assert(fileCount > 0, 'file import input present');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt.trim();
    }
    if (typeof t.outputText === 'function') {
      const txt2 = await t.outputText().catch(() => '');
      if (txt2) return txt2;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForOutput = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // Upload fixture first (customer import path), verify it populates textarea, then overwrite with custom input.
  await t.uploadFirst(['sample.yaml']);
  await t.page.waitForTimeout(1000);
  let afterUpload = '';
  try { afterUpload = await t.page.locator('textarea[name="input"]').first().inputValue(); } catch {}
  t.note(`textarea after upload sample.yaml: ${afterUpload.slice(0, 160).replace(/\n/g, ' | ')}`);
  t.assert(afterUpload.includes('Scribbleminds') && afterUpload.includes('612'), 'uploaded sample.yaml populates input (Scribbleminds / 612)');

  // 1) PRIMARY custom YAML -> JSON (own realistic config, distinctive values)
  const customYaml = [
    'name: ZephyrQuill99',
    'project: Harbor Library Checkout',
    'version: 42',
    'published: true',
    'owner: Lena Ortiz',
    'tags:',
    '  - lending',
    '  - mobile-renewal',
  ].join('\n');

  await t.fill('input', customYaml);
  // Direction select: yaml-to-json
  try { await t.fill('direction', 'yaml-to-json'); } catch (e) { t.note(`fill direction yaml-to-json failed: ${e.message}`); }
  t.note(`filled custom YAML len=${customYaml.length}`);

  await t.clickButton(/Convert YAML \/ JSON/i);
  let out1 = await waitForOutput('ZephyrQuill99', 15000);
  t.note(`output1 (first 400): ${out1.slice(0, 400).replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'YAML->JSON output non-empty');
  t.assert(out1.includes('ZephyrQuill99'), 'YAML->JSON output contains ZephyrQuill99');
  t.assert(out1.includes('Harbor Library Checkout'), 'YAML->JSON output contains project Harbor Library Checkout');
  t.assert(out1.includes('Lena Ortiz'), 'YAML->JSON output contains owner Lena Ortiz');
  t.assert(/"version":\s*42/.test(out1), 'YAML->JSON version is numeric 42');
  t.assert(/"published":\s*true/.test(out1), 'YAML->JSON published is boolean true');
  t.assert(out1.includes('mobile-renewal'), 'YAML->JSON tags contains mobile-renewal');

  let parsed1 = null;
  try {
    const s = out1.indexOf('{');
    const e2 = out1.lastIndexOf('}');
    parsed1 = JSON.parse(out1.slice(s, e2 + 1));
  } catch (e) { t.note(`output1 parse failed: ${String(e).slice(0, 160)}`); }
  t.assert(!!parsed1, 'YAML->JSON output contains parseable JSON object');
  if (parsed1) {
    t.assert(parsed1.name === 'ZephyrQuill99' && parsed1.project === 'Harbor Library Checkout', 'parsed JSON name/project correct');
    t.assert(parsed1.version === 42 && typeof parsed1.version === 'number', 'parsed JSON version is number 42');
    t.assert(parsed1.published === true, 'parsed JSON published is boolean true');
    t.assert(parsed1.owner === 'Lena Ortiz', 'parsed JSON owner correct');
    t.assert(Array.isArray(parsed1.tags) && parsed1.tags.includes('lending') && parsed1.tags.includes('mobile-renewal'), 'parsed JSON tags array correct');
  }

  // 2) Reverse direction JSON -> YAML with custom JSON
  const customJson = JSON.stringify({
    name: 'OrbitLantern77',
    code: 'QK-9182',
    count: 7,
    active: false,
    city: 'Portland',
  });

  await t.fill('input', customJson);
  try { await t.fill('direction', 'json-to-yaml'); } catch (e) { t.note(`fill direction json-to-yaml failed: ${e.message}`); }
  await t.clickButton(/Convert YAML \/ JSON/i);
  let out2 = await waitForOutput('OrbitLantern77', 15000);
  t.note(`output2 (first 400): ${out2.slice(0, 400).replace(/\n/g, ' | ')}`);
  t.assert(out2.length > 0, 'JSON->YAML output non-empty');
  t.assert(/name:\s*OrbitLantern77/.test(out2), 'JSON->YAML output contains "name: OrbitLantern77"');
  t.assert(/code:\s*QK-9182/.test(out2), 'JSON->YAML output contains "code: QK-9182"');
  t.assert(/count:\s*7/.test(out2), 'JSON->YAML output contains "count: 7"');
  t.assert(/active:\s*false/.test(out2), 'JSON->YAML output contains "active: false"');
  t.assert(/city:\s*Portland/.test(out2), 'JSON->YAML output contains "city: Portland"');
  t.assert(!out2.includes('"name"'), 'JSON->YAML output is YAML (no quoted JSON keys)');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);

  // Download if offered (tool may not provide one for this converter; output text is primary evidence)
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  if (clicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if offered');
    } else {
      t.note('download link clicked but no download captured (blob/copy UI); relying on output assertions');
    }
  } else {
    t.note('no download link offered for yaml-json; relying on output text assertions');
  }
}
