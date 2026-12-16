import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HMAC-SHA256 & SHA512 Generator — Hex & Base64',
      description: 'Compute keyed HMAC-SHA256 and HMAC-SHA512 digests from exact UTF-8 payload and secret bytes, formatted as lowercase hex and Base64.',
    },
    marketing: {
      subtitle: 'Sign a webhook body or API string with a secret key and read both the lowercase hex and Base64 HMAC digest lines.',
      howToHeading: 'Compute an HMAC signature',
      howToSteps: [
        'Paste or type exact bytes into Message payload without altering spaces or line breaks.',
        'Enter the raw UTF-8 key into Secret key and select Compute HMAC.',
        'Pick SHA-256 or SHA-512 under Hash algorithm, then copy the Hex or Base64 line.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Exact UTF-8 byte signing',
          body: 'Encodes both Message payload and Secret key as raw UTF-8 bytes without trimming spaces or trailing newlines.',
        },
        {
          icon: 'file-text',
          title: 'Dual Hex and Base64 output',
          body: 'Prints lowercase hexadecimal (64 or 128 chars) alongside padded Base64 on separate labeled lines for webhook checks.',
        },
        {
          icon: 'sliders',
          title: 'SHA-256 and SHA-512 modes',
          body: 'Switch between 32-byte HMAC-SHA-256 and 64-byte HMAC-SHA-512 using standard Web Crypto signing.',
        },
      ],
      faqsHeading: 'HMAC Generator questions',
      faqs: [
        {
          question: 'Why does my HMAC differ from my server by every character?',
          answer: 'HMAC changes completely when a single input byte differs. Check trailing newlines, JSON formatting, and whitespace inside Message payload, and verify that your server treats Secret key as raw UTF-8 text rather than hex or Base64 bytes.',
        },
        {
          question: 'Can I compute an HMAC for an empty message?',
          answer: 'Yes. Leaving Message payload empty signs zero UTF-8 bytes and produces a valid digest. Only Secret key is required; leaving it blank displays Enter a signing secret.',
        },
        {
          question: 'Does the Base64 line use Base64URL or standard Base64?',
          answer: 'It outputs standard padded Base64 with + and / characters and trailing = signs (44 characters for SHA-256, 88 for SHA-512). Protocols such as JWT require converting + to -, / to _, and stripping trailing = padding.',
        },
        {
          question: 'When should I use SHA-256 hash instead of HMAC?',
          answer: 'Use HMAC when sender and receiver share a secret key to verify message authenticity. Use an unkeyed SHA-256 checksum only to verify data integrity against accidental changes.',
        },
      ],
      relatedSlugs: ['sha256-hash', 'jwt-generator', 'secret-generator'],
    },
  },
};

export default editorial;
