export default async function run(t) {
  const ssid1 = 'MakersLab_5G-QA7x';
  const pass1 = 'Bistro#Latte42!';
  const payload1 = `WIFI:T:WPA;S:${ssid1};P:${pass1};H:false;;`;

  const ssid2 = 'GuestHouse_North42';
  const payload2 = `WIFI:T:nopass;S:${ssid2};H:false;;`;

  const metaText = async () =>
    t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');

  const pollForPayload = async (payload, timeoutMs = 20000) => {
    const start = Date.now();
    let meta = '';
    while (Date.now() - start < timeoutMs) {
      meta = await metaText();
      if (meta.includes(payload)) return meta;
      const err = await t.errorText();
      if (err) return meta;
      await t.page.waitForTimeout(300);
    }
    return meta;
  };

  const parseSvgInfo = (svg) => {
    const m = svg.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
    const rects = (svg.match(/<rect /g) || []).length;
    return {
      isSvg: svg.trim().startsWith('<svg'),
      width: m ? Number(m[1]) : 0,
      height: m ? Number(m[2]) : 0,
      viewBoxW: m ? Number(m[3]) : 0,
      rects,
      darkRects: Math.max(0, rects - 1), // first rect is background
    };
  };

  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/Wi-Fi QR Code/i.test(heading || ''), `heading is Wi-Fi QR Code (got: ${heading})`);

  // Controls present
  const controls = await t.page.evaluate(() => ({
    ssid: !!document.querySelector('input[name="ssid"]'),
    password: !!document.querySelector('input[name="password"]'),
    security: !!document.querySelector('select[name="security"]'),
    hidden: !!document.querySelector('input[name="hidden"][type="checkbox"]'),
    runBtn: [...document.querySelectorAll('button')].some((b) => /Wi-Fi QR Code/.test(b.textContent || '')),
    sampleBtn: [...document.querySelectorAll('button')].some((b) => /Try sample/.test(b.textContent || '')),
    securityOptions: [...document.querySelectorAll('select[name="security"] option')].map((o) => o.value),
  }));
  t.assert(controls.ssid, 'SSID input present');
  t.assert(controls.password, 'password input present');
  t.assert(controls.security, 'security select present');
  t.assert(controls.hidden, 'hidden checkbox present');
  t.assert(controls.runBtn, 'primary Wi-Fi QR Code button present');
  t.assert(controls.sampleBtn, 'Try sample button present');
  t.assert(
    controls.securityOptions.includes('WPA') && controls.securityOptions.includes('WEP') && controls.securityOptions.includes('nopass'),
    `security options WPA/WEP/nopass present (got ${controls.securityOptions.join(',')})`,
  );

  // ---- Primary custom use case: WPA guest network ----
  await t.fill('ssid', ssid1);
  await t.fill('password', pass1);
  await t.fill('security', 'WPA');

  // Wait for run button to be enabled (live-run may be in flight), then click primary action like a customer
  await t.page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Wi-Fi QR Code/.test(x.textContent || ''));
    return b && !b.disabled;
  }, null, { timeout: 10000 }).catch(() => {});
  await t.clickButton('Wi-Fi QR Code');

  const meta1 = await pollForPayload(payload1, 20000);
  t.note(`meta1=${meta1}`);
  t.assert(meta1.includes(payload1), `meta payload exactly reflects custom WPA payload: ${payload1}`);
  t.assert(meta1.includes(ssid1) && meta1.includes(pass1), 'meta contains custom SSID and password');

  const out1 = await t.outputText();
  const svg1 = out1.trim();
  const info1 = parseSvgInfo(svg1);
  t.note(`svg1 width=${info1.width} rects=${info1.rects} dark=${info1.darkRects}`);
  t.assert(info1.isSvg, 'output is SVG QR code');
  t.assert(info1.width > 0 && info1.width === info1.height && info1.width === info1.viewBoxW, `SVG square dimensions consistent (${info1.width}x${info1.height})`);
  t.assert(info1.darkRects >= 100, `SVG has many dark modules for custom payload (dark rects=${info1.darkRects})`);

  // Meta stated size should match SVG geometry: dim = (size + 8 quiet) * 8
  const sizeMatch = meta1.match(/\((\d+)×(\d+), version (\d+)\)/);
  t.assert(!!sizeMatch, `meta reports QR size/version (meta: ${meta1.slice(0, 120)})`);
  if (sizeMatch) {
    const declaredSize = Number(sizeMatch[1]);
    const expectedDim = (declaredSize + 8) * 8;
    t.assert(info1.width === expectedDim, `SVG dim ${info1.width} matches declared size ${declaredSize} ((size+8)*8=${expectedDim})`);
  }

  // Download links visible
  const links1 = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].map((a) => a.textContent.trim()).filter((x) => /Download/.test(x)),
  );
  t.note(`download links=${links1.join(' | ')}`);
  t.assert(links1.some((x) => /wifi-qr\.svg/.test(x)), 'Download wifi-qr.svg link present');
  t.assert(links1.some((x) => /wifi-qr\.txt/.test(x)), 'Download wifi-qr.txt link present');

  // Capture downloads via harness (svg + txt payload)
  const clickedSvg = await t.clickDownloadLink(/wifi-qr\.svg/);
  t.assert(clickedSvg, 'clicked wifi-qr.svg download link');
  const clickedTxt = await t.clickDownloadLink(/wifi-qr\.txt/);
  t.assert(clickedTxt, 'clicked wifi-qr.txt download link');
  await t.page.waitForTimeout(800);
  const saved1 = await t.saveDownloads();
  t.note(`saved1=${JSON.stringify(saved1)}`);
  t.assert(saved1.length >= 2, `captured >=2 downloads (got ${saved1.length})`);
  t.assert(saved1.some((d) => d.name === 'wifi-qr.svg' && d.bytes > 0), 'wifi-qr.svg download non-empty');
  t.assert(saved1.some((d) => d.name === 'wifi-qr.txt' && d.bytes > 0), 'wifi-qr.txt download non-empty');

  // Semantic decode-verify via downloaded contents (fs read in Node via page blob fetch is alternative;
  // here read saved files through evaluate-free Node fs import lazily)
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const dir = path.join(process.cwd(), '.scratch', 'downloads', 'wifi-qr');
    const svgFile = fs.readFileSync(path.join(dir, 'wifi-qr.svg'), 'utf8').trim();
    const txtFile = fs.readFileSync(path.join(dir, 'wifi-qr.txt'), 'utf8');
    t.assert(svgFile.startsWith('<svg'), 'downloaded SVG starts with <svg');
    t.assert(svgFile === svg1, 'downloaded SVG identical to displayed QR SVG');
    t.assert(txtFile === payload1, `downloaded TXT payload exact (got: ${txtFile})`);
    const infoDl = parseSvgInfo(svgFile);
    t.assert(infoDl.darkRects === info1.darkRects && infoDl.width === info1.width, 'downloaded SVG geometry matches displayed QR');
  } catch (e) {
    t.note(`fs verify failed: ${String(e).slice(0, 300)}`);
    // Fallback: verify via blob fetch in page
    const blobTexts = await t.page.evaluate(async () => {
      const get = async (name) => {
        const a = [...document.querySelectorAll('a')].find((x) => (x.textContent || '').includes(name));
        if (!a || !a.href) return '';
        return await (await fetch(a.href)).text();
      };
      return { svg: await get('wifi-qr.svg'), txt: await get('wifi-qr.txt') };
    });
    t.assert((blobTexts.txt || '') === payload1, `blob TXT payload exact (got: ${blobTexts.txt})`);
    t.assert((blobTexts.svg || '').trim() === svg1, 'blob SVG identical to displayed QR');
  }

  // ---- Second payload: different SSID + nopass must yield a different matrix ----
  await t.fill('ssid', ssid2);
  await t.fill('security', 'nopass');
  await t.page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Wi-Fi QR Code/.test(x.textContent || ''));
    return b && !b.disabled;
  }, null, { timeout: 10000 }).catch(() => {});
  await t.clickButton('Wi-Fi QR Code');

  const meta2 = await pollForPayload(payload2, 20000);
  t.note(`meta2=${meta2}`);
  t.assert(meta2.includes(payload2), `meta2 payload exact for nopass custom SSID: ${payload2}`);
  t.assert(!meta2.includes(`P:${pass1}`), 'nopass payload omits password segment');

  const out2 = (await t.outputText()).trim();
  const info2 = parseSvgInfo(out2);
  t.note(`svg2 width=${info2.width} rects=${info2.rects} dark=${info2.darkRects}`);
  t.assert(info2.isSvg && info2.darkRects >= 100, `second QR is valid SVG with modules (dark=${info2.darkRects})`);
  t.assert(out2 !== svg1, 'different payloads yield different QR matrices (SVG differs)');
  t.assert(info2.darkRects !== info1.darkRects || out2 !== svg1, 'matrix module pattern differs between payloads');

  // Verify txt blob for payload2 without relying on re-saving old downloads
  const txt2 = await t.page.evaluate(async () => {
    const a = [...document.querySelectorAll('a')].find((x) => (x.textContent || '').includes('wifi-qr.txt'));
    if (!a || !a.href) return '';
    return await (await fetch(a.href)).text();
  }).catch(() => '');
  t.assert(txt2 === payload2, `second TXT blob payload exact (got: ${txt2})`);

  const err = await t.errorText();
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  await t.screenshot().catch(() => {});
}
