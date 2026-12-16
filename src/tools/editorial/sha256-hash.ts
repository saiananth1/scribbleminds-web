import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SHA-256 File & Text Checksum Generator',
      description:
        'Hash pasted text or any local file with SHA-256, SHA-512, or SHA-1 and copy the hex and Base64 digests for checksums and release verification.',
    },
    marketing: {
      subtitle:
        'Paste text or choose a local file, pick SHA-256, SHA-512, or SHA-1, and copy matching hex and Base64 digests.',
      howToHeading: 'Hash text or a file',
      howToSteps: [
        'Choose a file under Choose a file to hash (optional), or paste the exact text into Or paste text to hash.',
        'Pick SHA-256, SHA-512, or SHA-1 under Hash algorithm.',
        'Select Compute Hash, then copy the hex and Base64 digest lines.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'File or text in one pass',
          body: 'Hash a chosen file or pasted text with the same button. A chosen file always takes priority when both are present.',
        },
        {
          icon: 'copy',
          title: 'Hex plus Base64 every run',
          body: 'Each digest prints as lowercase hex and standard Base64 labeled by algorithm, ready to paste beside release files.',
        },
        {
          icon: 'check',
          title: 'Byte-exact text hashing',
          body: 'Pasted text encodes as UTF-8 before hashing, so accented characters hash identically on every machine.',
        },
      ],
      faqsHeading: 'SHA-256 checksum questions',
      faqs: [
        {
          question: 'Do extra spaces change the digest?',
          answer:
            'Yes. Text hashes exactly as pasted, so an added space or line break produces a completely different digest. Paste the original wording without reformatting.',
        },
        {
          question: 'Which algorithm should I choose?',
          answer:
            'Use SHA-256 for published checksums and everyday verification. SHA-512 suits stricter policies with its longer digest, while SHA-1 remains only for matching legacy fingerprints.',
        },
        {
          question: 'What happens when I provide both a file and text?',
          answer: 'The file wins. Pasted text is ignored and the digest covers the file bytes only.',
        },
        {
          question: 'What do the two result lines mean?',
          answer:
            'Both lines carry the same digest in different encodings. Copy the hex line for checksum pages and the Base64 line for systems that expect that form.',
        },
      ],
      relatedSlugs: ['hmac-generator', 'file-compare', 'base64-codec'],
    },
  },
};

export default editorial;
