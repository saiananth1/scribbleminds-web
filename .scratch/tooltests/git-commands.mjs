export default async function run(t) {
  await t.goto();

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Git Command Reference/i.test(h), `heading mentions Git Command Reference: ${h}`);

  // Controls present: textarea named input + primary action button
  const taCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(taCount >= 1, 'search textarea (name=input) present');

  const btnCount = await t.page.getByRole('button', { name: /Git Command Reference/i }).count();
  t.assert(btnCount >= 1, 'Git Command Reference primary button present');

  const bodyPre = await t.page.locator('body').innerText();
  t.assert(/Everyday git commands/i.test(bodyPre), 'page shows "Everyday git commands" description');

  async function combinedText() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    // Body includes the output region, so body is the more inclusive source
    // (rows may render as a table outside the plain-text output node).
    return { out, body, combined: `${out}\n${body}` };
  }

  async function pollUntil(predicate, timeoutMs = 20000) {
    const started = Date.now();
    let snap = { out: '', body: '', combined: '' };
    while (Date.now() - started < timeoutMs) {
      snap = await combinedText();
      if (predicate(snap)) break;
      const err = await t.errorText().catch(() => '');
      if (err) break;
      await t.page.waitForTimeout(400);
    }
    return snap;
  }

  // ---- PRIMARY custom use case: a developer shelving work searches "stash" ----
  // Distinctive expected rows (from GIT_COMMANDS reference):
  //   git stash push -m "..." — Shelve uncommitted work.
  //   git stash pop         — Restore the most recent stash.
  const q1 = 'stash';
  await t.fill('input', q1);
  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1 === q1, `input field value matches custom query "stash": ${filled1}`);

  await t.clickButton(/Git Command Reference/i);

  // Poll until OUTPUT/body reflects OUR custom "stash" input (avoid placeholder false-positive)
  const s1 = await pollUntil((s) => /git stash pop/i.test(s.combined) && /Shelve uncommitted work/i.test(s.combined));
  t.note(`stash output (first 800): ${(s1.out || s1.body).slice(0, 800)}`);
  t.note(`stash combined len: ${s1.combined.length} out len: ${s1.out.length}`);

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after stash search${err1 ? `: ${err1}` : ''}`);
  t.assert(s1.combined.length > 0, 'output is non-empty after stash search');
  t.assert(!/Enter input or click Try sample/i.test(s1.out), 'output is not placeholder text');
  t.assert(/git stash pop/i.test(s1.combined), 'output contains "git stash pop" for stash query');
  t.assert(/git stash push/i.test(s1.combined), 'output contains "git stash push" for stash query');
  t.assert(/Shelve uncommitted work/i.test(s1.combined), 'output contains stash-push meaning "Shelve uncommitted work"');
  t.assert(/Restore the most recent stash/i.test(s1.combined), 'output contains stash-pop meaning "Restore the most recent stash"');
  t.assert(/2 command\(s\)/i.test(s1.combined), 'meta shows "2 command(s)" for filtered stash search');
  t.assert(/git revert <sha> safely undoes a commit/i.test(s1.combined) || /Undo recipes: git restore/i.test(s1.combined), 'meta shows Undo recipes (git restore / git revert guidance)');
  // Filtering proof: an unrelated command must not appear in the filtered result.
  // Use the output node when it carries results; otherwise fall back to body.
  const filteredView1 = s1.out && /git stash pop/i.test(s1.out) ? s1.out : s1.body;
  t.assert(!/git worktree list/i.test(filteredView1), 'stash-filtered result does NOT contain unrelated "git worktree list"');

  // ---- Second custom lookup: "worktree" proves dynamic filtering ----
  const q2 = 'worktree';
  await t.fill('input', q2);
  const filled2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2 === q2, `second input value is "worktree": ${filled2}`);

  await t.clickButton(/Git Command Reference/i);

  const s2 = await pollUntil((s) => /git worktree list/i.test(s.combined) && /List linked worktrees/i.test(s.combined));
  t.note(`worktree output (first 800): ${(s2.out || s2.body).slice(0, 800)}`);

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after worktree search${err2 ? `: ${err2}` : ''}`);
  t.assert(/git worktree list/i.test(s2.combined), 'second output contains "git worktree list"');
  t.assert(/List linked worktrees/i.test(s2.combined), 'second output contains meaning "List linked worktrees"');
  t.assert(/1 command\(s\)/i.test(s2.combined), 'meta shows "1 command(s)" for worktree search');
  const filteredView2 = s2.out && /git worktree list/i.test(s2.out) ? s2.out : s2.body;
  t.assert(!/git stash pop/i.test(filteredView2), 'worktree-filtered result no longer shows previous "git stash pop"');

  // Optional download if offered; text output already verified semantically above
  const clickedDownload = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clickedDownload}`);
  if (clickedDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
  }
}
