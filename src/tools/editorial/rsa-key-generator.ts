import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'RSA Key Generator — 2048–4096-Bit SPKI & PKCS#8',
      description: 'Generate 2048, 3072, or 4096-bit RSA-OAEP (SHA-256) key pairs in SPKI and PKCS#8 PEM format, ready to copy or download as a .pem file.',
    },
    marketing: {
      subtitle: 'Create a 2048, 3072, or 4096-bit RSA-OAEP key pair with PEM public and private blocks and download both together.',
      howToHeading: 'Generate an RSA key pair',
      howToSteps: [
        'Enter 2048, 3072, or 4096 in Key size (bits).',
        'Select RSA Key Generator to compute the SPKI public and PKCS#8 private PEM blocks.',
        'Use Copy output or Download, then separate the public block from the private block before sharing.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'SPKI and PKCS#8 PEM output',
          body: 'Exports the public key under BEGIN PUBLIC KEY and the unencrypted private key under BEGIN PRIVATE KEY wrapped at 64 columns.',
        },
        {
          icon: 'sliders',
          title: 'Three validated modulus sizes',
          body: 'Supports 2048, 3072, and 4096 bits with public exponent 65537; any other number defaults automatically to 2048 bits.',
        },
        {
          icon: 'download',
          title: 'Direct .pem file download',
          body: 'Offers a Download button for rsa-2048.pem, rsa-3072.pem, or rsa-4096.pem alongside plain-text copying.',
        },
      ],
      faqsHeading: 'RSA Key Generator questions',
      faqs: [
        {
          question: 'What happens if I enter 1024 or 8192 in Key size (bits)?',
          answer: 'Only 2048, 3072, and 4096 bits are accepted. Entering 1024, 8192, or any other value falls back to 2048 bits, which appears in the RSA-2048 header line and downloaded filename.',
        },
        {
          question: 'Can I share the downloaded rsa-2048.pem file directly?',
          answer: 'No. Both the text output and the downloaded .pem file contain the SPKI public key and the unencrypted PKCS#8 private key together. Copy only the BEGIN PUBLIC KEY block when sharing, and keep BEGIN PRIVATE KEY private.',
        },
        {
          question: 'Why does 4096-bit key generation take noticeably longer?',
          answer: 'Generating a 4096-bit RSA modulus requires searching for larger probable primes, so CPU time increases significantly compared to 2048 bits.',
        },
        {
          question: 'Can I use these keys directly for Git or OpenSSH server logins?',
          answer: 'No. RSA Key Generator produces RSA-OAEP (SHA-256) PEM blocks for asymmetric encryption rather than OpenSSH-formatted public authentication keys.',
        },
      ],
      relatedSlugs: ['ssh-key-generator', 'key-pair-generator', 'secret-generator'],
    },
  },
};

export default editorial;
