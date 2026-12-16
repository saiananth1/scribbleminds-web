import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/YAML/i.test(h), `heading mentions YAML: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');
  const modeCount = await t.page.locator('select[name="mode"]').count();
  t.assert(modeCount > 0, 'select[name=mode] present');

  let modeOptions = [];
  try {
    modeOptions = await t.page.locator('select[name="mode"] option').evaluateAll((els) => els.map((e) => e.value));
  } catch {}
  t.note(`mode options: ${JSON.stringify(modeOptions)}`);
  t.assert(modeOptions.includes('format'), 'mode option "format" present');
  t.assert(modeOptions.includes('to-json'), 'mode option "to-json" present');

  const buttonCount = await t.page.getByRole('button', { name: /YAML/i }).count();
  t.assert(buttonCount > 0, 'primary YAML button present');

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

  const waitForOutput = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err && out.includes('ScribbleDeploy')) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom messy YAML in format mode (own realistic deploy config, distinctive marker)
  const customYaml = [
    'appName:   ScribbleDeploy-XYZ   ',
    'version: 3',
    'production:   true',
    'owner:',
    '  name: Maya Patel',
    '  email: maya@example.com',
    'ports:',
    '  - 8080',
    '  - 443',
    'features:',
    '  - yaml-format',
    '  - json-convert',
  ].join('\n');

  await t.fill('mode', 'format');
  await t.fill('input', customYaml);
  t.note(`filled custom messy YAML len=${customYaml.length} mode=format`);

  await t.clickButton('YAML');
  let out1 = await waitForOutput('appName: ScribbleDeploy-XYZ', 20000);
  t.note(`output1 (format): ${out1.slice(0, 500).replace(/\n/g, ' | ')}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after format${err1 ? ': ' + err1 : ''}`);
  t.assert(out1.length > 0, 'format output non-empty');
  t.assert(out1.includes('appName: ScribbleDeploy-XYZ'), 'format output contains normalized "appName: ScribbleDeploy-XYZ"');
  t.assert(!out1.includes('appName:   '), 'format output normalized extra spaces after colon');
  t.assert(/version:\s*3\b/.test(out1), 'format output contains "version: 3"');
  t.assert(/production:\s*true/.test(out1), 'format output contains "production: true"');
  t.assert(out1.includes('  name: Maya Patel'), 'format output preserves nested 2-space indent for owner.name');
  t.assert(out1.includes('maya@example.com'), 'format output contains owner email maya@example.com');
  t.assert(out1.includes('- 8080') && out1.includes('- 443'), 'format output contains ports list 8080/443');
  t.assert(out1.includes('- yaml-format') && out1.includes('- json-convert'), 'format output contains features list');

  // 2) Same custom YAML converted to JSON (to-json mode)
  await t.fill('mode', 'to-json');
  await t.clickButton('YAML');
  let out2 = await waitForOutput('"ScribbleDeploy-XYZ"', 20000);
  t.note(`output2 (to-json): ${out2.slice(0, 600).replace(/\n/g, ' | ')}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after to-json${err2 ? ': ' + err2 : ''}`);
  t.assert(out2.length > 0, 'to-json output non-empty');
  t.assert(out2.includes('"appName": "ScribbleDeploy-XYZ"'), 'to-json output contains appName ScribbleDeploy-XYZ');

  let parsed = null;
  try {
    const s = out2.indexOf('{');
    const e2 = out2.lastIndexOf('}');
    parsed = JSON.parse(out2.slice(s, e2 + 1));
  } catch (e) { t.note(`to-json parse failed: ${String(e).slice(0, 200)}`); }
  t.assert(!!parsed, 'to-json output contains parseable JSON object');
  if (parsed) {
    t.assert(parsed.appName === 'ScribbleDeploy-XYZ', 'parsed JSON appName correct');
    t.assert(parsed.version === 3 && typeof parsed.version === 'number', 'parsed JSON version is number 3');
    t.assert(parsed.production === true, 'parsed JSON production is boolean true');
    t.assert(parsed.owner && parsed.owner.name === 'Maya Patel' && parsed.owner.email === 'maya@example.com', 'parsed JSON nested owner correct');
    t.assert(Array.isArray(parsed.ports) && parsed.ports.length === 2 && parsed.ports[0] === 8080 && parsed.ports[1] === 443, 'parsed JSON ports [8080,443] correct');
    t.assert(Array.isArray(parsed.features) && parsed.features.includes('yaml-format') && parsed.features.includes('json-convert'), 'parsed JSON features array correct');
  }

  // Download if offered (output text is primary evidence; do not fake a pass on download alone)
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  if (clicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if offered');
      const first = saved.find((d) => d.bytes > 0);
      if (first) {
        let txt = '';
        try { txt = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'yaml-formatter', first.name), 'utf8'); } catch (e) { t.note(`read download failed: ${e.message}`); }
        t.assert(txt.includes('ScribbleDeploy-XYZ'), 'downloaded file contains ScribbleDeploy-XYZ marker');
      }
    } else {
      t.note('download link clicked but no download captured; relying on output assertions');
    }
  } else {
    t.note('no download link offered for yaml-formatter; relying on output text assertions');
  }
}
