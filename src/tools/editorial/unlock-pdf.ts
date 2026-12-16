import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Unlock PDF — Remove a Password You Know',
      description: 'Enter the open or owner password of a standard-encrypted PDF up to 10 MB and 100 pages, and download a copy that opens with no prompt.',
      heading: 'Remove a known PDF password',
    },
    marketing: {
      subtitle: 'Enter the open or owner password for a file you may open, and download a copy with no encryption or restrictions.',
      comparison: {
        title: 'Which password does this file need?',
        columns: ['', 'Open (user) password', 'Owner password'],
        rows: [
          ['What it blocks', 'Opening the file at all — readers ask before showing a page.', 'Actions such as printing, copying, or editing, while the file still opens.'],
          ['Cue when you open the file', 'A password prompt appears before any page.', 'Pages show, but some actions are refused or greyed out.'],
          ['Result in this tool', 'An unencrypted copy that opens without a prompt.', 'An unencrypted copy with no printing, copying, or editing restrictions.'],
        ],
      },
      howToHeading: 'Unlock a PDF whose password you know',
      howToSteps: [
        'Choose one password-protected PDF up to 10 MB and 100 pages; the locked preview stays blank until decryption succeeds.',
        'Enter the open password in PDF password, or the owner password when the file opens but blocks printing, copying, or editing.',
        'Select Unlock PDF; a wrong entry shows “Enter the correct PDF password.” with no download.',
        'Download the copy ending in -unlocked.pdf and open it to confirm no prompt appears.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Open or owner password',
          body: 'Either password works: the open password that blocks viewing, or the owner password behind greyed-out printing, copying, and editing.',
        },
        {
          icon: 'shield',
          title: 'Wrong password, no partial file',
          body: 'A mismatch shows “Enter the correct PDF password.” and downloads nothing, so a typo never produces a corrupt copy.',
        },
        {
          icon: 'eye',
          title: 'Plain answers for edge cases',
          body: 'An unlocked file reports “This PDF already opens without encryption.”, while certificate-encrypted files need their original reader.',
        },
      ],
      faqsHeading: 'Unlock PDF questions',
      faqs: [
        {
          question: 'Can this remove a password I have forgotten?',
          answer: 'No. A valid current open or owner password is required, and PDF encryption has no reset. The tool never guesses or brute-forces passwords — ask the sender for the password first.',
        },
        {
          question: 'Which password should I enter — open or owner?',
          answer: 'Either one works. When the file stops at a prompt before showing pages, enter the open password. When it opens but refuses printing, copying, or editing, enter the owner password, as the field hint says.',
        },
        {
          question: 'What happens if I type the wrong password?',
          answer: 'Nothing is downloaded. The message reads “Enter the correct PDF password.” — fix typos, remembering passwords are case-sensitive, and run Unlock PDF again with the same file still selected.',
        },
        {
          question: 'Why does it say the PDF already opens without encryption?',
          answer: 'The file has no standard password encryption, so there is nothing to remove. Use it directly in Merge PDFs, Compress PDF, or Edit PDF; if a reader still blocks an action, a password will not clear it.',
        },
        {
          question: 'Which encrypted PDFs are supported?',
          answer: 'Standard password-encrypted PDFs up to 10 MB and 100 pages, with a password of 1 to 127 UTF-8 bytes. Certificate-encrypted files need their original reader or certificate, and a damaged file usually needs a fresh copy saved by a PDF reader first.',
        },
      ],
      relatedSlugs: ['protect-pdf', 'merge-pdf', 'compress-pdf'],
    },
  },
};

export default editorial;
