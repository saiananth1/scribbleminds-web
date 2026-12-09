import type { ToolMarketingContent } from '../../types';
import { pdfImageExport } from '../../pdf/image-export-definition';

const base = pdfImageExport('jpg');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Render whole PDF pages into crisp, universally compatible JPG pictures directly in your browser—ideal for sharing slides, previews, and single pages anywhere without uploading your document.',
        trustBullets: [
          'Browser-local rendering — zero document pages sent to external servers',
          'Export all pages or custom ranges (up to 30 pages / 80 MB per batch)',
          'Clean 144 dpi JPGs on white canvas across desktop & mobile browsers',
        ],
        features: [
          {
            icon: 'image',
            title: 'Turn Any PDF Page Into a Shareable JPG',
            body: 'Convert PDF to JPG uses PDF.js inside your browser tab to rasterize each selected page onto a bright white canvas and encode compact JPG files named cleanly by page number.',
          },
          {
            icon: 'shield',
            title: 'Private Page Rendering With Zero Uploads',
            body: 'Invoices, design proofs, and lecture slides never leave your computer or phone. Rendering and JPEG compression run entirely in local browser memory.',
          },
          {
            icon: 'devices',
            title: 'Convert on Windows, Mac, Linux, iOS & Android',
            body: 'Generate page JPGs right inside Chrome, Safari, Firefox, or Edge on phones, tablets, and computers—no desktop viewer or screenshot workarounds needed.',
          },
          {
            icon: 'layers',
            title: 'Choose Whole-Page JPG, Lossless PNG, or Embedded Photos',
            body: 'Handles unlocked PDFs up to 20 MB and 100 pages (exporting up to 30 pages per run at up to 2,400 px / 3 MP). Prefer lossless text edges or extracting original raw camera photos? Try our sibling export tools.',
            links: [
              { label: 'PDF to PNG', href: '/pdf-tools/pdf-to-png/' },
              { label: 'Extract Images from PDF', href: '/pdf-tools/extract-pdf-images/' },
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
              { label: 'JPG to PNG', href: '/image-tools/jpg-to-png/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Selective Page Ranges Save Time',
            body: 'Leave Pages to export blank to convert every page, or type specific pages and ranges like 1, 3–5 to extract just the slides or sheets you need.',
          },
          {
            icon: 'share',
            title: 'Instant Downloads or Verified Private Sharing',
            body: 'Download individual page JPGs straight to your device, or share any exported image up to 10 MB via an expiring link restricted to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert a PDF to JPG for Free',
        howToSteps: [
          'Pick or drop an unlocked PDF (up to 20 MB and 100 pages) into the converter.',
          'Leave the page range field empty for every page, or enter numbers and ranges such as 1, 3–5.',
          'Click Convert to JPG to render each selected page locally onto a white canvas.',
          'Download your exported JPG images directly, or share individual results up to 10 MB privately.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'PDF to JPG FAQs',
        faqs: [
          {
            question: 'What resolution and quality do the exported JPG pages have?',
            answer: 'Pages render locally at 2x scale (up to 144 dpi), capped at 2,400 pixels on the longest edge and 3 megapixels per page, then encode as 92%-quality JPG on a crisp white backdrop.',
          },
          {
            question: 'Can I convert only specific pages instead of the whole PDF?',
            answer: 'Yes. Type comma-separated page numbers and ascending ranges—for example, 1, 3–5—to export up to 30 selected pages in one batch.',
          },
          {
            question: 'Should I choose PDF to JPG, PDF to PNG, or Extract Images from PDF?',
            answer: 'Pick PDF to JPG for compact photo-friendly page snapshots, PDF to PNG for lossless sharp text and charts, or Extract Images from PDF when you want raw embedded JPEGs pulled out untouched without rendering page text.',
          },
          {
            question: 'Why does Convert PDF to JPG require an unlocked PDF?',
            answer: 'PDF.js cannot render password-locked documents without opening them unencrypted first. Run Unlock PDF in your browser beforehand if your file asks for a password.',
          },
          {
            question: 'Are my PDF pages sent to a cloud converter?',
            answer: 'No. Every page renders strictly inside your browser tab, with zero file uploads unless you manually choose Share privately on a finished JPG.',
          },
          {
            question: 'What are the document and export limits?',
            answer: 'Input PDFs can be up to 20 MB and 100 pages (with embedded images up to 24 megapixels), and each conversion run supports up to 30 exported pages and 80 MB total output.',
          },
        ],
        relatedSlugs: ['pdf-to-png', 'extract-pdf-images', 'images-to-pdf', 'pdf-converter', 'unlock-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
