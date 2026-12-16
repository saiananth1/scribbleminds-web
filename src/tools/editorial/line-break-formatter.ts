import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Keep Social Post Line Breaks Intact',
      description:
        'Paste a draft with blank lines and copy it back with spacers that hold paragraphs apart on Instagram and LinkedIn.',
    },
    marketing: {
      subtitle:
        'Write posts with normal blank lines and paste them anywhere without watching paragraphs collapse into a wall of text.',
      howToHeading: 'Space out a draft post',
      howToSteps: [
        'Type or paste your draft into Draft post, leaving blank lines where you want paragraph gaps.',
        'Select Add Safe Breaks to fill every blank line with an invisible spacer.',
        'Copy the result and paste it straight into Instagram or LinkedIn, checking the gaps survived.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Blank lines that survive pasting',
          body: 'Each empty line gains an invisible spacer, so feeds treat it as a real row and keep paragraphs apart.',
        },
        {
          icon: 'copy',
          title: 'Copy-ready caption output',
          body: 'Text lines stay exactly as written while gaps become pastable spacers, ready to drop into a caption box.',
        },
      ],
      faqsHeading: 'Line break spacer questions',
      faqs: [
        {
          question: 'Will my words change?',
          answer:
            'No. Text lines pass through untouched apart from edge spaces being trimmed. Only blank lines gain a spacer.',
        },
        {
          question: 'Why do my posts lose spacing without this?',
          answer:
            'Many feeds drop truly empty lines when you paste. A spacer gives each gap content, so the break stays visible.',
        },
        {
          question: 'What happens to spaces at the edges of lines?',
          answer:
            'Each line is trimmed before formatting, so indents and trailing spaces disappear. Keep emphasis with words and line order instead.',
        },
        {
          question: 'Does the tool add or remove paragraphs?',
          answer:
            'Neither. It never adds or removes lines. It only fills the blank lines you already left between paragraphs.',
        },
      ],
      relatedSlugs: ['caption-formatter', 'thread-splitter', 'hashtag-organizer'],
    },
  },
};

export default editorial;
