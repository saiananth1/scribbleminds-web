import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('unlock-pdf', 100, [{ id: 'password', kind: 'password', required: true, maxLength: 127 }], {
  title: 'Unlock PDF',
  description: 'Use the PDF’s password to download a copy without encryption. Your document and password stay on your device.',
  searchTerms: ['remove PDF password', 'decrypt pdf', 'unlock protected pdf'],
  action: 'Unlock PDF',
  fields: { password: { label: 'PDF password', hint: 'Use the open or owner password. For a PDF that opens with editing restrictions, use the owner password.' } },
  limitations: ['Works with standard PDF password encryption. Certificate-encrypted PDFs require their original reader.'],
  instructions: ['Choose a protected PDF and enter its applicable password.', 'Unlock PDF and download a copy that opens without a password.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Unlock PDF — Remove a Password You Know',
        description: 'Remove PDF password encryption in your browser with the open or owner password. Wrong passwords download nothing, and your file and password are never uploaded.',
        heading: 'Unlock PDF',
      },
      marketing: {
        subtitle: 'Enter the password for a PDF you have permission to open, and download a copy with no encryption. Your file and password stay in this tab.',
        trustBullets: [
          'One PDF up to 10 MB and 100 pages · password of 1 to 127 UTF-8 bytes',
          'Both the open (user) password and the owner password are accepted',
          'A wrong password downloads nothing — the error names the fix',
        ],
        example: {
          title: 'Wrong password first, then the right one',
          input: 'statement.pdf — opens only with its password\nFirst try: wrong\nThen: Montréal-étoile (the file’s open password)',
          output: 'statement-unlocked.pdf\nOpens with no password prompt\nText: “Original PDF text” readable again',
          note: 'With a wrong password the tool downloads nothing and shows “Enter the correct PDF password.” With the right open or owner password it writes an unencrypted copy whose text reads normally. The repository round-trip in tests/advanced-pdf.spec.ts verifies both steps.',
        },
        comparison: {
          title: 'Which password does this file need?',
          columns: ['', 'Open (user) password', 'Owner password'],
          rows: [
            ['What it blocks', 'Opening the file at all — readers ask before showing a page.', 'Actions such as printing, copying, or editing, while the file still opens.'],
            ['Cue when you open the file', 'A password prompt appears before any page.', 'Pages show, but some actions are refused or greyed out.'],
            ['Result in this tool', 'An unencrypted copy that opens without a prompt.', 'An unencrypted copy with no printing, copying, or editing restrictions.'],
          ],
        },
        features: [
          {
            icon: 'shield',
            title: 'Decryption that never uploads',
            body: 'QPDF runs in a browser worker on your device, so neither the encrypted file nor the password is sent anywhere unless you choose Share privately on the finished copy. The preview stays unavailable while the file is locked and appears once the decrypted copy is ready. A wrong password produces no download and no partial file.',
          },
          {
            icon: 'lock',
            title: 'Open password or owner password',
            body: 'Enter whichever password you legitimately have: the open (user) password that unblocks viewing, or the owner password that controls printing, copying, and editing restrictions. Passwords are measured in UTF-8 bytes (1 to 127), so accented passwords such as Montréal-étoile work exactly as typed. Forgotten passwords cannot be recovered or guessed — PDF encryption has no reset, and this tool does not attempt one.',
          },
          {
            icon: 'info',
            title: 'Limits and the errors you may see',
            body: 'One standard-encrypted PDF up to 10 MB and 100 pages. Certificate-encrypted (public-key) PDFs are not password files and need their original reader or certificate. The tool answers in plain messages: “Enter the correct PDF password.” for a mismatch, “This PDF already opens without encryption.” for an unlocked file, and a suggestion to re-save a damaged copy if processing fails. The download is named <name>-unlocked.pdf.',
            links: [
              { label: 'Protect PDF', href: '/pdf-tools/protect-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            ],
          },
        ],
        howToHeading: 'Unlock a PDF whose password you know',
        howToSteps: [
          'Choose one password-protected PDF up to 10 MB and 100 pages. The locked preview stays blank — that is expected before decryption.',
          'Enter the open password if the file will not open, or the owner password if it opens but blocks printing, copying, or editing. Passwords may be 1 to 127 UTF-8 bytes.',
          'Select Unlock PDF. A wrong password downloads nothing and shows “Enter the correct PDF password.” — correct the field and run again.',
          'Download <name>-unlocked.pdf and open it to confirm no prompt appears. The copy carries no encryption or permission restrictions.',
        ],
        artworkVariant: 'pdf-protect',
        faqsHeading: 'Unlock PDF',
        faqs: [
          {
            question: 'Can this remove a password I have forgotten?',
            answer: 'No. A valid current open or owner password is required, and there is no “forgot password” reset in PDF encryption. This tool never guesses, cracks, or brute-forces passwords. Check your password manager or ask the sender for the password; with the correct one, unlocking is immediate.',
          },
          {
            question: 'Which password should I enter — open or owner?',
            answer: 'Either one works. If the file stops at a password prompt before showing pages, enter the open (user) password. If the file opens but refuses printing, copying, or editing, enter the owner password — the field hint says the same. Both are accepted and produce a copy with no encryption or restrictions.',
          },
          {
            question: 'What happens if I type the wrong password?',
            answer: 'Nothing is downloaded. The alert reads “Enter the correct PDF password.” — fix the field (check for typos, and remember passwords are case-sensitive) and run Unlock PDF again with the same file still selected. No partial or corrupted copy is produced.',
          },
          {
            question: 'Why does it say the PDF already opens without encryption?',
            answer: 'That message means the file has no standard password encryption, so there is nothing to remove. Use it directly in Merge PDFs, Compress PDF, or Edit PDF. If a reader still blocks an action, that restriction comes from elsewhere and a password will not clear it.',
          },
          {
            question: 'Which encrypted PDFs are supported, and what are the limits?',
            answer: 'Standard password-encrypted PDFs handled by QPDF, up to 10 MB and 100 pages, with a password of 1 to 127 UTF-8 bytes. Certificate-encrypted (public-key) PDFs are different: they need their original reader or certificate and cannot be unlocked with a typed password. Files that fail processing usually need a fresh copy saved by a PDF reader first.',
          },
          {
            question: 'Is my password uploaded anywhere?',
            answer: 'No. Decryption runs in a browser worker on your device, and the repository test asserts that no file or password request leaves the page. A file is uploaded only if you choose Share privately on the finished unlocked copy, which sends that copy — not your password — to host a link for one verified recipient.',
          },
        ],
        relatedSlugs: ['protect-pdf', 'merge-pdf', 'compress-pdf', 'split-pdf', 'organize-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
