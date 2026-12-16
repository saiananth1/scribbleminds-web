// Verbatim replication of extract-mentions branch in src/tools/suite/text-extras.ts:107-123
function extractMentions(input) {
  const raw = input.match(/@[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu) ?? [];
  const seen = new Set();
  const mentions = [];
  for (const m of raw) {
    const cleaned = m.replace(/\.+$/u, '');
    const key = cleaned.toLowerCase();
    if (cleaned.length > 1 && !seen.has(key)) {
      seen.add(key);
      mentions.push(cleaned);
    }
  }
  return {
    meta: `Found ${mentions.length} unique mention(s).`,
    text: mentions.join('\n') || '(No @mentions found)',
    raw,
    mentions,
  };
}

const cases = [
  ['basic-dup-hashtag', 'Thanks @alice and @bob.dev for #launch — @alice again!'],
  ['case-dedupe-trailing-dot', '@Alice @ALICE @alice. @Bob_2, @bob_2!'],
  ['email-not-excluded', 'Email alice@example.com, mention @dave. Also user.name@host.co.uk'],
  ['double-at-single-underscore', '@@double @a @_x @ @-no @.no end'],
  ['hyphen-dot-underscore', '@mary-jane @mary.jane @mary_jane @mary- @mary.'],
  ['unicode-precomposed', '@café @CAFÉ @Ωμέγα @日本語 @naïve'],
  ['decomposed-vs-precomposed', '@café @café @café'],
  ['punctuation-attached', '(@erin) [@frank] @grace: hi @heidi! @ivan?'],
  ['hashtags-only', 'No tags? #only #hashtags and @ alone'],
  ['empty', ''],
  ['digits', '@123 @9lives @user123 @1'],
  ['consecutive-dots', '@a..b @c... @d.. @e.-f @g-.h'],
  ['embedded-at', 'a@b @c@d x@y.z'],
  ['trailing-hyphen-dot-mix', '@ann- @ann. @ann.- @ann-. @ann..-'],
  ['mention-at-start-and-slash-colon', '@first https://example.com/@path @second:third'],
  ['underscore-only-and-dot-first', '@_ @_a @a_ @- @._ @_. @..a'],
  ['sharp-inside', '@alice#tag #alice @bob#'],
  ['emoji-and-combining', '@user😀 @café @résumé'],
  ['sharp-s-case', '@Straße @STRASSE @straße @ẞtraße'],
  ['trailing-dots-dedupe', '@bob. @bob @BOB... @bob..dev @bob.dev.'],
];

for (const [name, input] of cases) {
  const r = extractMentions(input);
  console.log(JSON.stringify({ name, input, raw: r.raw, meta: r.meta, text: r.text, mentions: r.mentions }, null, 2));
}
