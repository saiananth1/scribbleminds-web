import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PIN Generator — Random 4–16 Digit Codes',
      description:
        'Generate up to 30 unbiased numeric PINs from 4 to 16 digits for door codes, device locks, and test data, with fresh random digits on every run.',
    },
    marketing: {
      subtitle:
        'Set how many digits each PIN holds and how many PINs you need, then generate fresh random numeric codes for locks and test accounts.',
      howToHeading: 'Generate random PINs',
      howToSteps: [
        'Set Digits per PIN between 4 and 16 to fix the code length each lock or form needs.',
        'Set How many between 1 and 30 for the batch of codes to create in one run.',
        'Select Generate PINs and copy a code before running again.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Even odds for every digit',
          body: 'Each position is drawn from browser cryptographic randomness, so every digit carries equal weight in every slot.',
        },
        {
          icon: 'lock',
          title: 'Leading zeros kept intact',
          body: 'A code may open with zero, and every PIN keeps its full length, which suits keypads and fixed-width fields.',
        },
        {
          icon: 'copy',
          title: 'One code per line',
          body: 'Results arrive as plain lines you can paste straight into forms, lock apps, or test sheets.',
        },
      ],
      faqsHeading: 'PIN Generator questions',
      faqs: [
        {
          question: 'Can a PIN start with zero?',
          answer:
            'Yes. Each position is drawn independently from all ten digits, so a leading zero is as likely as any other digit and the full length stays intact.',
        },
        {
          question: 'What happens if I enter values outside the ranges?',
          answer:
            'Out-of-range entries clamp to the nearest bound, so a digit length below 4 becomes 4 and a count above 30 becomes 30.',
        },
        {
          question: 'Should I reuse one PIN across several locks?',
          answer:
            'Avoid it. Each run draws fresh random digits, but sharing one code means a single leak opens every place that uses it.',
        },
      ],
      relatedSlugs: ['password-generator', 'passphrase-generator', 'random-keys'],
    },
  },
};

export default editorial;
