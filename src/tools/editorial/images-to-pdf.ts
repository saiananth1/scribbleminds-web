import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Images to PDF — Combine Up to 30 Photos',
      description: 'Merge up to 30 JPG, PNG, WebP, or HEIC images into one PDF, reorder pages, rotate sideways shots, and choose Fit, A4, or US Letter sizing.',
    },
    marketing: {
      subtitle: 'Arrange up to 30 photos, scans, or screenshots in sequence and save them as one PDF with one image per page.',
      howToHeading: 'Combine images into one PDF',
      howToSteps: [
        'Select up to 30 still images (50 MB total) using Choose images.',
        'Drag rows or use Rotate right to fix order, then set Paper size, Orientation, and Margins.',
        'Select Create PDF and save images.pdf with Download PDF.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Reorder and rotate every image page',
          body: 'Drag thumbnails or use Move up and Move down, turn sideways shots in 90° steps with Rotate right, and preview before building.',
        },
        {
          icon: 'sliders',
          title: 'Fit each image or standardize on A4 and Letter',
          body: 'Fit each image matches photo shape inside a 612 × 792 pt frame with None, Small, or Large margins; A4 and Letter add an 18 pt inset.',
        },
        {
          icon: 'shield',
          title: 'Automatic downscaling for oversized photos',
          body: 'Flags images above 2,400 px or 5 megapixels with a Scaled for PDF badge and normalizes transparency onto a solid white background.',
        },
      ],
      faqsHeading: 'Images to PDF questions',
      faqs: [
        {
          question: 'What happens if my images have different shapes in Fit mode?',
          answer: 'Fit each image scales every photo proportionally to fill a 612 × 792 pt Letter frame and sizes each PDF page to match that photo plus your chosen Margins setting, so a 120 × 80 px image becomes a 612 × 408 pt landscape page.',
        },
        {
          question: 'Do PNG or WebP images keep transparent backgrounds in the PDF?',
          answer: 'No. Every image is rendered onto a solid white canvas and embedded as a quality-92 JPEG. Transparent pixels turn white, and animated GIF or WebP files export only their opening frame, while animated PNGs are rejected.',
        },
        {
          question: 'Why does a photo show a Scaled for PDF badge in the list?',
          answer: 'Photos larger than 2,400 pixels on a side or 5 megapixels are automatically downscaled before JPEG embedding so multi-photo PDFs stay within the 80 MB output cap. Originals up to 24 megapixels and 8,192 px per side are accepted.',
        },
        {
          question: 'Can I place multiple images on the same PDF page?',
          answer: 'No. Each uploaded image always becomes its own dedicated page in images.pdf. If you need multiple pages tiled on one sheet, create the PDF first and then arrange them with PDF N-Up.',
        },
      ],
      relatedSlugs: ['scan-to-pdf', 'compress-pdf', 'merge-pdf'],
    },
  },
};

export default editorial;
