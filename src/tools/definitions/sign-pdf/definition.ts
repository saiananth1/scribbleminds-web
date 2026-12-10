import { defineTool, type ToolMarketingContent } from '../../types';

export const signPdfLimits = { bytes: 10 * 1024 * 1024, pages: 100 };

export default defineTool({
  slug: 'sign-pdf',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Sign PDF',
    description: 'Place a typed or hand-drawn signature on any page of a PDF in your browser. Download or share the signed copy.',
    searchTerms: ['sign pdf', 'add signature', 'sign document', 'personal signature'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'One unlocked PDF up to 10 MB and 100 pages. Typed names support Latin text up to 80 characters.',
      'Adds a visible typed or drawn signature, not a certified digital signature. Exporting rewrites the file and can invalidate existing certificate signatures.',
    ],
    instructions: ['Choose an unlocked PDF.', 'Type or draw your signature, then place it on any page.', 'Sign PDF and download the signed copy.'],
    marketing: {
      subtitle: 'Type or draw your signature, place it on any page, and stamp a clean personal mark with an ISO date onto the document — processed entirely in your browser with zero uploads.',
      trustBullets: [
        'Browser-local signing — contracts and forms stay off external servers',
        'Click to place, move, and resize on any page with a live preview',
        'Free across Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Typed or Hand-Drawn Signature & Date Stamp',
          body: 'Enter your name up to 80 characters or draw freehand in the signature pad. Sign PDF renders the mark in your chosen style and colour with a signature line and a "Signed by [Name] on YYYY-MM-DD" timestamp wherever you place it.',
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
          title: 'Placement Preview, Styles & Character Checks',
          body: 'The signature floats over the live page preview so placement is exact before export. Three script styles, three ink colours, and upfront checks keep longer names inside the visible page box.',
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
        'Type your full name (up to 80 characters) or draw your signature in the pad.',
        'Select the preview to place the stamp, drag to move it, and adjust the size if needed.',
        'Select Sign PDF to stamp the chosen page, then download your signed copy or send it via a recipient-only private link.',
      ],
      artworkVariant: 'pdf-sign',
      faqsHeading: 'Sign PDF FAQs',
      faqs: [
        {
          question: 'Where does Sign PDF place my signature?',
          answer: 'Wherever you put it. Select the page preview to place the stamp, drag it onto the signature line, and resize it with the slider. Fresh uploads start with the stamp near the bottom left of the final page.',
        },
        {
          question: 'Can I draw my signature freehand, and is it a certified digital signature?',
          answer: 'Yes, you can draw freehand in the signature pad or type your name in one of three script styles. Both stamp a visible personal mark rather than a PKI/X.509 certificate signature. Note also that saving the modified PDF can invalidate pre-existing digital certificates.',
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
  } },
});
