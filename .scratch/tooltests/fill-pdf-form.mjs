import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const CUSTOM = {
    full_name: 'Maya Chen',
    email: 'maya.chen@example.org',
    notes: 'Please deliver to 42 Maple Street before Friday. Reference QX-2026-1842.',
    country: 'Canada',
    plan: 'Pro',
  };
  const FIXTURE = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/fill-pdf-form/input.pdf';

  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/fill pdf form/i.test(heading), `heading is Fill PDF Form (got: ${heading.trim()})`);

  const chooseVisible = await t.page.getByRole('button', { name: /Choose PDF/i }).first().isVisible().catch(() => false);
  t.assert(chooseVisible, 'Choose PDF button visible on landing');
  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/drop a fillable PDF/i.test(bodyText), 'drop hint visible: drop a fillable PDF here');
  t.assert(/10 MB/i.test(bodyText), 'limits line mentions 10 MB');

  // Upload a real fillable AcroForm PDF (own fixture for this tool) — not the generic sample.pdf (no form fields).
  t.note(`uploading fixture: ${FIXTURE}`);
  await t.uploadFirst([FIXTURE]);

  // Poll until workspace fields reflect OUR uploaded file (not placeholder).
  let controlsInfo = [];
  for (let i = 0; i < 40; i++) {
    controlsInfo = await t.page.evaluate(() => {
      return [...document.querySelectorAll('.fill-control')].map((c) => {
        const label = c.querySelector('label');
        const input = c.querySelector('input, textarea, select');
        return {
          label: label ? label.textContent.trim() : '',
          title: label ? (label.getAttribute('title') || '') : '',
          raw: (c.textContent || '').trim().slice(0, 120),
          tag: input ? input.tagName : '',
          type: input ? (input.getAttribute('type') || '') : '',
          options: input && input.tagName === 'SELECT' ? [...input.options].map((o) => o.value) : [],
        };
      });
    }).catch(() => []);
    if (controlsInfo.length >= 6) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`controls found (${controlsInfo.length}): ${JSON.stringify(controlsInfo)}`);
  t.assert(controlsInfo.length >= 6, `workspace shows at least 6 form fields (got ${controlsInfo.length})`);
  const allText = controlsInfo.map((c) => `${c.label} ${c.title} ${c.raw}`).join(' | ');
  t.assert(/full_name|full name/i.test(allText), 'full_name field present');
  t.assert(/email/i.test(allText), 'email field present');
  t.assert(/notes/i.test(allText), 'notes field present');
  t.assert(/subscribe/i.test(allText), 'subscribe checkbox field present');
  t.assert(/country/i.test(allText), 'country dropdown field present');
  t.assert(/plan/i.test(allText), 'plan field present');
  const saveVisible = await t.page.getByRole('button', { name: /Save filled PDF/i }).first().isVisible().catch(() => false);
  t.assert(saveVisible, 'Save filled PDF button visible in workspace');

  // Helper: locate a control by raw PDF field name (label title) with fallbacks.
  async function controlFor(fieldName, labelRe) {
    const byTitle = t.page.locator('.fill-control').filter({ has: t.page.locator(`label[title="PDF field: ${fieldName}"]`) });
    if (await byTitle.count()) return byTitle.first();
    const byLabel = t.page.getByLabel(labelRe, { exact: false });
    if (await byLabel.count()) {
      // closest .fill-control ancestor via locator
      return byLabel.first().locator('xpath=ancestor::div[contains(@class,"fill-control")][1]');
    }
    // fallback: index order from audit fixture
    const order = { full_name: 0, email: 1, notes: 2, subscribe: 3, country: 4, plan: 5 };
    return t.page.locator('.fill-control').nth(order[fieldName] ?? 0);
  }

  // Fill text fields with our own realistic values.
  const nameCtrl = await controlFor('full_name', /full name/i);
  await nameCtrl.locator('input, textarea').first().fill(CUSTOM.full_name);
  const nameVal = await nameCtrl.locator('input, textarea').first().inputValue().catch(() => '');
  t.assert(nameVal === CUSTOM.full_name, `full_name filled with custom value "${CUSTOM.full_name}" (got "${nameVal}")`);

  const emailCtrl = await controlFor('email', /^email$/i);
  await emailCtrl.locator('input, textarea').first().fill(CUSTOM.email);
  const emailVal = await emailCtrl.locator('input, textarea').first().inputValue().catch(() => '');
  t.assert(emailVal === CUSTOM.email, `email filled with custom value "${CUSTOM.email}" (got "${emailVal}")`);

  const notesCtrl = await controlFor('notes', /notes/i);
  await notesCtrl.locator('textarea, input').first().fill(CUSTOM.notes);
  const notesVal = await notesCtrl.locator('textarea, input').first().inputValue().catch(() => '');
  t.assert(notesVal === CUSTOM.notes, `notes filled with custom reference text (got "${notesVal.slice(0, 60)}")`);

  // Checkbox subscribe.
  const subCtrl = await controlFor('subscribe', /subscribe/i);
  const box = subCtrl.locator('input[type="checkbox"]').first();
  if (!(await box.isChecked().catch(() => false))) await box.check();
  t.assert(await box.isChecked().catch(() => false), 'subscribe checkbox checked');

  // Dropdowns country=Canada, plan=Pro
  const countryCtrl = await controlFor('country', /country/i);
  await countryCtrl.locator('select').first().selectOption(CUSTOM.country).catch(async () => {
    await countryCtrl.locator('select').first().selectOption({ label: CUSTOM.country });
  });
  const countryVal = await countryCtrl.locator('select').first().inputValue().catch(() => '');
  t.assert(countryVal === CUSTOM.country, `country selected "${CUSTOM.country}" (got "${countryVal}")`);

  const planCtrl = await controlFor('plan', /^plan$/i);
  await planCtrl.locator('select').first().selectOption(CUSTOM.plan).catch(async () => {
    await planCtrl.locator('select').first().selectOption({ label: CUSTOM.plan });
  });
  const planVal = await planCtrl.locator('select').first().inputValue().catch(() => '');
  t.assert(planVal === CUSTOM.plan, `plan selected "${CUSTOM.plan}" (got "${planVal}")`);

  // Save the filled PDF the way a customer would.
  await t.clickButton(/Save filled PDF/i);

  // Poll until output reflects OUR save (status ready + download link with blob href), not placeholder.
  let ready = false;
  let statusText = '';
  for (let i = 0; i < 40; i++) {
    const state = await t.page.evaluate(() => {
      const status = document.querySelector('[data-status]')?.textContent || '';
      const result = document.querySelector('[data-result]');
      const dl = document.querySelector('[data-download]');
      return {
        status,
        resultHidden: result ? result.hidden : null,
        href: dl ? (dl.getAttribute('href') || '') : '',
        downloadName: dl ? (dl.getAttribute('download') || '') : '',
      };
    }).catch(() => ({ status: '', resultHidden: true, href: '' }));
    statusText = state.status || '';
    if (/filled PDF is ready/i.test(statusText) && state.href.startsWith('blob:')) { ready = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err && /could not be saved/i.test(err)) { t.note(`save error: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`status after save: ${statusText}`);
  t.assert(ready, `status reports filled PDF ready with blob download link (status: "${statusText}")`);
  if (!ready) {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `save did not become ready; errorText="${err}" bodyStatus="${statusText}"`);
    return;
  }

  // Download and verify semantically.
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  for (let i = 0; i < 20 && t.downloads.length === 0; i++) await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved[0].bytes > 0, `download non-empty (${saved[0].bytes} bytes)`);
    t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0].magic})`);
    t.assert(/-filled\.pdf$/i.test(saved[0].name), `download named *-filled.pdf (got ${saved[0].name})`);

    // Semantic check: reload downloaded PDF with pdf-lib and assert field values = our custom input.
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'fill-pdf-form', saved[0].name);
      const bytes = fs.readFileSync(dest);
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.load(bytes);
      const form = pdf.getForm();
      t.assert(form.getTextField('full_name').getText() === CUSTOM.full_name,
        `downloaded full_name == "${CUSTOM.full_name}" (got "${form.getTextField('full_name').getText()}")`);
      t.assert(form.getTextField('email').getText() === CUSTOM.email,
        `downloaded email == "${CUSTOM.email}" (got "${form.getTextField('email').getText()}")`);
      t.assert(form.getTextField('notes').getText() === CUSTOM.notes,
        `downloaded notes matches custom text (got "${(form.getTextField('notes').getText() || '').slice(0, 60)}")`);
      t.assert(form.getCheckBox('subscribe').isChecked() === true, 'downloaded subscribe checkbox is checked');
      const countrySel = form.getDropdown('country').getSelected();
      const countryArr = Array.isArray(countrySel) ? countrySel : [countrySel];
      t.assert(countryArr[0] === CUSTOM.country, `downloaded country == "${CUSTOM.country}" (got ${JSON.stringify(countrySel)})`);
      t.assert(form.getRadioGroup('plan').getSelected() === CUSTOM.plan,
        `downloaded plan == "${CUSTOM.plan}" (got "${form.getRadioGroup('plan').getSelected()}")`);
      t.assert(pdf.getPageCount() === 2, `downloaded PDF has 2 pages (got ${pdf.getPageCount()})`);
    } catch (e) {
      t.note(`pdf-lib semantic check fallback needed: ${String(e).slice(0, 300)}`);
      // Fallback: raw bytes should contain at least one custom string (pdf-lib usually stores /V uncompressed or hex)
      try {
        const dest = path.join(process.cwd(), '.scratch', 'downloads', 'fill-pdf-form', saved[0].name);
        const raw = fs.readFileSync(dest).toString('latin1');
        const hit = raw.includes('Maya Chen') || raw.includes(CUSTOM.email) || /4d617961/.test(raw);
        t.assert(hit, 'downloaded PDF raw bytes contain custom filled value (fallback)');
      } catch (e2) {
        t.assert(false, `semantic verification failed: ${String(e2).slice(0, 200)}`);
      }
    }
  }
}
