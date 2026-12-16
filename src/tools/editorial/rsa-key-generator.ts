import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'RSA Key Generator — 2048 to 4096-Bit PEM',
      description: 'Generate a 2048, 3072, or 4096-bit RSA-OAEP key pair and copy the SPKI public and PKCS#8 private PEM blocks for your app.',
    },
    marketing: {
      subtitle: 'Pick a key size, generate an RSA-OAEP pair, and store the private PEM block somewhere safe before closing the tab.',
      howToHeading: 'Generate an RSA key pair',
      howToSteps: [
        'Enter 2048, 3072, or 4096 under Key size (bits); other values fall back to 2048.',
        'Select RSA Key Generator and wait for the key pair to finish.',
        'Copy the Public key block for sharing and download or store the Private key block.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'OAEP with SHA-256 padding',
          body: 'Keys generate as RSA-OAEP with SHA-256 hashing, the padding modern libraries expect for encryption operations.',
        },
        {
          icon: 'file-text',
          title: 'Standard PEM blocks included',
          body: 'Output pairs an SPKI public block with a PKCS#8 private block, plus a ready download named for the key size.',
        },
      ],
      faqsHeading: 'RSA Key Generator questions',
      faqs: [
        {
          question: 'Which key size should I choose?',
          answer: 'Use 2048 for everyday use and faster generation. Choose 3072 or 4096 when a policy or counterpart requires a larger modulus; generation takes noticeably longer.',
        },
        {
          question: 'What do I do with the private key?',
          answer: 'Treat the PRIVATE KEY block as a secret: store it in a manager or restricted file, never paste it into chats or tickets, and share only the PUBLIC KEY block.',
        },
        {
          question: 'What if I type 1024?',
          answer: 'Any size outside 2048, 3072, and 4096 falls back to 2048 without an error, so check the heading line confirms the size you wanted.',
        },
      ],
      relatedSlugs: ['ssh-key-generator', 'key-pair-generator', 'secret-generator'],
    },
  },
};

export default editorial;
