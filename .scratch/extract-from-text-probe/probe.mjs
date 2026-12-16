// Verbatim replication of extract-from-text branch in src/tools/suite/text-suite.ts lines 257-270:
//   const kind = String(values.kind || 'urls');
//   const patterns = {
//     urls: /https?:\/\/[^\s<>"')\]]+/gi,
//     emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
//     hashtags: /#[a-z0-9_\p{L}]+/giu,
//     numbers: /-?\d+(?:\.\d+)?/g,
//   };
//   const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
//   meta: `Found ${matches.length} unique ${kind} match(es).`
//   text: matches.join('\n') || '(No matches found)'
function run(input, kindInput) {
  const kind = String(kindInput || 'urls');
  const patterns = {
    urls: /https?:\/\/[^\s<>"')\]]+/gi,
    emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
    hashtags: /#[a-z0-9_\p{L}]+/giu,
    numbers: /-?\d+(?:\.\d+)?/g,
  };
  const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
  return { kind, meta: `Found ${matches.length} unique ${kind} match(es).`, text: matches.join('\n') || '(No matches found)', matches };
}

const cases = [
  // URLs: scheme required, path/query/fragment, duplicates, trailing punctuation, brackets/quotes
  ['urls-basic-dup', 'urls', 'See https://example.com/guides?id=7&ref=home and http://example.org/a/b#top, then https://example.com/guides?id=7&ref=home again.'],
  ['urls-scheme-required', 'urls', 'Visit www.example.com or example.com/path or ftp://example.com/file and https://example.com/ok today.'],
  ['urls-trailing-punct', 'urls', 'Read https://example.com/page. Then (https://example.com/in-parens) and "https://example.com/quoted" plus https://example.com/list, done'],
  ['urls-case-dedupe', 'urls', 'HTTPS://EXAMPLE.COM/A https://example.com/a https://EXAMPLE.COM/A https://example.com/a'],
  ['urls-paren-inside', 'urls', 'Link https://example.com/wiki/Topic_(part) end and https://example.com/a_(b) tail'],
  ['urls-bracket-quote', 'urls', "[https://example.com/a] 'https://example.com/b' <https://example.com/c> https://example.com:8080/d?x=1"],
  ['urls-empty-scheme-only', 'urls', 'Bare https:// and http:// and https:example.com no matches'],
  // Emails
  ['emails-basic-plus-subdomain', 'emails', 'Write to alice+news@mail.example.com, bob.smith@sub.host.co.uk and alice+news@mail.example.com again.'],
  ['emails-case-dedupe', 'emails', 'Alice@Example.com alice@example.com ALICE@EXAMPLE.COM Bob@Example.org'],
  ['emails-shape-limits', 'emails', 'a@localhost b@c x@y.z good@ok.co bad@ nodomain@.com user@host.1a under_score@my-host.example.com'],
  ['emails-punct-edges', 'emails', 'Mail <carol@example.com>, (dave@example.net); erin@ex-ample.org! frank+tag@a.b.co'],
  ['emails-local-chars', 'emails', "o'brien@example.com a#b@example.com pct%user@example.com"],
  // Hashtags (fourth kind in code, despite title)
  ['hashtags-basic-dup-case', 'hashtags', 'Launch #Release and #release #release_notes #2026 #café #CAFÉ end # alone'],
  ['hashtags-edges', 'hashtags', '#one! #two, (#three) #four-five #six.seven #_under #naïve-2'],
  // Numbers
  ['numbers-basic-decimals-negatives', 'numbers', 'Temp -12.50 rose 42 and 3.14 then -7 again 42'],
  ['numbers-groups-exponent', 'numbers', 'Total 1,250.75 code 1e5 version 2.0.1 price $9.99'],
  ['numbers-leading-dot-and-range', 'numbers', '.5 and 5. and 10-3 and - 8 and +9 and --4'],
  ['numbers-duplicates-forms', 'numbers', '5 05 5.0 -5 5 again'],
  ['numbers-from-mixed', 'numbers', 'Order 12345 on 2026-01-15 costs 19.99x'],
  // Cross-kind: one kind per run
  ['cross-kind-urls-only', 'urls', 'Contact ana@example.com visit https://example.com/x #tag 42'],
  ['cross-kind-emails-only', 'emails', 'Contact ana@example.com visit https://example.com/x #tag 42'],
  ['cross-kind-numbers-only', 'numbers', 'Contact ana@example.com visit https://example.com/x42 #tag7 42'],
  // Empty / no match per kind
  ['empty-urls', 'urls', ''],
  ['empty-emails', 'emails', ''],
  ['empty-numbers', 'numbers', 'no digits here'],
  ['empty-hashtags', 'hashtags', 'plain text # alone'],
  ['unknown-kind-fallback', 'boguskind', 'see https://example.com/a and ana@example.com'],
  ['default-kind-omitted', '', 'see https://example.com/a and ana@example.com'],
];

for (const [name, kind, input] of cases) {
  const r = run(input, kind);
  console.log(JSON.stringify({ name, kind: r.kind, input, meta: r.meta, text: r.text, matches: r.matches }));
}
