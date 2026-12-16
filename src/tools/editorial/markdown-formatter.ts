import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Markdown Formatter — Headings & Spacing',
      description: 'Normalize pasted Markdown with unified bullets, collapsed blank lines, tab indentation fixes, and tidy heading spacing in one pass.',
    },
    marketing: {
      subtitle: 'Paste a messy draft to unify bullets, collapse extra blank lines, fix tab indents, and even out heading gaps.',
      howToHeading: 'Normalize Markdown spacing',
      howToSteps: [
        'Paste your draft into Input text.',
        'Select Markdown Formatter to normalize bullets, blanks, tabs, and heading gaps.',
        'Copy the output with Copy output and verify code blocks and heading gaps before publishing.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Bullets unified to dashes',
          body: 'Lines starting with dash, star, or plus markers become dash-space items with their leading indent preserved.',
        },
        {
          icon: 'sliders',
          title: 'Blank runs and edges tidied',
          body: 'Three or more newlines collapse to one blank line, endings normalize to LF, and outer whitespace trims away.',
        },
        {
          icon: 'info',
          title: 'Heading gaps padded one side',
          body: 'A heading after text gains blank lines before it but none after, so scan the result before publishing.',
        },
      ],
      faqsHeading: 'Markdown Formatter questions',
      faqs: [
        {
          question: 'Will my fenced code blocks stay untouched?',
          answer: 'No. Every rule also fires inside fences, so tab indents and bullet-looking lines in code can change. Compare code blocks with the original before publishing.',
        },
        {
          question: 'Why are there two blank lines before a heading?',
          answer: 'A heading following text is padded on both neighbours, which yields two blank lines before it and none after. Delete one if your style guide wants a single gap.',
        },
        {
          question: 'Do space-only indents change?',
          answer: 'No. Only a leading run containing a tab becomes exactly two spaces; space-only indentation is left exactly as pasted.',
        },
      ],
      relatedSlugs: ['markdown-preview', 'markdown-to-html', 'markdown-toc'],
    },
  },
};

export default editorial;
