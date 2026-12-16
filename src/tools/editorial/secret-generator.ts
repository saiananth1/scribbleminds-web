import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Secret Key Generator — Hex & Base64 Keys',
      description: 'Generate up to 25 cryptographic secret keys from 8 to 256 bytes in hex, Base64, or Base64URL form for API tokens and session secrets.',
    },
    marketing: {
      subtitle: 'Set the byte size and count, pick hex or Base64 encoding, and copy fresh random keys for tokens and credentials.',
      howToHeading: 'Generate random secret keys',
      howToSteps: [
        'Set Bytes between 8 and 256; values outside the range clamp to the nearest bound.',
        'Set Count between 1 and 25, then pick an Encoding of hex, base64, or base64url.',
        'Select Secret Key Generator and copy the lines you need.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Strength follows the byte size',
          body: 'Each byte contributes eight random bits, so the default size yields a full-strength secret suited to long-lived credentials.',
        },
        {
          icon: 'sliders',
          title: 'Encodings matched to the destination',
          body: 'Hex fits plain-text config fields, Base64 suits JSON payloads, and Base64URL drops padding for values that travel in links.',
        },
        {
          icon: 'copy',
          title: 'One secret per line',
          body: 'Every run returns a separate random value on its own line, so a batch pastes cleanly into managers and config files.',
        },
      ],
      faqsHeading: 'Secret Key Generator questions',
      faqs: [
        {
          question: 'Which encoding should I choose?',
          answer: 'Choose hex for fields that accept only plain characters, Base64 for JSON payloads, and Base64URL for tokens sent in URLs or headers since it omits padding.',
        },
        {
          question: 'What happens if I enter a size outside the allowed range?',
          answer: 'The size clamps to the nearest bound and the run proceeds, so check the status line confirms the size you wanted before copying.',
        },
        {
          question: 'Can I get the same key back later?',
          answer: 'No. Every run draws fresh random values and shows them once, so copy the values you keep into a manager before running again.',
        },
      ],
      relatedSlugs: ['password-generator', 'random-string', 'hmac-generator'],
    },
  },
};

export default editorial;
