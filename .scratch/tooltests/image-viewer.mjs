export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/Image Viewer/i.test(heading || ''), `page heading is Image Viewer: ${heading}`);

  // Studio heading / status / initial empty state (poll: SSR section may hydrate after goto)
  let studioHeading = '';
  for (let i = 0; i < 20; i++) {
    studioHeading = await t.page.evaluate(() => {
      const el = document.querySelector('#studio-image-viewer h2');
      return el ? el.textContent : '';
    }).catch(() => '');
    if (studioHeading) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`studio h2 texts: ${await t.page.locator('h2').allTextContents().catch(() => [])}`);
  t.assert(/Image Viewer/i.test(studioHeading || ''), `studio heading Image Viewer: ${studioHeading}`);
  const statusInitial = await t.page.locator('[data-status]').textContent().catch(() => '');
  t.assert(/Drop or choose images/.test(statusInitial || '') && /nothing is uploaded/i.test(statusInitial || ''), `initial status explains drop/choose: ${statusInitial}`);
  const emptyVisible = await t.page.locator('[data-empty]').isVisible().catch(() => false);
  const emptyText = await t.page.locator('[data-empty]').textContent().catch(() => '');
  t.assert(emptyVisible && /No image loaded yet/.test(emptyText || ''), `empty state visible before upload: ${emptyText}`);
  const fileCount = await t.page.locator('input[type="file"][data-files]').count();
  t.assert(fileCount === 1, `file input present count=${fileCount}`);

  // All primary viewer controls present and labelled
  const expectedButtons = [
    ['prev', /Prev/], ['next', /Next/], ['zoom-out', /Zoom/], ['zoom-in', /Zoom/],
    ['flip-h', /Flip/], ['flip-v', /Flip/], ['rotate', /Rotate/],
  ];
  for (const [action, re] of expectedButtons) {
    const btn = t.page.locator(`[data-action="${action}"]`);
    const txt = await btn.textContent().catch(() => '');
    const vis = await btn.isVisible().catch(() => false);
    t.assert(vis && re.test(txt || ''), `control ${action} visible with label: ${txt}`);
  }

  const getState = async () => t.page.evaluate(() => {
    const img = document.querySelector('[data-image]');
    const counter = document.querySelector('[data-counter]');
    const status = document.querySelector('[data-status]');
    const empty = document.querySelector('[data-empty]');
    return {
      counter: counter ? counter.textContent : '',
      status: status ? status.textContent : '',
      emptyHidden: empty ? empty.hidden : null,
      imgHidden: img ? img.hidden : null,
      imgSrc: img ? (img.getAttribute('src') || img.src || '') : '',
      naturalWidth: img ? img.naturalWidth : 0,
      naturalHeight: img ? img.naturalHeight : 0,
      transform: img ? img.style.transform : '',
      complete: img ? img.complete : false,
      thumbs: document.querySelectorAll('[data-thumbs] button').length,
      thumbLabels: [...document.querySelectorAll('[data-thumbs] button')].map(b => b.getAttribute('aria-label')),
    };
  }).catch(e => ({ error: String(e) }));

  async function pollState(predicate, label, timeoutMs = 12000) {
    const start = Date.now();
    let s = await getState();
    while (Date.now() - start < timeoutMs) {
      if (predicate(s)) return s;
      await t.page.waitForTimeout(300);
      s = await getState();
    }
    t.note(`poll timeout ${label}: ${JSON.stringify(s)}`);
    return s;
  }

  // PRIMARY use case: upload 3 distinct realistic images
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);

  let s = await pollState(
    x => x.counter && x.counter.includes('sample.png') && x.counter.includes('1 / 3') && !x.imgHidden && x.naturalWidth > 0,
    'first image loaded'
  );
  t.note(`after upload: ${JSON.stringify(s)}`);
  t.assert(/sample\.png/.test(s.counter || '') && /1 \/ 3/.test(s.counter || ''), `counter shows sample.png 1/3: ${s.counter}`);
  t.assert(!s.imgHidden && s.naturalWidth > 0 && s.naturalHeight > 0, `main image visible & decoded ${s.naturalWidth}x${s.naturalHeight}`);
  t.assert(s.emptyHidden === true, 'empty placeholder hidden after upload');
  t.assert(/Loaded 3 image/.test(s.status || ''), `status Loaded 3: ${s.status}`);
  t.assert(s.thumbs === 3, `3 thumbnails created: ${s.thumbs} labels=${JSON.stringify(s.thumbLabels)}`);
  const firstSrc = s.imgSrc;
  t.assert(/rotate\(0deg\) scale\(1, 1\)/.test(s.transform || ''), `initial transform reset: ${s.transform}`);

  // Zoom +
  await t.page.locator('[data-action="zoom-in"]').click();
  s = await pollState(x => /scale\(1\.25, 1\.25\)/.test(x.transform || ''), 'zoom in');
  t.note(`after zoom+: ${JSON.stringify(s)}`);
  t.assert(/scale\(1\.25, 1\.25\)/.test(s.transform || ''), `Zoom + scales to 1.25: ${s.transform}`);

  // Flip horizontal
  await t.page.locator('[data-action="flip-h"]').click();
  s = await pollState(x => /scale\(-1\.25, 1\.25\)/.test(x.transform || ''), 'flip h');
  t.assert(/scale\(-1\.25, 1\.25\)/.test(s.transform || ''), `Flip H negates X scale: ${s.transform}`);

  // Rotate 90
  await t.page.locator('[data-action="rotate"]').click();
  s = await pollState(x => /rotate\(90deg\)/.test(x.transform || ''), 'rotate');
  t.assert(/rotate\(90deg\) scale\(-1\.25, 1\.25\)/.test(s.transform || ''), `Rotate 90 applies: ${s.transform}`);

  // Zoom out (1.25/1.25=1, flip retained)
  await t.page.locator('[data-action="zoom-out"]').click();
  s = await pollState(x => /scale\(-1, 1\)/.test(x.transform || ''), 'zoom out');
  t.assert(/rotate\(90deg\) scale\(-1, 1\)/.test(s.transform || ''), `Zoom - returns scale to 1 keeping flip/rotate: ${s.transform}`);

  // Next -> second image, view resets, src changes
  await t.page.locator('[data-action="next"]').click();
  s = await pollState(x => x.counter && x.counter.includes('sample2.png') && x.counter.includes('2 / 3'), 'next to sample2');
  t.note(`after next: ${JSON.stringify(s)}`);
  t.assert(/sample2\.png/.test(s.counter || '') && /2 \/ 3/.test(s.counter || ''), `Next shows sample2.png 2/3: ${s.counter}`);
  t.assert(s.imgSrc !== firstSrc && s.imgSrc.length > 0, 'image src changed on Next to a new blob');
  t.assert(/rotate\(0deg\) scale\(1, 1\)/.test(s.transform || ''), `view resets on Next: ${s.transform}`);

  // Next -> third (photo.jpg)
  await t.page.locator('[data-action="next"]').click();
  s = await pollState(x => x.counter && x.counter.includes('photo.jpg') && x.counter.includes('3 / 3'), 'next to photo');
  t.assert(/photo\.jpg/.test(s.counter || '') && /3 \/ 3/.test(s.counter || ''), `Next shows photo.jpg 3/3: ${s.counter}`);
  const thirdSrc = s.imgSrc;

  // Next wraps around to first
  await t.page.locator('[data-action="next"]').click();
  s = await pollState(x => x.counter && x.counter.includes('sample.png') && x.counter.includes('1 / 3'), 'wrap to first');
  t.assert(/sample\.png/.test(s.counter || '') && /1 \/ 3/.test(s.counter || ''), `Next wraps to sample.png 1/3: ${s.counter}`);

  // Prev wraps backwards to third
  await t.page.locator('[data-action="prev"]').click();
  s = await pollState(x => x.counter && x.counter.includes('photo.jpg') && x.counter.includes('3 / 3'), 'prev to photo');
  t.assert(/photo\.jpg/.test(s.counter || '') && /3 \/ 3/.test(s.counter || ''), `Prev shows photo.jpg 3/3: ${s.counter}`);
  t.assert(s.imgSrc === thirdSrc, 'Prev returns to same photo.jpg blob src');

  // Thumbnail click jumps to first thumb
  const thumb1 = t.page.locator('[data-thumbs] button[aria-label="View sample.png"]');
  t.assert(await thumb1.count() === 1, 'thumbnail button for sample.png exists');
  await thumb1.click();
  s = await pollState(x => x.counter && x.counter.includes('sample.png') && x.counter.includes('1 / 3'), 'thumb to sample');
  t.assert(/sample\.png/.test(s.counter || '') && /1 \/ 3/.test(s.counter || ''), `Thumbnail click shows sample.png 1/3: ${s.counter}`);

  // Keyboard stepping: focus studio/image then ArrowRight
  const ariaCurrent = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-thumbs] button')];
    return btns.map(b => b.getAttribute('aria-current'));
  });
  t.note(`aria-current after thumb: ${JSON.stringify(ariaCurrent)}`);
  t.assert(ariaCurrent[0] === 'true' && ariaCurrent[1] === 'false', `thumb aria-current marks first: ${JSON.stringify(ariaCurrent)}`);

  // Real keyboard: clicking Next focuses a button inside the studio root, so ArrowRight bubbles to the root handler
  await t.page.locator('[data-action="next"]').click();
  s = await pollState(x => x.counter && x.counter.includes('sample2.png') && x.counter.includes('2 / 3'), 'next button focus', 6000);
  t.assert(/sample2\.png/.test(s.counter || '') && /2 \/ 3/.test(s.counter || ''), `Next button (focus setup) shows sample2.png 2/3: ${s.counter}`);
  await t.page.keyboard.press('ArrowRight');
  s = await pollState(x => x.counter && x.counter.includes('photo.jpg') && x.counter.includes('3 / 3'), 'arrow right', 4000);
  if (!/photo\.jpg/.test(s.counter || '')) {
    await t.page.evaluate(() => {
      const root = document.getElementById('studio-image-viewer');
      root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    s = await pollState(x => x.counter && x.counter.includes('photo.jpg') && x.counter.includes('3 / 3'), 'arrow right dispatch', 4000);
  }
  t.assert(/photo\.jpg/.test(s.counter || '') && /3 \/ 3/.test(s.counter || ''), `ArrowRight steps to photo.jpg 3/3: ${s.counter}`);

  // Error banner should not be present
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error banner: ${err}`);

  t.note(`final state: ${JSON.stringify(s)}`);
}
