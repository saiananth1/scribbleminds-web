import type { ToolMarketingContent } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('extract-pdf-images', {
  title: 'Extract Images from PDF',
  description: 'Download supported embedded JPEG images directly from a PDF without re-encoding them.',
  searchTerms: ['extract pdf images', 'download photos from pdf', 'pull jpg from pdf'],
  action: 'Extract JPEGs',
  limitations: [
    singlePdfLimits, unlockedNote,
    'Supports 8-bit grayscale or RGB JPEG resources on pages and nested forms. Inline images, transparency masks, transformed colors, and other encodings are skipped.',
    'Each distinct image resource is exported once. Up to 30 JPEGs and 80 MB can be exported per run.',
  ],
  instructions: ['Choose the PDF that contains the images.', 'Select Extract JPEGs.', 'Download the extracted images. Use PDF to JPG or PDF to PNG for whole-page exports.'],
}, [], 'JPG');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Pull original embedded JPEG photos straight out of a PDF without re-encoding or rasterizing surrounding page text—preserving native picture bytes completely inside your browser.',
        trustBullets: [
          'Zero re-encoding — copies raw embedded JPEG streams locally in browser memory',
          'Deduplicates shared XObject photos across pages & forms (up to 30 JPGs / 80 MB)',
          'Free across Windows, Mac, Linux, iOS, and Android with no account',
        ],
        features: [
          {
            icon: 'image',
            title: 'Lossless Raw JPEG Stream Extraction',
            body: 'Extract Images from PDF inspects page resources and nested Form XObjects using pdf-lib, locates standard DCTDecode JPEG streams, and saves their original picture bytes intact—no screenshots, cropping, or quality loss.',
          },
          {
            icon: 'shield',
            title: 'Private In-Browser Asset Recovery',
            body: 'Client brochures, medical scans, and photography portfolios never leave your tab. Resource scanning and extraction run completely on your hardware.',
          },
          {
            icon: 'devices',
            title: 'Extract PDF Photos on Desktop or Phone',
            body: 'Retrieve embedded JPGs directly inside Chrome, Safari, Firefox, or Edge across any OS without installing desktop PDF editors or command-line tools.',
          },
          {
            icon: 'layers',
            title: 'When to Extract Raw JPEGs vs. Render Whole Pages',
            body: 'Supports unlocked PDFs up to 20 MB and 100 pages, exporting up to 30 unique 8-bit grayscale or RGB JPEG resources (80 MB max). If your PDF stores Flate bitmaps, masked PNGs, or vector art, switch to whole-page rendering.',
            links: [
              { label: 'PDF to JPG', href: '/pdf-tools/pdf-to-jpg/' },
              { label: 'PDF to PNG', href: '/pdf-tools/pdf-to-png/' },
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
              { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Automatic Deduplication & Clear Guidance',
            body: 'Repeated logos or headers shared across multiple pages are exported only once, and if no compatible raw JPEG streams exist, clear feedback directs you to whole-page export.',
          },
          {
            icon: 'share',
            title: 'Download Individual JPGs or Share Privately',
            body: 'Save each extracted JPG straight to disk, or share images up to 10 MB privately via an expiring link limited to one verified recipient email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Extract Images From a PDF for Free',
        howToSteps: [
          'Pick or drop an unlocked PDF (up to 20 MB and 100 pages) containing embedded photos.',
          'Click Extract JPEGs to scan pages and nested forms for compatible JPEG streams locally.',
          'Review the list of deduplicated JPG files extracted directly from the document.',
          'Download the recovered JPGs to your device, or share any image up to 10 MB privately.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'Extract Images from PDF FAQs',
        faqs: [
          {
            question: 'Does Extract Images from PDF lower image quality or resize my photos?',
            answer: 'No. Unlike whole-page screenshot tools, it extracts the raw JPEG byte stream directly from the PDF’s internal DCTDecode image object without re-encoding or changing resolution.',
          },
          {
            question: 'Why were some graphics or images in my PDF skipped?',
            answer: 'This extractor recovers standard 8-bit RGB or grayscale JPEG XObjects without transparency soft-masks, inline streams, or custom color transforms. PNG-style Flate bitmaps, CMYK images, vector drawings, and masked layers are skipped—use PDF to PNG or PDF to JPG to capture those visually.',
          },
          {
            question: 'What if my PDF contains more than 30 embedded JPEGs?',
            answer: 'A single extraction run caps output at 30 distinct JPEGs and 80 MB. If your document holds more, extract smaller page ranges with Extract PDF Pages or Split PDF first, then run extraction on each chunk.',
          },
          {
            question: 'Why did a logo used on 10 pages only export once?',
            answer: 'PDFs commonly reference one shared image XObject across multiple pages. Extract Images from PDF tracks visited resource streams so duplicate occurrences aren’t saved repeatedly.',
          },
          {
            question: 'Are my PDFs uploaded when extracting embedded photos?',
            answer: 'No. Resource traversal and blob creation happen completely inside your browser tab, keeping your PDF and its photos on your own device unless you later choose Share privately.',
          },
          {
            question: 'Can I extract photos from a password-protected PDF?',
            answer: 'You’ll need an unencrypted PDF first. If the file requires a password to open or edit, run Unlock PDF before extracting its images.',
          },
        ],
        relatedSlugs: ['pdf-to-jpg', 'pdf-to-png', 'split-pdf', 'extract-pdf-pages', 'images-to-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
