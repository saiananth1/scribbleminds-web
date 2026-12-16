export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/World Clock/i.test(h || ''), `heading is World Clock: ${JSON.stringify(h)}`);

  // Controls present (customer would see primary action; this tool has no fields)
  const runCount = await t.page.getByRole('button', { name: 'World Clock' }).count();
  t.assert(runCount > 0, `primary World Clock button present (count=${runCount})`);
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  const clearCount = await t.page.getByRole('button', { name: 'Clear' }).count();
  t.note(`buttons sample=${sampleCount} clear=${clearCount}`);
  const bodyTextStart = await t.page.locator('body').innerText();
  t.assert(/Current time across cities and time zones/i.test(bodyTextStart), 'page describes current time across cities/zones');

  const zones = ['UTC','America/New_York','America/Chicago','America/Los_Angeles','Europe/London','Europe/Berlin','Africa/Cairo','Asia/Dubai','Asia/Karachi','Asia/Kolkata','Asia/Singapore','Asia/Tokyo','Australia/Sydney','Pacific/Auckland'];

  async function getMeta() {
    return t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
  }
  async function pollForFreshOutput(label, minIsoMs) {
    // Poll until output reflects a run at/after minIsoMs (avoid placeholder false-positive)
    // Meta line is in [data-wb-meta], table in [data-wb-output] -- combine both.
    let out = '';
    let meta = '';
    for (let i = 0; i < 40; i++) {
      out = await t.outputText();
      meta = await getMeta();
      const combined = meta + ' ' + out;
      if (out && /Asia\/Tokyo/.test(out)) {
        const m = combined.match(/Current time in 14 zones \(([^)]+)\)/);
        if (m) {
          const isoMs = Date.parse(m[1]);
          if (!Number.isNaN(isoMs) && isoMs >= minIsoMs - 5000) return { out, meta, iso: m[1], isoMs };
        }
      }
      await t.page.waitForTimeout(500);
    }
    return { out, meta, iso: null, isoMs: NaN };
  }

  // PRIMARY real use case: customer clicks World Clock at current moment (no fields to fill)
  const before1 = Date.now();
  await t.clickButton('World Clock');
  const r1 = await pollForFreshOutput('first', before1);
  t.note(`first run iso=${r1.iso} meta=${JSON.stringify(r1.meta)} outLen=${(r1.out||'').length} sample=${JSON.stringify((r1.out||'').slice(0,400))}`);
  t.assert(!!r1.out && /Current time in 14 zones/.test(r1.meta || ''), 'first run meta says Current time in 14 zones');
  if (r1.iso) {
    const drift = Math.abs(Date.now() - r1.isoMs);
    t.assert(drift < 120000, `meta ISO timestamp is fresh (driftMs=${drift} iso=${r1.iso} now=${new Date().toISOString()})`);
  } else {
    t.assert(false, 'meta ISO timestamp present in output');
  }

  // All 14 zones present (labels = zone with _ -> space, per source)
  for (const z of zones) {
    const label = z.replace(/_/g, ' ');
    t.assert((r1.out || '').includes(label), `output contains zone ${label}`);
  }
  t.assert(/City \/ zone/.test(r1.out || '') && /Local time/.test(r1.out || ''), 'output table has City/zone + Local time headers');

  // Semantic time verification via table rows: parse HH:MM:SS per zone, compare to independently computed Intl time (tolerance 120s circular)
  const rowsInfo = await t.page.evaluate(() => {
    const outEl = document.querySelector('[data-wb-output]');
    if (!outEl) return [];
    const trs = [...outEl.querySelectorAll('tr')];
    return trs.map(tr => [...tr.querySelectorAll('th,td')].map(c => (c.textContent||'').replace(/\s+/g,' ').trim()));
  }).catch(() => []);
  t.note(`table rows=${JSON.stringify(rowsInfo).slice(0,1200)}`);
  t.assert(rowsInfo.length >= 15, `table has header + 14 zone rows (rows=${rowsInfo.length})`);

  function timeToSec(s) {
    const m = String(s).match(/(\d{1,2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    return (+m[1])*3600 + (+m[2])*60 + (+m[3]);
  }
  function circularDiff(a,b){
    let d = Math.abs(a-b) % 86400;
    return Math.min(d, 86400-d);
  }
  // build map label -> row text
  const rowByLabel = {};
  for (const r of rowsInfo) {
    if (r.length >= 2) rowByLabel[r[0]] = r.join(' | ');
  }
  const checkedZones = ['UTC','Asia/Tokyo','America/New_York','Europe/London','Australia/Sydney','Asia/Kolkata','Pacific/Auckland'];
  const nowForCheck = new Date();
  for (const z of checkedZones) {
    const label = z.replace(/_/g, ' ');
    const rowTxt = rowByLabel[label] || '';
    const browserSec = timeToSec(rowTxt);
    const expectedFmt = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(nowForCheck);
    const expectedSec = timeToSec(expectedFmt);
    const diff = (browserSec===null||expectedSec===null) ? 99999 : circularDiff(browserSec, expectedSec);
    t.note(`zone ${label}: browserRow=${JSON.stringify(rowTxt)} expectedNow=${expectedFmt} diffSec=${diff}`);
    t.assert(browserSec !== null && diff <= 120, `${label} time matches independent Intl computation (browser=${rowTxt} expected~${expectedFmt} diff=${diff}s)`);
  }

  // Cross-zone offset sanity: Tokyo ahead of UTC by 9h (no DST), Kolkata +5:30 ahead of UTC
  const utcSec = timeToSec(rowByLabel['UTC'] || '');
  const tokyoSec = timeToSec(rowByLabel['Asia/Tokyo'] || '');
  const kolkataSec = timeToSec(rowByLabel['Asia/Kolkata'] || '');
  if (utcSec!==null && tokyoSec!==null) {
    const d = ((tokyoSec - utcSec) % 86400 + 86400) % 86400;
    t.assert(d === 9*3600, `Tokyo-UTC offset is +9h (got ${d}s)`);
  } else t.assert(false, 'could parse UTC and Tokyo times for offset check');
  if (utcSec!==null && kolkataSec!==null) {
    const d = ((kolkataSec - utcSec) % 86400 + 86400) % 86400;
    t.assert(d === 5*3600+1800, `Kolkata-UTC offset is +5:30 (got ${d}s)`);
  } else t.assert(false, 'could parse UTC and Kolkata times for offset check');

  // SECOND custom action: real customer re-runs after a delay, timestamp must advance (proves live, not stale placeholder)
  if (clearCount > 0) {
    try { await t.page.getByRole('button', { name: 'Clear' }).first().click(); await t.page.waitForTimeout(600); t.note('clicked Clear'); } catch(e){ t.note(`clear click err ${e.message}`); }
  }
  await t.page.waitForTimeout(2200);
  const before2 = Date.now();
  await t.clickButton('World Clock');
  const r2 = await pollForFreshOutput('second', before2);
  t.note(`second run iso=${r2.iso} firstIso=${r1.iso}`);
  t.assert(!!r2.iso, 'second run produced fresh ISO timestamp');
  if (r1.iso && r2.iso) {
    t.assert(Date.parse(r2.iso) > Date.parse(r1.iso), `second run timestamp advances (${r1.iso} -> ${r2.iso})`);
    t.assert(Math.abs(Date.now() - Date.parse(r2.iso)) < 120000, 'second run timestamp is fresh');
  }
  t.assert(/Asia\/Tokyo/.test(r2.out || '') && /Europe\/London/.test(r2.out || ''), 'second run output again contains Tokyo + London zones');

  const err = await t.errorText();
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // Download if offered (not required for this text/table tool, but attempt if present)
  const saved = await t.saveDownloads();
  if (saved.length) t.note(`downloads=${JSON.stringify(saved)}`);
  else t.note('no download for this tool - text/table output is the result');
  await t.screenshot().catch(()=>{});
}
