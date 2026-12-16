function run(input, kindInput) {
  const kind = String(kindInput || 'urls');
  const patterns = {
    urls: /https?:\/\/[^\s<>"')\]]+/gi,
    emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
    hashtags: /#[a-z0-9_\p{L}]+/giu,
    numbers: /-?\d+(?:\.\d+)?/g,
  };
  const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
  return { meta: `Found ${matches.length} unique ${kind} match(es).`, text: matches.join('\n') || '(No matches found)' };
}
for (const [kind, input] of [
  ['urls', 'www.example.com and ftp://example.com/file only'],
  ['emails', 'a@localhost and x@y.z only'],
  ['numbers', 'no digits here, just words'],
  ['hashtags', 'plain text # alone'],
]) console.log(kind, JSON.stringify(run(input, kind)));
