import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Check Whether a Number Is Prime Instantly',
      description:
        'Enter any whole number to learn instantly whether it is prime or composite, with the smallest factor shown for composite results.',
    },
    marketing: {
      subtitle:
        'Type in a whole number and get a clear prime or composite answer with the smallest factor shown.',
      howToHeading: 'Check a number for primality',
      howToSteps: [
        'Enter a whole number into Integer (≥ 2); decimals are rounded down before the check.',
        'Select Check Prime to run the test instantly in your browser.',
        'Read the verdict line, and for a composite result note the smallest factor pair shown.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Clear prime or composite verdict',
          body: 'Each run answers in plain words, naming the number and its smallest divisor when composite. No tables to decode.',
        },
        {
          icon: 'zap',
          title: 'Smallest factor spelled out',
          body: 'Composite answers show the smallest divisor and its pair, so you can verify the result or continue factoring by hand.',
        },
      ],
      faqsHeading: 'Prime Number Checker questions',
      faqs: [
        {
          question: 'What numbers can I check?',
          answer:
            'Whole numbers from 2 up to one trillion. Values outside that span are rejected, and decimals are cut down to the whole part first.',
        },
        {
          question: 'What does the tool show for a composite number?',
          answer:
            'It names the number as composite and reports the smallest divisor with its partner. Even numbers other than two always report two as the divisor.',
        },
        {
          question: 'Is 2 prime?',
          answer:
            'Yes. Two is the only even prime and is reported as prime. Every other even number is composite.',
        },
      ],
      relatedSlugs: ['gcd-lcm', 'factorial-calculator', 'roman-numerals'],
    },
  },
};

export default editorial;
