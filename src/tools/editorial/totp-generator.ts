import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TOTP Generator — 6-Digit 2FA Codes Offline',
      description:
        'Paste any Base32 authenticator secret to read the current login code with its live countdown, computed locally with tolerant spacing.',
    },
    marketing: {
      subtitle:
        'Paste a Base32 authenticator secret and read the current 6-digit login code with its live validity countdown.',
      howToHeading: 'Read your current login code',
      howToSteps: [
        'Paste the authenticator secret into Base32 secret key, leaving any spaces exactly as copied.',
        'Confirm the secret holds only letters and digits before running.',
        'Select Generate TOTP, then enter the shown code before the countdown ends.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Forgiving secret entry',
          body: 'Lowercase letters, spaces, and dashes are accepted as typed, so secrets copied from setup pages work without retyping.',
        },
        {
          icon: 'zap',
          title: 'Live validity countdown',
          body: 'Every run shows how long the code stays valid on a 30-second rhythm, so you know whether to type now or wait.',
        },
        {
          icon: 'shield',
          title: 'Short secrets are stopped early',
          body: 'Secrets that are too short are refused before any code appears, so a missing character never produces a misleading login code.',
        },
      ],
      faqsHeading: 'TOTP Generator questions',
      faqs: [
        {
          question: 'Why was my secret refused?',
          answer:
            'The secret needs at least 8 characters from the Base32 alphabet. Add any missing characters and run again.',
        },
        {
          question: 'Do spaces, dashes, or lowercase matter?',
          answer:
            'No. The tool reads only the Base32 letters and digits and ignores the rest. Paste the secret exactly as the service shows it.',
        },
        {
          question: 'What does the validity note mean?',
          answer:
            'It tells you how long the shown code stays accepted. Type it before the countdown ends, or run again for the next code.',
        },
        {
          question: 'Why does the service reject my code?',
          answer:
            'Use the exact secret the service issued and check your device clock. A wrong character or a drifting clock produces a code the service will not accept.',
        },
      ],
      relatedSlugs: ['hmac-generator', 'jwt-generator', 'password-generator'],
    },
  },
};

export default editorial;
