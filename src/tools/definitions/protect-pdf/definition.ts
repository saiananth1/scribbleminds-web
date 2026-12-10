import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('protect-pdf', 100, [
  { id: 'password', kind: 'password', required: true, maxLength: 127 },
  { id: 'confirm-password', kind: 'password', required: true, maxLength: 127 },
], {
  title: 'Password Protect PDF',
  description: 'Require a password to open your PDF with AES-256 encryption. Your document and password stay on your device.',
  searchTerms: ['encrypt pdf', 'password protection', 'lock pdf', 'AES-256'],
  action: 'Protect PDF',
  fields: {
    password: { label: 'Open password', hint: 'Save this password somewhere safe. You will need it to open the exported copy.' },
    'confirm-password': { label: 'Confirm password', hint: 'Re-enter the same password to make sure it matches.' },
  },
  limitations: ['Choose an unlocked PDF. Exporting rewrites the file and can invalidate existing certificate signatures.'],
  instructions: ['Choose a PDF and enter the password readers will use to open it, twice to confirm it.', 'Protect PDF and download the encrypted copy.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Lock sensitive PDFs behind strong AES-256 password encryption right inside your browser—keeping both your document and your secret passphrase completely off external servers.',
        trustBullets: [
          'Zero-upload AES-256 encryption runs locally via QPDF WebAssembly',
          'Supports UTF-8 passwords up to 127 bytes on PDFs up to 10 MB & 100 pages',
          'Works across Windows, Mac, Linux, iOS, and Android with no account',
        ],
        features: [
          {
            icon: 'lock',
            title: 'Standard AES-256 PDF Encryption',
            body: 'Password Protect PDF applies standard AES-256 user-open encryption paired with a randomly generated 256-bit owner key inside a local Web Worker, requiring readers to enter your chosen password before viewing the file.',
          },
          {
            icon: 'shield',
            title: 'Your Document and Password Never Leave Your Tab',
            body: 'Unlike cloud lockers that inspect your file and passphrase remotely, Scribbleminds encrypts everything on your own device. Nothing is transmitted, logged, or stored on our servers during locking.',
          },
          {
            icon: 'devices',
            title: 'Universal PDF Reader Compatibility',
            body: 'Encrypted copies open smoothly across Apple Preview, Adobe Acrobat, Chrome, Firefox, Edge, and mobile document viewers on desktop, iOS, and Android.',
          },
          {
            icon: 'layers',
            title: 'Clear Limits & Helpful Companion Tools',
            body: 'Protects one unlocked PDF up to 10 MB and 100 pages per run, with UTF-8 passphrases up to 127 bytes (including accented and non-ASCII characters). Pair with unlocking, merging, or signing tools as needed.',
            links: [
              { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Sign PDF', href: '/pdf-tools/sign-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Accessible Password Entry & Validation',
            body: 'Screen-reader labeled fields, matching confirmation checks, visible length guidance, and instant error messages help you fix missing or mismatched passwords without resetting your session.',
          },
          {
            icon: 'share',
            title: 'Optional Recipient-Restricted Link Sharing',
            body: 'Save the locked PDF locally—or click Share privately to add an extra layer of access control with an expiring link locked to one verified recipient email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Password Protect a PDF for Free',
        howToSteps: [
          'Pick or drop an unlocked PDF (up to 10 MB and 100 pages) into the workspace above.',
          'Type the open password you want readers to enter, then re-enter it to confirm.',
          'Click Protect PDF to apply AES-256 encryption locally in your browser.',
          'Store your password safely, then download the locked PDF or share it privately.',
        ],
        artworkVariant: 'pdf-protect',
        faqsHeading: 'Password Protect PDF FAQs',
        faqs: [
          {
            question: 'What encryption strength does Password Protect PDF use?',
            answer: 'It encrypts the document with standard AES-256 PDF security via QPDF WebAssembly, setting your passphrase as the document open password alongside a freshly generated random owner password.',
          },
          {
            question: 'Does Scribbleminds see or store my PDF password?',
            answer: 'Never. Both the PDF bytes and your passphrase stay strictly inside browser memory on your computer or phone, and we keep no copy or recovery key.',
          },
          {
            question: 'Can I recover a locked PDF if I forget the password?',
            answer: 'No. Because AES-256 encryption is applied locally and nothing is saved on any server, there is no password reset or backdoor—keep a safe backup of the original file or passphrase.',
          },
          {
            question: 'What characters and lengths are allowed in the password?',
            answer: 'Passwords can be 1 to 127 UTF-8 bytes long (excluding null bytes), so letters, numbers, symbols, and international accented characters are supported. Enter the password twice so a typo cannot lock you out of your own file.',
          },
          {
            question: 'Why can’t I protect an already-encrypted or signed PDF directly?',
            answer: 'You must start with an unencrypted PDF—if yours already requires a password, run Unlock PDF first. Note also that rewriting the document to add encryption invalidates prior cryptographic certificate signatures.',
          },
          {
            question: 'How can I remove the password later?',
            answer: 'Open Unlock PDF in your browser, upload the protected copy, and enter the same password to export an unencrypted version.',
          },
        ],
        relatedSlugs: ['unlock-pdf', 'compress-pdf', 'sign-pdf', 'merge-pdf', 'watermark-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
