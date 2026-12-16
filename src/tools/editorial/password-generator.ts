import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Password Generator — 8 to 128 Character Strings',
      description: 'Generate 1 to 25 random passwords from 8 to 128 characters using Web Crypto rejection sampling, mixed character sets, and optional symbols.',
    },
    marketing: {
      subtitle: 'Create batches of up to 25 unambiguous random passwords from 8 to 128 characters with lowercase, uppercase, digit, and optional symbol coverage.',
      howToHeading: 'Create strong random passwords',
      howToSteps: [
        'Enter a value between 8 and 128 in Password length (8–128) and select Generate Passwords.',
        'Adjust Number of passwords from 1 to 25 and toggle Include symbols (!@#$...).',
        'Select Copy output or copy a single password line into your password manager.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Unbiased Web Crypto sampling',
          body: 'Uses rejection sampling over crypto.getRandomValues so every character in the active pools has equal probability without modulo bias.',
        },
        {
          icon: 'eye',
          title: 'Ambiguous characters removed',
          body: 'Excludes lookalike characters 0, O, 1, l, and I from the alphabet so generated passwords read clearly when typed manually.',
        },
        {
          icon: 'check',
          title: 'Guaranteed pool coverage',
          body: 'Includes at least one lowercase letter, uppercase letter, digit, and symbol (when checked) before Fisher-Yates shuffling the string.',
        },
      ],
      faqsHeading: 'Password Generator questions',
      faqs: [
        {
          question: 'Why are 0, 1, I, l, and O missing from generated passwords?',
          answer: 'The character pools exclude 0, O, 1, l, and I intentionally so codes stay readable when you must type them on another screen. With symbols enabled, the 80-character alphabet still provides roughly 126 bits of entropy at 20 characters.',
        },
        {
          question: 'Which symbols are included when Include symbols is checked?',
          answer: 'Enabling Include symbols (!@#$...) adds the 23 ASCII punctuation characters ! @ # $ % ^ & * ( ) - _ = + [ ] { } : ; , . ? and guarantees at least one appears in every password.',
        },
        {
          question: 'Does the password start with a predictable character-class order?',
          answer: 'No. Although one character is drawn from each active pool first to satisfy typical complexity rules, the complete string undergoes a cryptographic Fisher-Yates shuffle before display.',
        },
        {
          question: 'What happens if I enter a length under 8 or over 128?',
          answer: 'Password length clamps automatically to the 8–128 range (defaulting to 20 if blank or zero), and Number of passwords clamps between 1 and 25.',
        },
      ],
      relatedSlugs: ['passphrase-generator', 'pin-generator', 'random-keys'],
    },
  },
};

export default editorial;
