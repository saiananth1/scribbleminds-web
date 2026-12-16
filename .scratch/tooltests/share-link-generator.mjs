export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/share link/i.test(heading), `page heading mentions Share Link: ${heading.trim()}`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Target URL/i.test(bodyText), 'label "Target URL" present');
  t.assert(/Default share text/i.test(bodyText), 'label "Default share text" present');
  t.assert(/Platform/i.test(bodyText), 'label "Platform" present');
  t.assert(/Build Share Link/i.test(bodyText), 'primary "Build Share Link" button present');

  t.assert((await t.page.locator('input[name="url"]').count()) > 0, 'input[name=url] present');
  t.assert((await t.page.locator('input[name="message"]').count()) > 0, 'input[name=message] present');
  t.assert((await t.page.locator('select[name="platform"]').count()) > 0, 'select[name=platform] present');

  const platformValues = await t.page.locator('select[name="platform"] option').evaluateAll((els) => els.map((e) => e.value));
  t.note(`platform options: ${platformValues.join(',')}`);
  t.assert(platformValues.includes('X') && platformValues.includes('LinkedIn') && platformValues.includes('WhatsApp'),
    `platform select offers X, LinkedIn, WhatsApp: ${platformValues.join(',')}`);

  async function readOutput() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    });
  }
  async function readMeta() {
    const el = t.page.locator('[data-wb-meta]').first();
    if (await el.count()) return ((await el.textContent()) || '').trim();
    return '';
  }
  async function waitForExpected(expected) {
    try {
      await t.page.waitForFunction(
        (exp) => {
          const el = document.querySelector('[data-wb-output]');
          return el && (el.textContent || '').includes(exp);
        },
        expected,
        { timeout: 15000 },
      );
    } catch (e) {
      t.note(`waitForFunction timed out for ${expected}: ${String(e).slice(0, 200)}`);
    }
    await t.page.waitForTimeout(400);
    return readOutput();
  }

  // ---- Primary real use case (custom, not Try sample): X share for a blog post ----
  const url = 'https://www.example.com/blog/local-first-tools?ref=newsletter&topic=privacy';
  const message = 'Just found private, offline-first tools for PDFs & docs — no uploads!';
  const expectedX = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`;

  await t.fill('url', url);
  await t.fill('message', message);
  await t.fill('platform', 'X');
  t.note(`filled url=${url} message=${message} platform=X`);

  await t.clickButton('Build Share Link');
  const settledX = await t.waitSettled(15000);
  t.note(`X waitSettled: ${settledX.kind} ${settledX.error || ''}`);
  const outputX = await waitForExpected(expectedX);
  t.note(`output X: ${outputX}`);
  t.assert(outputX.includes(expectedX), `X output contains exact expected tweet-intent link: ${expectedX}`);
  t.assert(outputX.includes(encodeURIComponent(url)), 'X output URL-encodes the target URL');
  t.assert(outputX.includes(encodeURIComponent(message)), 'X output URL-encodes the share message (&, —, ! encoded)');
  t.assert(/^https:\/\/twitter\.com\/intent\/tweet\?/.test(outputX), 'X output starts with twitter intent endpoint');
  const metaX = await readMeta();
  t.note(`meta X: ${metaX}`);
  t.assert(/X share link/i.test(metaX), `X meta reports "X share link": ${metaX}`);
  let err = await t.errorText();
  t.assert(!err, `no error after X build${err ? `: ${err}` : ''}`);

  // ---- Switch platform to LinkedIn like a customer sharing the same post on LinkedIn ----
  const expectedLinkedIn = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  await t.fill('platform', 'LinkedIn');
  await t.clickButton('Build Share Link');
  await t.waitSettled(15000);
  const outputLinkedIn = await waitForExpected(expectedLinkedIn);
  t.note(`output LinkedIn: ${outputLinkedIn}`);
  t.assert(outputLinkedIn.includes(expectedLinkedIn), `LinkedIn output contains exact expected share-offsite link: ${expectedLinkedIn}`);
  const metaLinkedIn = await readMeta();
  t.note(`meta LinkedIn: ${metaLinkedIn}`);
  t.assert(/LinkedIn share link/i.test(metaLinkedIn), `LinkedIn meta reports "LinkedIn share link": ${metaLinkedIn}`);

  // ---- WhatsApp branch: wa.me with "message url" as text ----
  const expectedWhatsApp = `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;
  await t.fill('platform', 'WhatsApp');
  await t.clickButton('Build Share Link');
  await t.waitSettled(15000);
  const outputWhatsApp = await waitForExpected(expectedWhatsApp);
  t.note(`output WhatsApp: ${outputWhatsApp}`);
  t.assert(outputWhatsApp.includes(expectedWhatsApp), `WhatsApp output contains exact expected wa.me link: ${expectedWhatsApp}`);
  const metaWhatsApp = await readMeta();
  t.note(`meta WhatsApp: ${metaWhatsApp}`);
  t.assert(/WhatsApp share link/i.test(metaWhatsApp), `WhatsApp meta reports "WhatsApp share link": ${metaWhatsApp}`);

  err = await t.errorText();
  t.assert(!err, `no tool error shown at end${err ? `: ${err}` : ''}`);
}
