import type { ToolMarketingContent } from '../../types';
import { pdfImageExport } from '../../pdf/image-export-definition';

const base = pdfImageExport('png');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Turn PDF pages into crisp, lossless PNG images directly in your browser—preserving sharp typography, technical diagrams, and UI screenshots without JPEG compression artifacts or server uploads.',
        trustBullets: [
          'On-device browser conversion — zero pages leave your computer or phone',
          'Lossless PNG output on white paper up to 144 dpi (up to 30 pages / 80 MB)',
          'Export all pages or custom ranges free across desktop & mobile browsers',
        ],
        features: [
          {
            icon: 'image',
            title: 'Lossless PNG Snapshots of Any PDF Page',
            body: 'Convert PDF to PNG renders selected pages locally via PDF.js onto an opaque white canvas and saves lossless PNG images—ideal when crisp lines, code blocks, and small text matter.',
          },
          {
            icon: 'shield',
            title: 'Keep Confidential Slides & Specs Private',
            body: 'Architectural drawings, financial tables, and unreleased decks stay strictly inside your browser tab. No files are uploaded or archived on remote infrastructure.',
          },
          {
            icon: 'devices',
            title: 'Works Effortlessly Across All Modern Browsers',
            body: 'Export clean PNG pages on Windows, macOS, Linux, iOS, and Android using Chrome, Safari, Firefox, or Edge—no plugins, print-driver hacks, or sign-ups.',
          },
          {
            icon: 'layers',
            title: 'Switch Between PNG, JPG, and Raw Image Extraction',
            body: 'Supports unlocked PDFs up to 20 MB and 100 pages (up to 30 pages and 80 MB exported per batch). Want smaller photo-style page exports or untouched embedded photos? Jump to sibling tools anytime.',
            links: [
              { label: 'PDF to JPG', href: '/pdf-tools/pdf-to-jpg/' },
              { label: 'Extract Images from PDF', href: '/pdf-tools/extract-pdf-images/' },
              { label: 'Convert PNG to JPG', href: '/image-tools/png-to-jpg/' },
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Custom Page Ranges & Clear Size Guards',
            body: 'Leave Pages to export empty for the entire document, or enter targeted pages like 2, 4–8—upfront validation catches invalid ranges or encrypted PDFs cleanly.',
          },
          {
            icon: 'share',
            title: 'Direct Save or Expiring Recipient-Only Share',
            body: 'Download each exported PNG immediately, or share outputs up to 10 MB privately through a time-limited link accessible only to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert a PDF to PNG for Free',
        howToSteps: [
          'Choose or drag an unlocked PDF (up to 20 MB and 100 pages) into the upload area.',
          'Specify Pages to export (such as 1, 3–5), or leave the field blank to include every page.',
          'Select Convert to PNG to render lossless white-backed PNG images locally.',
          'Download each PNG page to your device, or share images up to 10 MB privately.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'PDF to PNG FAQs',
        faqs: [
          {
            question: 'Why choose PDF to PNG instead of PDF to JPG?',
            answer: 'PNG uses lossless compression, so sharp fonts, fine CAD lines, tables, and charts stay clean without JPEG ringing or blockiness. JPG is better when smaller file sizes for photographic pages matter more.',
          },
          {
            question: 'Do exported PNG pages have a transparent or white background?',
            answer: 'Every page renders onto an opaque white background—like physical paper—so dark text and vector graphics remain readable across all image viewers and editors.',
          },
          {
            question: 'What dimensions and DPI do the PNG files export at?',
            answer: 'Pages render at 2x scale (up to 144 dpi), constrained to 2,400 pixels per side and 3 megapixels total, ensuring crisp previews while keeping memory usage steady in the browser.',
          },
          {
            question: 'Can I pick specific pages instead of exporting the whole PDF?',
            answer: 'Yes. Enter individual page numbers and ascending ranges separated by commas (for example, 1, 4–6) to export up to 30 pages per run.',
          },
          {
            question: 'Is my PDF uploaded anywhere during PNG conversion?',
            answer: 'No. PDF parsing and canvas rendering execute completely on your device. Files only travel online if you intentionally click Share privately on a finished result.',
          },
          {
            question: 'What should I do if my PDF is password-protected or has more than 30 pages?',
            answer: 'Decrypt locked files first using Unlock PDF. For documents longer than 30 pages, export pages in batches using the Pages to export field (up to 100 source pages and 20 MB max input).',
          },
        ],
        relatedSlugs: ['pdf-to-jpg', 'extract-pdf-images', 'png-to-jpg', 'images-to-pdf', 'unlock-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
