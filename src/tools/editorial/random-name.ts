import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Random Name Generator — Test Names & Ideas',
      description: 'Create made-up person, company, product, username, or city names for mockups and test rows. Pick a kind, set how many you need, and copy the list.',
    },
    marketing: {
      subtitle: 'Pick a name kind such as person or company, choose how many to make, and copy the fresh list for mockups or test data.',
      howToHeading: 'Generate a batch of test names',
      howToSteps: [
        'Pick a Kind: person for full names, or first, last, company, product, username, or city for single items.',
        'Set Count to how many names you want, up to 50 per run.',
        'Select Random Name Generator, then copy the list with each name on its own line.',
      ],
      features: [
        {
          icon: 'user',
          title: 'Full names pair first and last',
          body: 'Kind person joins a first name with a family name, while first or last alone returns single names from the same pools.',
        },
        {
          icon: 'grid',
          title: 'Kinds for mockups and test rows',
          body: 'Company, product, username, and city kinds give one ready label per line for placeholders, sample accounts, or demo maps.',
        },
        {
          icon: 'rotate',
          title: 'Fresh list on every run',
          body: 'Each run draws again at random, so repeating the same Kind and Count returns a different mix of names.',
        },
      ],
      faqsHeading: 'Random Name Generator questions',
      faqs: [
        {
          question: 'Why does Kind person return two-part names?',
          answer: 'Kind person joins a first name with a family name from the pools. Every other kind returns single draws, so first or last alone never pairs up.',
        },
        {
          question: 'What happens with an empty, zero, or oversized Count?',
          answer: 'The count is rounded to a whole number and clamped into its allowed range. An out-of-range value still returns a usable list instead of an error.',
        },
        {
          question: 'Will I get the same names if I run it twice?',
          answer: 'Almost certainly not. Every run draws fresh at random, so repeat the run until a name you like appears.',
        },
        {
          question: 'What does the result look like?',
          answer: 'The tool returns plain text with each name on its own line, plus a short line reporting the batch. Paste it straight into mockups, spreadsheets, or test rows.',
        },
      ],
      relatedSlugs: ['mock-data-generator', 'random-string', 'lorem-ipsum'],
    },
  },
};

export default editorial;
