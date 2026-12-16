import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sign PDF — Typed or Drawn Signatures & Date',
      description: 'Place a typed name or hand-drawn signature with a date stamp on any page of an unlocked PDF up to 10 MB and 100 pages on your device.',
    },
    marketing: {
      subtitle: 'Type your name in one of three styles or draw a signature, choose its colour and size, and place it on any page.',
      howToHeading: 'Place and export a signature',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF up to 10 MB and 100 pages.',
        'Pick Typed name (up to 80 Latin characters) or Drawn signature, choose a style, colour, and Signature size, then navigate with Page number if needed.',
        'Select the page preview or drag the signature chip to position it, then select Sign PDF and Download PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Typed script or freehand pad',
          body: 'Type up to 80 Latin characters in Classic italic, Handwritten, or Bold mark, or draw freehand on the 720×280 signature canvas.',
        },
        {
          icon: 'sliders',
          title: 'Auto-fit sizing and date stamp',
          body: 'Includes a signature rule and ISO date stamp, shrinking wide names automatically so the block stays inside page margins.',
        },
        {
          icon: 'shield',
          title: 'Visual stamp, not a certificate',
          body: 'Adds a visible text or PNG mark on one page without PKI certificates, and flags unsupported emoji or non-Latin characters upfront.',
        },
      ],
      faqsHeading: 'Sign PDF questions',
      faqs: [
        {
          question: 'Where does the signature appear when a PDF opens?',
          answer: 'By default the preview opens on the final page with the signature positioned near the bottom left. You can switch pages with Page number or the arrow buttons, click anywhere on the preview, drag the signature chip, or nudge it with arrow keys.',
        },
        {
          question: 'Why does a typed name reject emoji or non-Latin characters?',
          answer: 'Typed signatures use built-in Latin PDF fonts (Helvetica Oblique, Times Italic, or Courier Oblique). Switch to Drawn signature and sketch your name in the drawing pad if your signature uses non-Latin characters or custom flourishes.',
        },
        {
          question: 'Does Sign PDF add a cryptographic digital signature?',
          answer: 'No. It stamps a visible typed name or PNG drawing with a “Signed by ... on YYYY-MM-DD” or “Signed on YYYY-MM-DD” line, and rewriting the PDF can invalidate existing certificate signatures.',
        },
        {
          question: 'What happens if my typed name is very long on a narrow page?',
          answer: 'The Signature size slider scales from 50% to 150%, and the layout engine shrinks the font size to keep your name inside the page width. If the name still drops below 8 pt, shorten it or place it on a wider page.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'fill-pdf-form', 'protect-pdf'],
    },
  },
};

export default editorial;
