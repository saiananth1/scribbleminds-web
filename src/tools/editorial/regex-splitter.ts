import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Regex Splitter — Split Text on a Pattern',
      description: 'Break pasted text into pieces on any JavaScript pattern, adjust Flags for case handling, and copy the separated result for the next step.',
    },
    marketing: {
      subtitle: 'Break pasted text into pieces wherever a JavaScript pattern matches, then copy the separated list for the next step in your work.',
      howToHeading: 'Split text on a pattern',
      howToSteps: [
        'Paste the source into Input text and type the separator into Pattern.',
        'Keep Flags at g, adding i when letter case should not matter.',
        'Select Regex Splitter and copy the pieces from the separated output.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Separator-driven pieces',
          body: 'Each match of Pattern becomes a cut point, so mixed commas, semicolons, and line breaks divide the text cleanly.',
        },
        {
          icon: 'sliders',
          title: 'Flags with global matching kept on',
          body: 'Flags starts at g and g is re-added when missing, so the whole input is scanned. Add i when letter case should not matter.',
        },
        {
          icon: 'zap',
          title: 'Piece count in the status',
          body: 'The status reports how many pieces the split produced, so you can check the result before copying it elsewhere.',
        },
      ],
      faqsHeading: 'Regex Splitter questions',
      faqs: [
        {
          question: 'What happens to the separator text itself?',
          answer: 'The matched separators are consumed and never appear in the output. Each remaining piece prints in its own block divided by a separator line.',
        },
        {
          question: 'Do I need g in Flags?',
          answer: 'No. The splitter adds g when it is missing, so matching always covers the full input. Add i when letter case should not matter.',
        },
        {
          question: 'Why did nothing happen with an empty Pattern?',
          answer: 'An empty Pattern cannot split because there is no cut point to divide on. Type the separator pattern first, then run again.',
        },
        {
          question: 'How is this different from Regex Match Extractor?',
          answer: 'The splitter drops the matched separators and returns the text between them. The extractor returns the matches themselves as a list.',
        },
      ],
      relatedSlugs: ['regex-tester', 'regex-escape', 'regex-match-extractor'],
    },
  },
};

export default editorial;
