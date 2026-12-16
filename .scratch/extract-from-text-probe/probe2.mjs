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
const extra = [
  ['url-single-char-after', 'urls', 'Go https://a and https://x.y end http://localhost:3000/p'],
  ['url-trailing-bang-question', 'urls', 'Wow https://example.com/a! Really https://example.com/b? Yes https://example.com/c;'],
  ['url-in-markdown', 'urls', '[label](https://example.com/page) https://example.com/page'],
  ['email-dots-loose', 'emails', '.lead@example.com a..b@example.com a@b..com a@.example.com trail.@example.com'],
  ['email-unicode', 'emails', 'café@example.com user@exämple.com plain@example.com'],
  ['email-numeric-tld', 'emails', 'user@123.456 user@host.12 user@host.a1 user@host.1a'],
  ['hashtag-unicode-digit-combining', 'hashtags', '#٣tags #café #café #naïve2 #Ω2'],
  ['numbers-unicode-digits', 'numbers', 'Arabic ٣٤ surah 5 and ٥x'],
  ['numbers-in-words', 'numbers', 'abc123def x42 19.99x v2'],
  ['numbers-minus-contexts', 'numbers', 'range 1-2 minus -3 space - 4 plus +5 double --6 decimal -1.5'],
  ['hashtag-hashhash', 'hashtags', '##double #a##b'],
  ['url-mailto-ftp-www', 'urls', 'mailto:ana@example.com www.example.com ftp://example.com/f https://example.com/ok'],
  ['email-in-url-text', 'emails', 'see https://user@example.com/path ana@example.com'],
  ['numbers-decimal-chain', 'numbers', 'pi 3.14.15 end 1.2.3'],
];
for (const [name, kind, input] of extra) console.log(JSON.stringify({name, ...run(input, kind), input}));
