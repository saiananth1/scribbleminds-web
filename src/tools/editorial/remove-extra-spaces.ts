import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Extra Spaces — Collapse Blank Runs',
      description: 'Collapse repeated spaces and tabs into single spaces, strip trailing spaces before line breaks, and limit blank-line gaps.',
    },
    marketing: {
      subtitle: 'Normalize irregular spacing from PDFs, emails, and copied tables while keeping intended single paragraph breaks intact.',
      howToHeading: 'Collapse extra spaces and blank gaps',
      howToSteps: [
        'Paste unevenly spaced text into Input text.',
        'Select Remove Extra Spaces to normalize spaces, tabs, and triple line breaks.',
        'Review the cleaned preview and select Copy output.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Spaces and tabs collapsed together',
          body: 'Turns runs of two or more spaces or tabs into one space while leaving single tabs and single spaces untouched.',
        },
        {
          icon: 'scissors',
          title: 'Trailing line spaces stripped cleanly',
          body: 'Deletes stray spaces right before each line break so copied paragraphs and code lines stop carrying invisible padding.',
        },
        {
          icon: 'layers',
          title: 'Double line breaks preserved',
          body: 'Reduces three or more consecutive newlines down to a single blank line so paragraph structure survives cleanup.',
        },
      ],
      faqsHeading: 'Remove Extra Spaces questions',
      faqs: [
        {
          question: 'Why does one leading space remain at the start of an indented line?',
          answer: 'Runs of two or more spaces or tabs collapse into a single space anywhere on a line, and only trailing spaces before line breaks are deleted completely. If you want leading indentation removed too, pass the result through Trim Whitespace.',
        },
        {
          question: 'Why did some gaps between words stay wide after cleanup?',
          answer: 'Only regular ASCII spaces and tabs are matched. Non-breaking spaces copied from web pages or word processors are not collapsed, and single tabs on their own stay intact unless paired with another space or tab.',
        },
        {
          question: 'How does Remove Extra Spaces treat empty lines between paragraphs?',
          answer: 'A single blank line between paragraphs stays untouched. Three or more consecutive line breaks collapse down to two line breaks, leaving one clean empty line.',
        },
      ],
      relatedSlugs: ['trim-whitespace', 'text-cleaner', 'find-replace'],
    },
  },
};

export default editorial;
