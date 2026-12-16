import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Line Counter — Total, Empty & Longest Length',
      description: 'Count total lines, non-empty lines, blank lines, and the longest line length in characters for lists, logs, and code snippets.',
    },
    marketing: {
      subtitle: 'Check how many lines a paste contains, separate blank lines from populated rows, and measure your longest entry.',
      howToHeading: 'Count total and blank lines',
      howToSteps: [
        'Paste multi-line text or code into Input text.',
        'Select Line Counter to inspect the totals table.',
        'Check Total lines, Empty lines, and Longest line (chars) before trimming or importing.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Populated vs. empty rows separated',
          body: 'Reports Total lines alongside Non-empty lines and Empty lines so blank separators and trailing newlines stand out immediately.',
        },
        {
          icon: 'sliders',
          title: 'Longest line check in characters',
          body: 'Finds the maximum character length across every line, including whitespace-only rows, to help spot lines exceeding width limits.',
        },
      ],
      faqsHeading: 'Line Counter questions',
      faqs: [
        {
          question: 'Why does a trailing newline at the bottom add an extra Empty line?',
          answer: 'Each line break starts a new entry and the final segment after the last break still counts. Ending a list with one blank return adds 1 to both Total lines and Empty lines.',
        },
        {
          question: 'Do lines containing only spaces or tabs count as Non-empty lines?',
          answer: 'No. Lines made solely of spaces or tabs count toward Empty lines, yet their characters still count toward Longest line (chars)—for example, three spaces alone count as 1 Empty line with a longest length of 3.',
        },
        {
          question: 'How does Longest line (chars) count emoji and accented characters?',
          answer: 'Line length uses UTF-16 code units rather than visual glyphs. An emoji such as 🎉 adds 2 to the length, and a decomposed accented letter adds 2 instead of 1. The table reports the length only, not the line number or text.',
        },
        {
          question: 'Does soft word-wrapping inside the text box create extra lines?',
          answer: 'No. Only explicit line breaks count toward Total lines. A long line that wraps onto multiple visual rows stays 1 line, and pasting CRLF text in a browser normalizes line endings to LF cleanly.',
        },
      ],
      relatedSlugs: ['unique-lines', 'line-numbers', 'remove-empty-lines'],
    },
  },
};

export default editorial;
