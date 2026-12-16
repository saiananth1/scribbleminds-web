import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Decrypt File — Open .enc Files with Passphrase',
      description: 'Open a .enc container made by Encrypt File with its original passphrase and download the recovered file under its first name.',
    },
    marketing: {
      subtitle: 'Choose the encrypted container, enter the passphrase used to lock it, and download the recovered original file.',
      howToHeading: 'Decrypt an .enc container',
      howToSteps: [
        'Choose the .enc file under Choose file(s).',
        'Type the exact locking passphrase into Passphrase.',
        'Select Decrypt File, then download the recovered file.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Original name restored',
          body: 'The .enc suffix strips on recovery, so notes.txt.enc downloads as notes.txt with the byte count in the result line.',
        },
        {
          icon: 'shield',
          title: 'Wrong keys fail safely',
          body: 'A wrong passphrase or edited bytes fails authentication with one message instead of returning damaged content.',
        },
      ],
      faqsHeading: 'Decrypt File questions',
      faqs: [
        {
          question: 'Which files can this open?',
          answer: 'Only containers produced by Encrypt File, which start with the SMENC1 marker. Any other file is refused with the header message naming Encrypt File.',
        },
        {
          question: 'What does the decryption-failed message mean?',
          answer: 'Either the passphrase differs from the locking one or the container was edited. Re-enter the exact passphrase; there is no partial recovery.',
        },
        {
          question: 'What if I leave the passphrase blank?',
          answer: 'A blank passphrase is refused with the enter-the-passphrase prompt before the file header is even checked.',
        },
      ],
      relatedSlugs: ['encrypt-file', 'decrypt-text', 'encrypt-text'],
    },
  },
};

export default editorial;
