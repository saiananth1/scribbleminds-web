import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Markdown Link Extractor — Labels & URLs',
      description: 'List every inline [label](https://...) link in pasted Markdown as label and URL pairs in source order, duplicates kept.',
    },
    marketing: {
      subtitle: 'Paste Markdown source to collect each inline link label with its destination for audits, migrations, and link checks.',
      howToHeading: 'List every Markdown link',
      howToSteps: [
        'Paste your document into Markdown source.',
        'Select Extract Links to collect inline [label](https://...) destinations.',
        'Work through the label and URL pairs in source order and copy the list.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Inline links only',
          body: 'Only bracketed labels with parenthesized http or https destinations match; reference links, autolinks, and bare URLs are skipped.',
        },
        {
          icon: 'copy',
          title: 'Pairs in source order',
          body: 'Each match becomes one Label and URL row plus a label-to-URL text line, with duplicates kept in place.',
        },
        {
          icon: 'info',
          title: 'Images count as links',
          body: 'Image markup matches the same inline pattern, so image rows appear alongside text links for review.',
        },
      ],
      faqsHeading: 'Markdown Link Extractor questions',
      faqs: [
        {
          question: 'Why were my reference-style links missed?',
          answer: 'The pattern only matches inline [label](URL) form. Reference definitions, angle-bracket destinations, titles, empty labels, and relative or anchor destinations never match.',
        },
        {
          question: 'What happens with nested brackets?',
          answer: 'A label ends at the first ] and a destination ends at the first ), so nested or escaped brackets split the match. Review those rows by hand.',
        },
        {
          question: 'Are links inside code blocks skipped?',
          answer: 'No. Links inside fenced code blocks and inline code spans are still extracted, so remove fenced code from the paste before auditing.',
        },
        {
          question: 'What does empty input return?',
          answer: 'Zero links, a header-only table with Label and URL, and empty text. Link-free documents return the same zero shape.',
        },
      ],
      relatedSlugs: ['markdown-toc', 'markdown-preview', 'extract-from-text'],
    },
  },
};

export default editorial;
