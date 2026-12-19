import { writeFile, mkdir } from 'node:fs/promises';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf/fixtures';
await mkdir(dir, { recursive: true });

const write = (name, content) => writeFile(`${dir}/${name}`, content);

// 1. Long doc that must spill onto several pages.
const longDoc = [];
for (let i = 1; i <= 220; i++) {
  if (i % 17 === 0) longDoc.push(`## Section ${i}`);
  else if (i % 11 === 0) longDoc.push(`- bullet item ${i} with some extra words to wrap around the line width of the page`);
  else longDoc.push(`Paragraph line ${i}: the quick brown fox jumps over the lazy dog while the gardener waters the plants.`);
  if (i % 9 === 0) longDoc.push('');
}
await write('long-doc.md', longDoc.join('\n'));

// 2. Huge doc (~1MB) stress input.
const huge = [];
for (let i = 1; i <= 12000; i++) {
  huge.push(`Line ${i} - ${'lorem ipsum dolor sit amet consectetur adipiscing elit '.repeat(2).trim()}`);
  if (i % 50 === 0) huge.push(`### Break ${i}`);
}
await write('huge-doc.md', huge.join('\n'));

// 3. Unclosed code fence.
await write('unclosed-fence.md', '# Fence\n\n```js\nconst a = 1;\nconst b = 2;\n\nstill code?\n');

// 4. Image syntax.
await write('image-syntax.md', '# Images\n\n![a diagram](https://example.com/diagram.png)\n\nInline ![icon](icon.svg) text.\n\n![broken](not-a-real-file.png)\n');

// 5. One hundred headings.
const headings = [];
for (let i = 1; i <= 100; i++) headings.push(`${'#'.repeat((i % 3) + 1)} Heading ${i}`);
await write('hundred-headings.md', headings.join('\n\n'));

// 6. Emoji + CJK + accents.
await write('emoji-cjk.md', '# Café ☕ 植物\n\nEmoji 😀🎉 and CJK 日本語のテキスト and accents: naïve résumé Ångström.\n\n- 項目 😀\n- bullet with émoji\n');

// 7. Raw HTML inside Markdown.
await write('raw-html.md', '# Raw HTML\n\n<div class="note">A div block</div>\n\n<script>alert("xss")</script>\n\n<table><tr><td>cell 1</td><td>cell 2</td></tr></table>\n\n<img src="x.png" onerror="alert(1)">\n');

// 8. One extremely long unbroken line.
await write('very-long-line.md', 'https://example.com/' + 'a'.repeat(20000) + '\n');

// 9. Control characters, tab, null byte.
await write('control-chars.md', 'Title\r\n\r\n\x00null\x01one\x07two\ttabbed\n\nline after\r\n');

// 10. Whitespace-only.
await write('whitespace-only.md', '   \n\n\t\n  \n');

// 11. Multi-page structured doc with table rows + code, for text verification.
const multi = ['# Report'];
for (let i = 0; i < 90; i++) {
  multi.push('', `## Part ${i + 1}`, '', '| key | value |', '| - | - |', `| row-${i} | value-${i} |`, '', '```', `code-line-${i}();`, '```');
}
await write('multi-page.md', multi.join('\n'));

// 12. Empty file.
await write('empty.md', '');

console.log('fixtures written');
