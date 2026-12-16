export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Screenshot/i.test(h || ''), `heading is PDF Screenshot: ${h}`);

  // Controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present count=${fileCount}`);

  const btnCount = await t.page.getByRole('button', { name: /PDF Screenshot/i }).count();
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount > 0, 'primary PDF Screenshot button present');

  // Custom realistic use: upload sample.pdf (2 pages), capture page 2 cropped region
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(600);

  // Fill custom values by name; fallback to nth input if needed
  async function setField(name, value) {
    try {
      const loc = t.page.locator(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).first();
      if (await loc.count()) { await loc.fill(String(value)); return true; }
    } catch (e) { t.note(`fill by name ${name} failed: ${e.message}`); }
    // fallback: try t.fill
    try { await t.fill(name, value); return true; } catch (e) { t.note(`t.fill ${name} failed: ${e.message}`); return false; }
  }

  // page=2 (default 1, sample has 2 pages), scale=1 (default 2), x=10, y=5, width=60, height=40 (percents)
  const okPage = await setField('page', '2');
  t.assert(okPage, 'set custom page=2');
  await setField('scale', '1');
  await setField('x', '10');
  await setField('y', '5');
  await setField('width', '60');
  await setField('height', '40');
  t.note('custom: sample.pdf page2 scale1 x10 y5 w60 h40');

  // Verify field values stuck (poll briefly)
  for (const [name, expect] of [['page','2'],['scale','1'],['width','60'],['height','40']]) {
    const v = await t.page.locator(`input[name="${name}"]`).first().inputValue().catch(() => '');
    t.note(`field ${name}=${v}`);
    t.assert(String(v) === expect, `field ${name}==${expect} got ${v}`);
  }

  await t.clickButton(/PDF Screenshot/i);
  t.note('clicked PDF Screenshot button');

  // Poll until output reflects custom page 2 (not placeholder/default page 1)
  let output = '';
  let found = false;
  const start = Date.now();
  while (Date.now() - start < 45000) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const base = out ? (out.textContent || '').trim() : '';
      const body = document.body ? (document.body.innerText || '') : '';
      return `${base}\n${body}`;
    }).catch(() => '');
    const err = await t.page.evaluate(() => {
      const el = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    if (err && /error|failed|choose|invalid/i.test(err)) {
      t.note(`error seen: ${err.slice(0,300)}`);
      // don't break immediately if output may still arrive; check below
    }
    if (/Screenshot of page 2/i.test(output)) { found = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after poll: ${output.slice(0,500)}`);
  t.assert(found, `output contains custom 'Screenshot of page 2': ${output.slice(0,200)}`);
  t.assert(/Screenshot of page 2 \(\d+ × \d+\)/.test(output), `output has dimensions for page2: ${output.slice(0,200)}`);
  // Cropped size check: at scale1, ~595*0.6=357 wide. Allow tolerance by parsing.
  const m = output.match(/\((\d+)\s*×\s*(\d+)\)/);
  if (m) {
    const w = parseInt(m[1],10), hh = parseInt(m[2],10);
    t.note(`parsed dims ${w}x${hh}`);
    t.assert(w > 300 && w < 420, `cropped width ~357 (60% of 595 at scale1) got ${w}`);
    t.assert(hh > 280 && hh < 400, `cropped height ~337 (40% of 842) got ${hh}`);
  } else {
    t.assert(false, 'could not parse output dimensions');
  }

  // Download
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured count=${saved.length}`);
  if (saved.length) {
    t.assert(saved[0].bytes > 0, `download non-empty bytes=${saved[0].bytes}`);
    t.assert(saved[0].magic === 'png', `download magic png got ${saved[0].magic} name=${saved[0].name}`);
    t.assert(/page-2/i.test(saved[0].name), `download filename contains page-2: ${saved[0].name}`);
    t.assert(/\.png$/i.test(saved[0].name), `download filename ends .png: ${saved[0].name}`);
    // PNG IHDR dimensions (bytes 16-24) should reflect 60% x 40% crop at scale 1
    try {
      const fs = await import('node:fs');
      const buf = fs.readFileSync(new URL(`../downloads/pdf-screenshot/${saved[0].name}`, import.meta.url));
      // import.meta.url is .scratch/tooltests/, so ../downloads works; fallback path below
      const w = buf.readUInt32BE(16), hh2 = buf.readUInt32BE(20);
      t.note(`PNG IHDR ${w}x${hh2}`);
      t.assert(w === 357 && hh2 === 337, `PNG IHDR 357x337 got ${w}x${hh2}`);
    } catch (e) {
      try {
        const fs = await import('node:fs');
        const buf = fs.readFileSync(`.scratch/downloads/pdf-screenshot/${saved[0].name}`);
        const w = buf.readUInt32BE(16), hh2 = buf.readUInt32BE(20);
        t.note(`PNG IHDR fallback ${w}x${hh2}`);
        t.assert(w === 357 && hh2 === 337, `PNG IHDR 357x337 got ${w}x${hh2}`);
      } catch (e2) { t.note(`IHDR read failed ${e2.message}`); t.assert(false, `PNG IHDR readable: ${e2.message}`); }
    }
  }

  const finalErr = await t.page.evaluate(() => {
    const el = document.querySelector('#tool-form-error, [data-wb-error]');
    return el ? (el.textContent||'').trim() : '';
  }).catch(()=> '');
  t.note(`finalError: ${finalErr}`);
}
