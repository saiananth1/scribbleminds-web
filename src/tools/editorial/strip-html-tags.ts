import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Strip HTML Tags — Extract Plain Text',
      description: 'Turn pasted HTML markup into plain readable text: script and style blocks removed, tags replaced, and common entities decoded.',
    },
    marketing: {
      subtitle: 'Paste markup with tags, scripts, and entities to get clean plain text for notes, messages, and drafts.',
      howToHeading: 'Turn markup into plain text',
      howToSteps: [
        'Paste your HTML markup into Input text.',
        'Select Strip HTML Tags to remove script and style blocks, replace tags with spaces, and decode common entities.',
        'Copy the trimmed plain-text result and check headings that ran together.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Scripts and styles removed first',
          body: 'Entire script and style blocks are replaced before tags are stripped, so code and CSS never leak into the text.',
        },
        {
          icon: 'file-text',
          title: 'Tags become spacing, not glue',
          body: 'Each tag is replaced with a space and runs of spaces collapse, so adjacent blocks stay separate instead of merging words.',
        },
        {
          icon: 'info',
          title: 'Only four entities decoded',
          body: 'A non-breaking space becomes a plain space, while amp, lt, and gt become &, <, and >. Other entities stay literal.',
        },
      ],
      faqsHeading: 'Strip HTML Tags questions',
      faqs: [
        {
          question: 'Do headings and paragraphs keep their line breaks?',
          answer: 'No. Tags are replaced with spaces rather than newlines, so the output is flowing text. Only pre-existing blank lines survive, with runs of three or more collapsing to two.',
        },
        {
          question: 'Why does &quot; still show in my output?',
          answer: 'Only the non-breaking space, amp, lt, and gt entities are decoded. Numeric references and named entities such as quot, copy, or mdash pass through unchanged, so replace those by hand.',
        },
        {
          question: 'Are links kept as URLs?',
          answer: 'No. Anchor tags are stripped like any other tag, leaving only the link text. The destination address is discarded, so copy any URLs you need before stripping.',
        },
        {
          question: 'What happens to inline JavaScript?',
          answer: 'Script blocks are removed whole before tag stripping, including their contents. Event-handler attributes disappear along with their tags.',
        },
      ],
      relatedSlugs: ['html-to-markdown', 'markdown-to-html', 'text-cleaner'],
    },
  },
};

export default editorial;
