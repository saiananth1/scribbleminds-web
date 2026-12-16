import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Password Generator — Strong 8–128 Char Keys',
      description: 'Create up to 25 cryptographic passwords from 8 to 128 characters with letters, digits, and optional symbols for accounts and vaults.',
    },
    marketing: {
      subtitle: 'Set a length between 8 and 128, choose how many passwords to create, and toggle symbols for sites that need them.',
      howToHeading: 'Generate strong passwords',
      howToSteps: [
        'Set Password length (8–128); values outside the range clamp to the nearest bound.',
        'Set Number of passwords between 1 and 25, and tick Include symbols (!@#$...) when the site allows them.',
        'Select Generate Passwords and copy a password immediately.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Every pool appears in each password',
          body: 'Each password starts with one character from every active pool, then shuffles, so a 20-character password always mixes cases and digits.',
        },
        {
          icon: 'eye',
          title: 'Ambiguous characters left out',
          body: 'Lowercase l, uppercase I and O, and digits 0 and 1 stay out of every pool to avoid transcription mistakes.',
        },
        {
          icon: 'sliders',
          title: 'Lengths clamp instead of failing',
          body: 'A length below 8 becomes 8 and above 128 becomes 128, while counts clamp to 25, so typos never block a run.',
        },
      ],
      faqsHeading: 'Password Generator questions',
      faqs: [
        {
          question: 'How long should my password be?',
          answer: 'Use at least 20 characters for vaults and managers, which this tool produces by default. Shorten only when a site caps the length it accepts.',
        },
        {
          question: 'Should I include symbols?',
          answer: 'Keep symbols on unless a site rejects them. Without symbols the password still mixes upper, lower, and digits, but from a smaller pool.',
        },
        {
          question: 'Where do generated passwords go after the run?',
          answer: 'Nowhere. Each run draws fresh random values and shows them once, so copy the password you keep into a manager before running again.',
        },
      ],
      relatedSlugs: ['passphrase-generator', 'pin-generator', 'secret-generator'],
    },
  },
};

export default editorial;
