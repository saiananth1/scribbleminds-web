// Verbatim replication of the hashtag-organizer branch in
// src/tools/suite/social-suite.ts lines 53-69 (note: social suite, not text suite):
//   const input = String(values.input || '');
//   const raw = input.match(/#?[\p{L}\p{N}_]+/gu) ?? [];
//   const seen = new Set<string>();
//   const tags: string[] = [];
//   for (const token of raw) {
//     const clean = `#${token.replace(/^#+/, '')}`;
//     const key = clean.toLowerCase();
//     if (!seen.has(key) && clean.length > 1) {
//       seen.add(key);
//       tags.push(clean);
//     }
//   }
//   return { meta: `${tags.length} unique hashtag(s)`, text: tags.join(' ') };
function run(input) {
  const raw = input.match(/#?[\p{L}\p{N}_]+/gu) ?? [];
  const seen = new Set();
  const tags = [];
  for (const token of raw) {
    const clean = `#${token.replace(/^#+/, '')}`;
    const key = clean.toLowerCase();
    if (!seen.has(key) && clean.length > 1) {
      seen.add(key);
      tags.push(clean);
    }
  }
  return { meta: `${tags.length} unique hashtag(s)`, text: tags.join(' '), raw, tags };
}

const decomposedCafe = 'café'; // e + combining acute U+0301, not precomposed é

const cases = [
  ['worked-messy-list', 'webdev, #Privacy, browserTools, #webdev, offlineFirst'],
  ['worked-case-first-kept', '#GoldenHour #goldenhour GOLDENHOUR GoldenHour #CityLights'],
  ['worked-missing-and-double-hash', '##HiddenGems, nightMarket street-photography #2026!'],
  ['worked-prose-becomes-tags', 'hello brave new world'],
  ['worked-unicode', '#Café #CAFÉ café #naïve2 #٣tags #日本語'],
  ['punctuation-splits', "#self-care #cafe.tokyo don't #one! (#two), #three?"],
  ['order-no-sort-first-seen', 'zebra apple Mango zebra APPLE mango #banana'],
  ['email-numbers-underscore-split', 'ana@example.com #release_notes 3.14 _private 42'],
  ['stray-double-and-joined-hash', '# ## ###tags #alone#joined a#b #end#'],
  ['underscore-and-digits-only', '#_ #__ #2026 42 _x x_ #a1_2'],
  ['decomposed-vs-precomposed', `#${decomposedCafe} #café #CAFÉ #cafe`],
  ['emoji-ends-token', '#café😀party #party #smile😀x'],
  ['hash-inside-word-and-url', 'C# code https://example.com/path#section a#b'],
  ['sharp-s-case', 'Straße STRASSE straße ẞtraße'],
  ['empty', ''],
  ['punctuation-only', '# ! ? , ; ## --- ...'],
  // Exploratory extras, printed for inspection (not all used in fixtures/landing):
  ['turkish-dotless-i-explore', '#İSTANBUL #istanbul #Istanbul #ıstanbul'],
  ['greek-sigma-explore', '#ΣΣ #σσ #Σς #ςς'],
  ['fullwidth-explore', '#ｃａｆｅ #cafe #ＣＡＦＥ'],
  ['combining-at-start-explore', '#́abc áb #é'],
  ['underscore-only-explore', '_ __ ___'],
  ['currency-percent-split-explore', '$9.99 50% #sale!'],
];

for (const [name, input] of cases) {
  const r = run(input);
  console.log(JSON.stringify({ name, input, meta: r.meta, text: r.text, raw: r.raw, tags: r.tags }));
}
