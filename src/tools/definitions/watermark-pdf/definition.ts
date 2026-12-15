import type { ToolMarketingContent } from '../../types';
import { singlePdfLimits, watermarkOpacity } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('watermark-pdf', {
  title: 'Watermark PDF',
  description: 'Add a diagonal text watermark to every page of a PDF and adjust its opacity.',
  action: 'Add watermark',
  searchTerms: ['watermark pdf', 'add draft stamp to pdf', 'stamp PDF'],
  limitations: [singlePdfLimits, unlockedNote, 'One PDF at a time — the stamp is applied to every page.', 'Use one line of Latin text and common punctuation, up to 80 characters. The output can be up to 80 MB.', copiesNote],
  instructions: ['Choose a PDF.', 'Enter the watermark text and adjust the opacity.', 'Add the watermark and download the PDF.'],
  fields: {
    text: { label: 'Watermark text', placeholder: 'DRAFT' },
    opacity: { label: 'Watermark opacity' },
  },
}, [
  { id: 'text', kind: 'text', maxLength: 80, required: true },
  { id: 'opacity', kind: 'range', ...watermarkOpacity, unit: '%' },
]);

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Adjust the opacity of a diagonal text watermark on every page.',
        features: [
          {
            icon: 'layers',
            title: 'Adjustable Watermark Opacity',
            body: 'Start at 30% opacity and adjust from 1% to 100%. The preview shows how the gray watermark looks over your text as you move the slider.',
          },
          {
            icon: 'shield',
            title: 'Keep Confidential Drafts Strictly Local',
            body: 'Unpublished proposals, client contracts, and internal memos stay inside browser memory via pdf-lib. No document bytes or watermark labels are transmitted to a remote server.',
          },
          {
            icon: 'devices',
            title: 'Stamp PDFs From Any Browser or Device',
            body: 'Mark files as DRAFT, CONFIDENTIAL, or SAMPLE directly from desktop or mobile browsers—zero installs or sign-in walls.',
          },
          {
            icon: 'pdf',
            title: 'Pair With Numbering, Locking & Page Editing',
            body: 'Handles one unlocked PDF up to 20 MB and 100 pages (outputs up to 80 MB). Combine effortlessly with page numbering, AES-256 locking, or image watermarking.',
            links: [
              { label: 'Number PDF Pages', href: '/pdf-tools/number-pdf-pages/' },
              { label: 'Protect PDF', href: '/pdf-tools/protect-pdf/' },
              { label: 'Sign PDF', href: '/pdf-tools/sign-pdf/' },
              { label: 'Watermark image', href: '/image-tools/watermark-image/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Auto-Scaled Single-Line Text & Clear Checks',
            body: 'Enter up to 80 Latin characters and punctuation marks; the layout engine measures your phrase so short or long stamps fit cleanly across each page without clipping.',
          },
          {
            icon: 'share',
            title: 'Download Directly or Share With Verified Access',
            body: 'Save the stamped copy to your device immediately, or share PDFs up to 10 MB privately through an expiring link locked to one verified recipient email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Add a Text Watermark to a PDF for Free',
        howToSteps: [
          'Select or drop an unlocked PDF (up to 20 MB and 100 pages) into the upload box.',
          'Type your single-line watermark label (such as DRAFT or CONFIDENTIAL, up to 80 characters).',
          'Adjust the opacity in the preview, then click Add watermark to stamp every page.',
          'Download your watermarked PDF or share results up to 10 MB via a private link.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Watermark PDF FAQs',
        faqs: [
          {
            question: 'How does the watermark look on different page sizes and orientations?',
            answer: 'The bold gray watermark scales to fit each page, including rotated pages. It stays centered on the diagonal and uses the opacity you choose throughout the PDF.',
          },
          {
            question: 'What text characters and length are supported?',
            answer: 'You can stamp a single line of up to 80 characters using standard Latin letters, numbers, and common punctuation. Multi-line breaks, control characters, or unsupported symbols are rejected upfront with clear guidance.',
          },
          {
            question: 'Can I watermark an encrypted PDF or keep digital certificates intact?',
            answer: 'Encrypted files must be unlocked first with Unlock PDF. Because watermarking rewrites page streams in the browser, existing digital certificate signatures, interactive forms, and bookmarks may not carry over.',
          },
          {
            question: 'Are my confidential documents uploaded when I apply a watermark?',
            answer: 'No. Watermarking runs completely locally in browser memory, and nothing leaves your device unless you choose Share privately afterward.',
          },
          {
            question: 'What are the file size and page limits?',
            answer: 'Input PDFs can be up to 20 MB and 100 pages, with output files supported up to 80 MB. Private recipient-link sharing supports files up to 10 MB.',
          },
          {
            question: 'Can I also add an image watermark or lock the stamped PDF?',
            answer: 'Watermark PDF supports text stamps; to protect the finished file with an AES-256 open password, open Password Protect PDF, or use Watermark image for PNG/JPG pictures.',
          },
        ],
        relatedSlugs: ['number-pdf-pages', 'protect-pdf', 'sign-pdf', 'compress-pdf', 'watermark-image'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
