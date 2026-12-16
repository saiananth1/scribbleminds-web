import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Extra Spaces — Collapse Double Spaces',
      description: 'Collapse double spaces and tabs into single spaces, strip trailing spaces, and reduce triple line breaks to one blank line.',
    },
    marketing: {
      subtitle: 'Paste messy copy with doubled spacing and collapse every run of spaces or tabs into a single gap.',
      howToHeading: 'Collapse doubled spacing',
      howToSteps: [
        'Paste text with uneven gaps into the input box.',
        'Select Remove Extra Spaces to collapse each run of spaces or tabs.',
        'Copy the cleaned text and check that single spaces inside names and codes survived.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Space and tab runs become one',
          body: 'Every run of two or more spaces or tabs collapses into a single space, so double-tapped gaps and pasted table gaps even out.',
        },
        {
          icon: 'file-text',
          title: 'Trailing spaces and stacked blanks trimmed',
          body: 'Spaces before a line break disappear, and three or more consecutive line breaks shrink to a single blank line.',
        },
      ],
      faqsHeading: 'Remove Extra Spaces questions',
      faqs: [
        {
          question: 'Does it delete single spaces between words?',
          answer: 'No. Only runs of two or more spaces or tabs collapse, so normally spaced sentences pass through unchanged.',
        },
        {
          question: 'Does it remove blank lines?',
          answer: 'Not entirely. Three or more consecutive line breaks shrink to two, leaving one blank line, while lone blank lines stay put. Runs of leading spaces also collapse to one, so indented code loses its alignment.',
        },
        {
          question: 'What happens to tabs?',
          answer: 'Two or more tabs, or tabs mixed with spaces, collapse into a single space. A lone tab between two words is left alone.',
        },
      ],
      relatedSlugs: ['trim-whitespace', 'text-cleaner', 'strip-html-tags'],
    },
  },
};

export default editorial;
