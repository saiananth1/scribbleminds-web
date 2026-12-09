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
      marketing: {
        subtitle: 'Remove password prompts and editing locks from a PDF you have permission to open—decryption runs completely inside your browser so neither your file nor your password leaves your device.',
        trustBullets: [
          'Browser-only decryption — file and passphrase stay strictly on your device',
          'Works with open or owner passwords up to 127 UTF-8 bytes (10 MB / 100 pages)',
          'No software installs or sign-up required on desktop or mobile',
        ],
        features: [
          {
            icon: 'lock',
            title: 'Strip Password Prompts & Editing Restrictions',
            body: 'Enter the PDF’s user open password or owner permissions password, and Unlock PDF uses QPDF WebAssembly to write a clean, unencrypted copy ready for merging, editing, or printing.',
          },
          {
            icon: 'shield',
            title: 'Private Decryption Without Uploads',
            body: 'Sensitive paystubs, bank statements, and legal filings stay inside your own browser tab while unlocking. Zero file data or passwords are sent over the network.',
          },
          {
            icon: 'devices',
            title: 'Instant Unlocking on Desktop & Mobile',
            body: 'Run Unlock PDF from Windows, macOS, Linux, iOS, or Android browsers whenever you need an unencrypted copy for a portal upload or PDF editor.',
          },
          {
            icon: 'layers',
            title: 'Prepare Files for Downstream PDF Workflows',
            body: 'Supports standard password-encrypted PDFs up to 10 MB and 100 pages. Once unlocked, move smoothly into compressing, merging, splitting, rotating, or numbering pages.',
            links: [
              { label: 'Protect PDF', href: '/pdf-tools/protect-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Clear Validation for Open vs. Owner Passwords',
            body: 'If a PDF opens freely but blocks copying or printing, Unlock PDF tells you upfront to supply the owner password—and gives immediate feedback if a typed passphrase doesn’t match.',
          },
          {
            icon: 'share',
            title: 'Save Locally or Share With One Verified Email',
            body: 'Download the decrypted copy straight to disk, or use Share privately to send an expiring link restricted to a single verified recipient account.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Unlock a Password-Protected PDF for Free',
        howToSteps: [
          'Choose or drop a password-protected PDF (up to 10 MB and 100 pages) into the upload box.',
          'Enter the open password—or the owner password if the file already opens with editing restrictions.',
          'Select Unlock PDF to decrypt the document locally inside your browser.',
          'Download your unlocked PDF copy, or share it privately with an authorized recipient.',
        ],
        artworkVariant: 'pdf-protect',
        faqsHeading: 'Unlock PDF FAQs',
        faqs: [
          {
            question: 'Can Unlock PDF remove a password I don’t know?',
            answer: 'No. Unlock PDF does not bypass, guess, or crack forgotten passwords. You must enter a valid open or owner password so QPDF can legitimately decrypt the file.',
          },
          {
            question: 'What is the difference between an open password and an owner password?',
            answer: 'An open (user) password blocks anyone from viewing the PDF until entered. An owner password lets a PDF open normally while blocking actions such as printing, copying, or editing—supply the owner password to clear those permissions.',
          },
          {
            question: 'Are my encrypted PDF and password uploaded during decryption?',
            answer: 'No. Decryption executes locally via WebAssembly in a browser Web Worker, keeping both the document and password completely on your device.',
          },
          {
            question: 'Which PDF encryption types are supported?',
            answer: 'Standard PDF password encryption (including AES-256 and legacy password schemes handled by QPDF) works smoothly up to 10 MB and 100 pages. Certificate-based or DRM-locked files must be opened in their issuing reader.',
          },
          {
            question: 'Why did I get an error saying the PDF already opens without encryption?',
            answer: 'That message means the uploaded document has no password lock at all, so you can already use it directly in tools like Merge PDFs or Compress PDF.',
          },
          {
            question: 'Is Unlock PDF free without creating an account?',
            answer: 'Yes. Anyone can unlock eligible PDFs in their browser for free with no account registration, daily cap, or watermark.',
          },
        ],
        relatedSlugs: ['protect-pdf', 'merge-pdf', 'compress-pdf', 'split-pdf', 'organize-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
