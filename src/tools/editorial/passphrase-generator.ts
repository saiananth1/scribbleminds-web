import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Generate Memorable Multi-Word Passphrases',
      description:
        'Generate up to 20 Diceware-style passphrases of 4 to 16 words with hyphen, space, dot, or underscore separators for accounts and vaults.',
    },
    marketing: {
      subtitle:
        'Create strong passwords you can actually remember by joining random words with hyphens, spaces, dots, or underscores.',
      howToHeading: 'Generate memorable passphrases',
      howToSteps: [
        'Set Words per passphrase to control length; longer phrases resist guessing better.',
        'Set How many to decide how many options appear, and pick a Word separator such as Hyphen (-).',
        'Select Generate Passphrases and copy the phrase you keep.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Fresh random words every run',
          body: 'Each run draws new cryptographic random values, so rerunning the same settings never repeats a phrase.',
        },
        {
          icon: 'sliders',
          title: 'Separators that fit strict forms',
          body: 'Pick hyphens, spaces, dots, or underscores so the phrase passes forms that reject certain characters.',
        },
        {
          icon: 'eye',
          title: 'Easy to read aloud and type',
          body: 'Whole words beat scrambled characters when you must type from memory or read a code over the phone.',
        },
      ],
      faqsHeading: 'Passphrase Generator questions',
      faqs: [
        {
          question: 'How many words should my passphrase have?',
          answer:
            'Use the default length for everyday accounts and raise the word count for vaults or encryption keys. Longer phrases cost little extra typing because words are easy to recall.',
        },
        {
          question: 'Which separator should I choose?',
          answer:
            'Hyphens work almost everywhere. Switch to another separator only when a form rejects the one you tried.',
        },
        {
          question: 'Can I reuse one passphrase on several accounts?',
          answer:
            'Generate a fresh phrase per account instead. The tool returns a batch of options on purpose, so keep one line per account.',
        },
        {
          question: 'Why did my previous list disappear after rerunning?',
          answer:
            'Each run draws fresh words and shows only the new list. Copy the phrase you keep before generating again.',
        },
      ],
      relatedSlugs: ['password-generator', 'pin-generator', 'random-keys'],
    },
  },
};

export default editorial;
