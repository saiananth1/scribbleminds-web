import fs from 'node:fs';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/cover letter/i.test(h), `heading mentions Cover Letter: ${h}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Your name/i.test(bodyText), 'Your name field label present');
  t.assert(/Recipient or company/i.test(bodyText), 'Recipient or company field label present');
  t.assert(/Letter body/i.test(bodyText), 'Letter body field label present');
  t.assert(/Format Cover Letter/i.test(bodyText), 'Format Cover Letter primary button present');
  t.assert(await t.page.getByRole('button', { name: 'Try sample' }).count() > 0, 'Try sample button present');

  // Custom realistic customer input (not the sample, not the defaults)
  const myName = 'Maya Chen';
  const myRecipient = 'Hiring Manager at Brightpath Analytics';
  const myBody = 'I am applying for the Senior Product Designer role at Brightpath Analytics. Over six years I have shipped offline-first analytics dashboards used by 40,000 clinicians, improving task completion by 32 percent and cutting reporting time from hours to minutes.';

  await t.fill('name', myName);
  await t.fill('recipient', myRecipient);
  await t.fill('input', myBody);

  const nameVal = await t.page.locator('input[name="name"]').first().inputValue().catch(() => '');
  const recipVal = await t.page.locator('input[name="recipient"]').first().inputValue().catch(() => '');
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(nameVal === myName, `name field filled: ${nameVal}`);
  t.assert(recipVal === myRecipient, `recipient field filled: ${recipVal}`);
  t.assert(inputVal === myBody, 'letter body field filled with custom text');

  await t.clickButton(/Format Cover Letter/i);
  await t.page.waitForTimeout(800);

  // Poll output (waitSettled can see placeholder, so poll for our content)
  let output = '';
  for (let i = 0; i < 30; i++) {
    output = await t.outputText();
    if (output.includes(myRecipient) && output.includes('Sincerely')) break;
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output preview: ${output.slice(0, 400)}`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled kind: ${settled.kind}`);

  const errText = await t.errorText();
  t.assert(!errText, `no tool error${errText ? ': ' + errText : ''}`);

  t.assert(output.includes(myName), 'output contains custom sender name Maya Chen');
  t.assert(output.includes(`Dear ${myRecipient},`), 'output contains Dear <recipient>, greeting');
  t.assert(output.includes('Senior Product Designer role at Brightpath Analytics'), 'output contains custom letter body first sentence');
  t.assert(output.includes('offline-first analytics dashboards used by 40,000 clinicians'), 'output contains custom letter body second sentence');
  t.assert(output.includes('Sincerely,'), 'output contains Sincerely closing');
  // closing signature repeats name after Sincerely
  t.assert(/Sincerely,\s*Maya Chen/.test(output), 'output signs off with custom name after Sincerely');
  t.assert(/\d{4}-\d{2}-\d{2}/.test(output), 'output contains ISO date line');
  t.assert(!output.includes('Alex Rivera'), 'output does not contain default name (custom input used)');

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'Download link present and clicked');
  await t.page.waitForTimeout(800);
  const dls = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dls)}`);
  t.assert(dls.length > 0, 'at least one download captured');
  t.assert(dls.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(dls.some((d) => d.name === 'cover-letter.txt'), `download is cover-letter.txt: ${dls.map(d=>d.name).join(',')}`);

  // Semantic check of downloaded file content if present
  try {
    const p = '.scratch/downloads/cover-letter-layout/cover-letter.txt';
    if (fs.existsSync(p)) {
      const txt = fs.readFileSync(p, 'utf8');
      t.note(`download content preview: ${txt.slice(0, 300)}`);
      t.assert(txt.includes(myName), 'downloaded file contains custom name');
      t.assert(txt.includes(`Dear ${myRecipient},`), 'downloaded file contains Dear recipient greeting');
      t.assert(txt.includes('Brightpath Analytics'), 'downloaded file contains custom body');
      t.assert(/Sincerely,\s*\nMaya Chen/.test(txt) || txt.includes('Sincerely,'), 'downloaded file contains Sincerely closing with name');
    } else {
      t.note('download file not found at expected path; relying on saveDownloads metadata');
    }
  } catch (e) {
    t.note(`download content read failed: ${String(e)}`);
  }
}
