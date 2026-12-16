function run(input, kindInput) {
  const kind = String(kindInput || 'urls');
  const patterns = {
    urls: /https?:\/\/[^\s<>"')\]]+/gi,
    emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
    hashtags: /#[a-z0-9_\p{L}]+/giu,
    numbers: /-?\d+(?:\.\d+)?/g,
  };
  const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
  return { kind, meta: `Found ${matches.length} unique ${kind} match(es).`, text: matches.join('\n') || '(No matches found)' };
}
const cases = [
  ['worked-urls-basic', 'urls', 'See https://example.com/guides?id=7&ref=home and http://example.org/a/b#top then https://example.com/guides?id=7&ref=home again.'],
  ['worked-urls-scheme-trailing', 'urls', 'Visit www.example.com or ftp://example.com/file, then https://example.com/page. (https://example.com/in-parens)'],
  ['worked-emails-plus-subdomain', 'emails', 'Write to alice+news@mail.example.com, bob.smith@sub.host.co.uk and alice+news@mail.example.com again.'],
  ['worked-emails-case', 'emails', 'Alice@Example.com alice@example.com ALICE@EXAMPLE.COM Bob@Example.org'],
  ['worked-hashtags', 'hashtags', 'Launch #Release and #release #release_notes #2026 #café #CAFÉ end # alone'],
  ['worked-numbers', 'numbers', 'Temp -12.50 rose 42 and 3.14 then -7 again 42'],
  ['cross-numbers-digits-everywhere', 'numbers', 'Contact ana@example.com visit https://example.com/x42 #tag7 42'],
  ['cross-hashtags', 'hashtags', 'Contact ana@example.com visit https://example.com/x #tag 42'],
];
for (const [name, kind, input] of cases) console.log(JSON.stringify({name, kind, input, ...run(input, kind)}));
