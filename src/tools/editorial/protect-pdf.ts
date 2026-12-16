import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Password Protect PDF — AES-256 Lock',
      description: 'Set an open password of 1 to 127 UTF-8 bytes on an unlocked PDF up to 10 MB and 100 pages, and download an AES-256 copy ending in -protected.pdf.',
      heading: 'Lock a PDF with an open password',
    },
    marketing: {
      subtitle: 'Type an open password twice and download a locked copy that asks for it before showing any page.',
      howToHeading: 'How to Password Protect a PDF for Free',
      howToSteps: [
        'Choose one unlocked PDF up to 10 MB and 100 pages.',
        'Enter the same open password in Open password and Confirm password.',
        'Select Protect PDF, then download the file ending in -protected.pdf.',
        'Reopen the downloaded copy to confirm it asks for the password.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Open password plus fresh owner key',
          body: 'Your passphrase becomes the open password while the worker generates a fresh random owner password, so no reset or backdoor exists.',
        },
        {
          icon: 'sliders',
          title: 'Typed twice, checked locally',
          body: 'Open password and Confirm password must match before Protect PDF runs, catching typos that would lock you out of your own file.',
        },
        {
          icon: 'eye',
          title: 'Verify before you send',
          body: 'Reopen the -protected.pdf copy and confirm a wrong password is refused, since a forgotten passphrase cannot be recovered.',
        },
      ],
      faqsHeading: 'Password Protect PDF FAQs',
      faqs: [
        {
          question: 'What encryption strength does Password Protect PDF use?',
          answer: 'It applies standard AES-256 PDF security in a local worker, setting your entry as the document open password alongside a freshly generated random owner password.',
        },
        {
          question: 'Does Scribbleminds see or store my PDF password?',
          answer: 'Never. Both the file bytes and the passphrase stay inside your device memory while locking runs, and no copy or recovery key is kept anywhere.',
        },
        {
          question: 'Can I recover a locked PDF if I forget the password?',
          answer: 'No. The encryption is applied locally with nothing stored on any server, so there is no reset or backdoor. Keep a safe backup of the original file and store the passphrase separately.',
        },
        {
          question: 'What characters and lengths are allowed in the password?',
          answer: 'Enter 1 to 127 UTF-8 bytes — letters, numbers, symbols, and accented characters such as Montréal-étoile all work. Typing it twice catches a typo before it locks your own file.',
        },
        {
          question: 'Why can’t I protect an already-encrypted or signed file directly?',
          answer: 'Start from an unlocked PDF: a file that already asks for a password is refused with “Choose an unlocked PDF to protect.” Rewriting also invalidates pre-existing cryptographic certificate signatures.',
        },
        {
          question: 'How can I remove the password later?',
          answer: 'Open Unlock PDF, choose the protected copy, and enter the same password to download a version that opens without a prompt.',
        },
      ],
      relatedSlugs: ['unlock-pdf', 'sign-pdf', 'merge-pdf'],
    },
  },
};

export default editorial;
