import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert Straight Quotes to Curly Quotes',
      description:
        'Polish pasted drafts with typographic curly quotes or flatten them back to plain ASCII. Pick a direction and copy the converted text.',
    },
    marketing: {
      subtitle:
        'Give pasted drafts polished typographic quotes or flatten curly marks back to plain text with one direction switch.',
      howToHeading: 'Convert quotes in either direction',
      howToSteps: [
        'Paste your draft into Input text, keeping the straight or curly marks exactly as they appear.',
        'Choose Direction: Straight → Curly for polished copy, or Curly → Straight for plain text.',
        'Select Convert Quotes, then read the result and copy the converted text.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Opening and closing marks placed for you',
          body: 'Quotes after spaces or brackets open one way and the rest close the other, so dialogue reads naturally.',
        },
        {
          icon: 'sliders',
          title: 'Both quote styles in one pass',
          body: 'Double marks and single apostrophes convert together, so contractions and quoted speech stay consistent throughout.',
        },
      ],
      faqsHeading: 'Smart quotes questions',
      faqs: [
        {
          question: 'Which direction should I pick?',
          answer:
            'Pick Straight → Curly when a draft typed with plain keyboard marks needs polished opening and closing quotes. Pick Curly → Straight when pasting into code, forms, or plain-text files that expect simple marks.',
        },
        {
          question: 'How does the tool tell opening quotes from closing quotes?',
          answer:
            'A mark after the start of the text, a space, or an opening bracket becomes an opening quote. Every other mark becomes a closing quote, which suits ordinary sentences and dialogue.',
        },
        {
          question: 'Does it change apostrophes inside words?',
          answer:
            'Yes. Single marks convert alongside double marks, so shortened words gain a matching curved apostrophe in one direction and a plain one in the other.',
        },
        {
          question: 'What stays unchanged?',
          answer:
            'Everything except the four quote characters passes through untouched. Line breaks, spacing, and all other punctuation return exactly as pasted.',
        },
      ],
      relatedSlugs: ['text-cleaner', 'find-replace', 'case-converter'],
    },
  },
};

export default editorial;
