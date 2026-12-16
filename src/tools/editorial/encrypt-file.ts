import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Encrypt File — Lock Files with AES-256-GCM',
      description: 'Lock any file with a passphrase of at least 8 characters using AES-256-GCM and PBKDF2, then download the .enc container.',
    },
    marketing: {
      subtitle: 'Choose a file, type a passphrase of at least 8 characters, and download the encrypted container with its original name.',
      howToHeading: 'Encrypt a file with a passphrase',
      howToSteps: [
        'Choose a file under Choose file(s).',
        'Type at least 8 characters into Passphrase.',
        'Select Encrypt File, then download the file ending in .enc.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Fresh salt and IV every run',
          body: 'Each encryption draws a new 16-byte salt and 12-byte IV, so encrypting the same file twice produces different bytes.',
        },
        {
          icon: 'shield',
          title: '120,000 PBKDF2 iterations',
          body: 'Your passphrase stretches through 120,000 PBKDF2-HMAC-SHA-256 rounds into a single-use 256-bit AES-GCM key.',
        },
      ],
      faqsHeading: 'Encrypt File questions',
      faqs: [
        {
          question: 'Why is the .enc file 51 bytes larger?',
          answer: 'The container adds a 7-byte SMENC1 marker, a 16-byte salt, a 12-byte IV, and a 16-byte authentication tag to your file bytes. A 117-byte memo therefore downloads as 168 bytes.',
        },
        {
          question: 'What if I forget the passphrase?',
          answer: 'There is no recovery. The same passphrase must be entered in Decrypt File, and a wrong one fails authentication instead of returning damaged data.',
        },
        {
          question: 'Can I encrypt without a passphrase?',
          answer: 'No. An empty or short passphrase under 8 characters is refused with the 8-character message before any file is read.',
        },
      ],
      relatedSlugs: ['decrypt-file', 'encrypt-text', 'decrypt-text'],
    },
  },
};

export default editorial;
