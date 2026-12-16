import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Printable Résumé Formatter/i.test(h || ''), `heading is Printable Résumé Formatter: ${h}`);
  t.note(`heading=${h}`);

  for (const name of ['name', 'contact', 'input']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `control present name=${name} count=${count}`);
  }
  const formatCount = await t.page.getByRole('button', { name: /Format Résumé/i }).count();
  t.assert(formatCount > 0, `Format Résumé button present count=${formatCount}`);

  // OWN realistic custom input (not Try sample alone)
  const customName = 'Jordan Patel';
  const customContact = 'jordan.patel@example.org · Austin, TX · (555) 214-8907';
  const customBody = [
    'EXPERIENCE',
    'Senior Data Analyst · Brightline Analytics (2021–Present)',
    '- Built SQL pipelines cutting weekly reporting time by 42%',
    '- Shipped Tableau dashboards used by 180 operations staff',
    '',
    'SKILLS',
    'SQL, Python, Tableau, dbt, A/B testing',
    '',
    'EDUCATION',
    'M.S. Business Analytics · UT Austin (2020)',
  ].join('\n');

  await t.fill('name', customName);
  await t.fill('contact', customContact);
  await t.fill('input', customBody);

  const nameVal = await t.page.locator('[name="name"]').inputValue().catch(() => '');
  const contactVal = await t.page.locator('[name="contact"]').inputValue().catch(() => '');
  const inputVal = await t.page.locator('[name="input"]').inputValue().catch(() => '');
  t.assert(nameVal === customName, `name field value=${nameVal}`);
  t.assert(contactVal === customContact, `contact field value=${contactVal}`);
  t.assert(inputVal.includes('Brightline Analytics'), 'body field contains Brightline Analytics');
  t.assert(inputVal.includes('42%'), 'body field contains 42% metric');

  // Primary action as a customer would
  await t.clickButton(/Format Résumé/i);
  await t.page.waitForTimeout(800);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);

  let outText = settled.kind === 'output' ? (settled.output || '') : await t.outputText();
  if (!outText) {
    outText = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  }
  if (!outText) {
    outText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  outText = String(outText || '');
  t.note(`output=${outText.slice(0, 800)}`);

  t.assert(settled.kind !== 'error', `no tool error settled=${settled.kind} error=${settled.error || ''}`);
  t.assert(outText.includes(customName.toUpperCase()), 'output contains uppercased name JORDAN PATEL');
  t.assert(outText.includes(customContact), 'output contains custom contact line');
  t.assert(outText.includes('============================================================'), 'output contains separator line');
  t.assert(outText.includes('Senior Data Analyst · Brightline Analytics (2021–Present)'), 'output contains custom role line');
  t.assert(outText.includes('cutting weekly reporting time by 42%'), 'output contains custom bullet with 42%');
  t.assert(outText.includes('SQL, Python, Tableau, dbt, A/B testing'), 'output contains custom skills line');
  t.assert(outText.includes('M.S. Business Analytics · UT Austin (2020)'), 'output contains custom education line');

  // Download captured file semantics: resume.txt, non-empty, correct contents
  const linkTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].map((a) => (a.textContent || '').trim()).filter(Boolean)
  );
  t.note(`links=${JSON.stringify(linkTexts)}`);

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(saved[0] && /resume\.txt$/i.test(saved[0].name || ''), `download is resume.txt name=${saved[0]?.name}`);

  if (saved[0]?.name) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'resume-layout', saved[0].name);
    let content = '';
    try { content = fs.readFileSync(dest, 'utf8'); } catch (e) { t.note(`read download failed ${e}`); }
    t.note(`downloadContent=${content.slice(0, 800)}`);
    t.assert(content.includes('JORDAN PATEL'), 'downloaded txt contains JORDAN PATEL');
    t.assert(content.includes(customContact), 'downloaded txt contains custom contact');
    t.assert(content.includes('Brightline Analytics'), 'downloaded txt contains Brightline Analytics');
    t.assert(content.includes('42%'), 'downloaded txt contains 42% metric');
    t.assert(content.includes('UT Austin (2020)'), 'downloaded txt contains education');
  }
}
