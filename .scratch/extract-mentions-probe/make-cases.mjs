import { writeFile } from 'node:fs/promises';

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
  };
}

const decomposed = 'café';
const cases = [
  ['basic-dup-hashtag', 'Thanks @alice and @bob.dev for #launch — @alice again!'],
  ['case-dedupe-trailing-dot', '@Alice @ALICE @alice. @Bob_2, @bob_2!'],
  ['email-not-excluded', 'Email alice@example.com, mention @dave. Also user.name@host.co.uk'],
  ['double-at-single-underscore', '@@double @a @_x @ @-no @.no end'],
  ['hyphen-dot-underscore', '@mary-jane @mary.jane @mary_jane @mary- @mary.'],
  ['unicode-precomposed', '@café @CAFÉ @Ωμέγα @日本語 @naïve'],
  ['decomposed-vs-precomposed', `@${decomposed} @café @${decomposed}`],
  ['punctuation-attached', '(@erin) [@frank] @grace: hi @heidi! @ivan?'],
  ['consecutive-dots', '@a..b @c... @d.. @e.-f @g-.h'],
  ['embedded-at', 'a@b @c@d x@y.z'],
  ['trailing-hyphen-dot-mix', '@ann- @ann. @ann.- @ann-. @ann..-'],
  ['digits', '@123 @9lives @user123 @1'],
  ['hash-inside', '@alice#tag #alice @bob#'],
  ['underscore-start-dot-hyphen-first', '@_ @_a @a_ @- @._ @_. @..a'],
  ['sharp-s-case', '@Straße @STRASSE @straße @ẞtraße'],
  ['url-path-and-colon', '@first https://example.com/@path @second:third'],
  ['emoji-ends-match', '@user😀 @café @résumé'],
  ['hashtags-only', 'No tags? #only #hashtags and @ alone'],
  ['empty', ''],
];

const out = cases.map(([name, input]) => ({ name, input, ...extractMentions(input) }));
await writeFile('tests/fixtures/examples/extract-mentions/cases.json', `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(out, null, 2));
