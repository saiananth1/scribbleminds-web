import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('sign-pdf', 100, [{ id: 'name', kind: 'text', required: true, maxLength: 80 }], {
  title: 'Sign PDF',
  description: 'Add your own typed signature to the last page of a PDF in your browser. Download or share the signed copy.',
  searchTerms: ['sign pdf', 'add signature', 'sign document', 'personal signature'],
  action: 'Sign PDF',
  fields: { name: { label: 'Full name', hint: 'This name appears as your signature on the last page.' } },
  limitations: ['Adds a visible typed signature, not a certified digital signature.', 'Exporting rewrites the file and can invalidate existing certificate signatures.'],
  instructions: ['Choose a PDF and enter the name to sign with.', 'Sign PDF and download the signed copy.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Type your full name to stamp a clean personal signature, signature line, and ISO date onto the final page of any unlocked PDF—processed entirely in your browser with zero uploads.',
        trustBullets: [
          'Browser-local signing — contracts and forms stay off external servers',
          'Places an italic signature, rule, and YYYY-MM-DD date stamp on the final page',
          'Free across Windows, Mac, Linux, iOS, and Android with no account',
        ],
        features: [
          {
            icon: 'pen',
            title: 'Clean Typed Signature & Date Stamp',
            body: 'Enter your name up to 80 characters and Sign PDF renders an italic signature line above a signature rule and a "Signed by [Name] on YYYY-MM-DD" timestamp near the bottom of your document’s final page.',
          },
          {
            icon: 'shield',
            title: 'Private On-Device Signing for Sensitive Forms',
            body: 'Employment letters, leases, invoices, and permission slips never leave your computer or phone. PDF editing runs in browser memory using pdf-lib with zero server storage.',
          },
          {
            icon: 'devices',
            title: 'Sign PDFs From Phone, Tablet, or Computer',
            body: 'Acknowledge documents on the go from iOS Safari, Android Chrome, or any desktop browser—no printer, scanner, or desktop PDF suite needed.',
          },
          {
            icon: 'layers',
            title: 'Part of a Complete Document Prep Toolkit',
            body: 'Supports unlocked PDFs up to 10 MB and 100 pages. Need to combine exhibits, lock the signed file, or shrink it for email first? Jump directly between sibling tools.',
            links: [
              { label: 'Protect PDF', href: '/pdf-tools/protect-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Watermark PDF', href: '/pdf-tools/watermark-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Automatic Sizing & Clear Character Validation',
            body: 'Longer names automatically scale to stay cleanly within the last page’s visible bounds, and upfront character checks verify supported Latin characters before saving.',
          },
          {
            icon: 'share',
            title: 'Download or Share the Signed PDF Privately',
            body: 'Save the signed PDF straight to your device, or click Share privately to create an expiring link accessible only to one verified recipient email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Sign a PDF Online for Free',
        howToSteps: [
          'Choose or drag an unlocked PDF (up to 10 MB and 100 pages) into the drop zone.',
          'Enter your full name (up to 80 characters) in the signature field.',
          'Select Sign PDF to place your typed signature, underline, and date on the final page.',
          'Download your signed PDF right away, or send it via a recipient-only private link.',
        ],
        artworkVariant: 'pdf-sign',
        faqsHeading: 'Sign PDF FAQs',
        faqs: [
          {
            question: 'Where does Sign PDF place my signature?',
            answer: 'Your typed italic name, horizontal signature line, and "Signed by … on YYYY-MM-DD" caption are placed near the bottom left of the PDF’s final page, scaled to fit cleanly inside the visible page box.',
          },
          {
            question: 'Does Sign PDF create a cryptographic digital signature or let me draw freehand?',
            answer: 'No—it stamps a visible typed personal signature rather than freehand drawing or a PKI/X.509 certificate signature. Note also that saving the modified PDF can invalidate pre-existing digital certificates.',
          },
          {
            question: 'Are my signed contracts uploaded to Scribbleminds?',
            answer: 'No. Signing happens completely inside your browser tab, so file contents never travel over the network unless you later opt to use Share privately.',
          },
          {
            question: 'Which characters work in the Full name field?',
            answer: 'You can enter up to 80 characters using Latin text and standard punctuation. Control characters and unsupported glyphs trigger an upfront message so you can adjust before exporting.',
          },
          {
            question: 'Can I sign a password-protected PDF?',
            answer: 'Password-protected documents must be unlocked first with Unlock PDF. After signing, you can also lock the finished copy with Password Protect PDF.',
          },
          {
            question: 'Is Sign PDF free without signing up?',
            answer: 'Yes. Guest users can sign eligible PDFs in their browser for free with no account, watermark, or document limit.',
          },
        ],
        relatedSlugs: ['protect-pdf', 'unlock-pdf', 'compress-pdf', 'merge-pdf', 'watermark-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
