import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HMAC Generator — SHA-256 & SHA-512 Digests',
      description: 'Sign a message payload with a secret key using HMAC-SHA-256 or SHA-512 and copy the lowercase hex and Base64 digest lines.',
    },
    marketing: {
      subtitle: 'Type a message and a secret key, choose SHA-256 or SHA-512, and compare the resulting hex and Base64 digests.',
      howToHeading: 'Compute an HMAC signature',
      howToSteps: [
        'Paste the exact message, spaces included, into Message payload.',
        'Type the shared secret into Secret key.',
        'Choose SHA-256 or SHA-512 under Hash algorithm, then select Compute HMAC.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Two copy-ready digest lines',
          body: 'Each run prints lowercase hex plus standard Base64 labeled by algorithm, matching the two formats webhook receivers usually document.',
        },
        {
          icon: 'info',
          title: 'Byte-exact UTF-8 signing',
          body: 'Message and secret encode as UTF-8 before signing, so accented letters and emoji sign as their multibyte forms everywhere.',
        },
        {
          icon: 'lock',
          title: 'Empty secret is refused',
          body: 'Running with a blank Secret key stops with the signing-secret prompt, so a default click never produces a misleading digest.',
        },
      ],
      faqsHeading: 'HMAC Generator questions',
      faqs: [
        {
          question: 'Do extra spaces change the digest?',
          answer: 'Yes. The message signs exactly as typed, so a trailing space or line break produces a completely different hex value. Paste webhook bodies without reformatting.',
        },
        {
          question: 'SHA-256 or SHA-512?',
          answer: 'Match what the receiver documents. SHA-256 gives a 64-character hex digest and SHA-512 gives 128 characters; both sign the same UTF-8 bytes.',
        },
        {
          question: 'Why does an empty secret fail?',
          answer: 'HMAC needs a key. A blank Secret key is refused with the signing-secret prompt before any digest is computed.',
        },
      ],
      relatedSlugs: ['sha256-hash', 'jwt-generator', 'secret-generator'],
    },
  },
};

export default editorial;
