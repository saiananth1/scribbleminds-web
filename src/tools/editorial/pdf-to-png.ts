import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    marketing: {
      subtitle: 'Save a page as a sharp image for a report or slide. PNG keeps text and linework crisp on a white background.',
      howToHeading: 'Save selected pages as lossless images',
      howToSteps: [
        'Choose an unlocked PDF up to 20 MB and 100 pages with Choose PDF.',
        'Enter page numbers or ranges in Pages to export, such as 1, 3–5. Leave the field blank for a PDF of up to 30 pages.',
        'Select Convert to PNG, then download images individually or together as a ZIP.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Lossless pixels, same geometry',
          body: 'A 595 × 842 pt page exports at 1,190 × 1,684 px on white, stored exactly. Open the file and zoom before placing it elsewhere.',
        },
        {
          icon: 'sliders',
          title: 'Export in batches past 30 pages',
          body: 'Export in batches: run pages 1–30, then 31–60. Each run saves up to 30 PNGs from a source PDF of up to 100 pages.',
        },
        {
          icon: 'info',
          title: 'White background, no transparency',
          body: 'Every page renders on opaque white like printed paper. Dark text stays readable anywhere, but plan art placement around the white box.',
        },
      ],
      faqsHeading: 'PDF to PNG questions',
      faqs: [
        {
          question: 'Can the PNG keep a transparent background?',
          answer: 'No. Every page renders on opaque white, like printed paper, so the PNG has no transparent areas. Dark text stays readable anywhere, but a diagram will arrive with a white box.',
        },
        {
          question: 'Why choose PNG instead of JPG for a page?',
          answer: 'PNG compression is lossless, so the rendered pixels are stored exactly and small text, table rules, and chart lines stay sharp. JPG uses lossy compression at fixed quality 92 and usually makes smaller files, which suits photo-heavy pages.',
        },
        {
          question: 'How do I export a PDF with more than 30 pages?',
          answer: 'Export the pages in batches: enter a range such as 1–30, then a new range such as 31–60. Each run can save up to 30 pages from a source PDF of up to 100 pages and 20 MB.',
        },
        {
          question: 'Can I select and copy text from the PNG?',
          answer: 'No. The PNG is a picture of the page, so its text cannot be selected, searched, or copied. Keep the source PDF for its text layer, or use PDF OCR for scanned pages.',
        },
      ],
      relatedSlugs: ['pdf-to-jpg', 'extract-pdf-images', 'pdf-to-webp'],
    },
  },
};

export default editorial;
