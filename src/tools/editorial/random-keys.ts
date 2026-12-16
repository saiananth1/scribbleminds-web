import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Random API Keys — Hex & Base64 Secrets',
      description: 'Generate cryptographic keys in Hex, Base64, or Base64URL encoding for API secrets, tokens, and encryption material, in batches.',
    },
    marketing: {
      subtitle: 'Create fresh random keys for API secrets and tokens, choosing byte length, batch size, and Hex or Base64 encoding.',
      howToHeading: 'Generate random keys',
      howToSteps: [
        'Set Byte length (8–256) to 32 for a standard 256-bit key, or higher when the service asks for longer secrets.',
        'Set How many between 1 and 25, then pick Hexadecimal, Standard Base64, or URL-safe Base64URL under Output format.',
        'Select Generate Keys and copy a key immediately; each run replaces the previous batch.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Fresh randomness on every run',
          body: 'Each key draws new random bytes from the browser, so running again never repeats the previous batch.',
        },
        {
          icon: 'sliders',
          title: 'Three encodings for different homes',
          body: 'Hexadecimal suits config files, Standard Base64 packs tighter, and URL-safe Base64URL fits tokens and links.',
        },
        {
          icon: 'lock',
          title: 'Lengths clamp instead of failing',
          body: 'Out-of-range entries settle to the nearest bound and counts cap at the batch maximum, so typos never block a run.',
        },
      ],
      faqsHeading: 'Random Keys questions',
      faqs: [
        {
          question: 'Which encoding should I choose?',
          answer: 'Use Hexadecimal for dashboards and config files that expect hex secrets. Pick Standard Base64 for compact storage, or URL-safe Base64URL when the value travels inside links or tokens.',
        },
        {
          question: 'How long should my key be?',
          answer: 'A 32-byte key holds 256 bits of randomness, which suits most API secrets and encryption material. Go longer only when the receiving service asks for it.',
        },
        {
          question: 'Can I recover a key after running again?',
          answer: 'No. Every run draws fresh random bytes and the previous batch is gone, so copy the key you keep into a vault before generating more.',
        },
      ],
      relatedSlugs: ['password-generator', 'passphrase-generator', 'sha256-hash'],
    },
  },
};

export default editorial;
