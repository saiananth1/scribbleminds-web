import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Images to PDF — Photos Into One PDF File',
      description: 'Combine up to 30 JPG, PNG, WebP, HEIC, or TIFF photos into one PDF in your browser — one image per page, in your order.',
    },
    marketing: {
      subtitle: 'Arrange your photos, scans and screenshots in order. Each image becomes one PDF page.',
      howToHeading: 'Combine images into one PDF',
      howToSteps: [
        'Choose up to 30 still images (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF), each up to 10 MB and 50 MB combined.',
        'Drag thumbnails into page order and rotate any sideways image in 90° steps.',
        'Pick Fit each image, A4, or US Letter with Portrait or Landscape and a Fit margin.',
        'Select Create PDF and download images.pdf.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Your order, one image per page',
          body: 'Add up to 30 stills, then drag rows into sequence or use Move up, Move down, and Rotate right. Each image gets exactly one page.',
        },
        {
          icon: 'sliders',
          title: 'Fit, A4, or Letter before you run',
          body: 'Fit each image sizes pages to the photo with no, 18, or 36 pt margins. A4 and Letter keep fixed sheets with an 18 pt inset.',
        },
        {
          icon: 'shield',
          title: 'Converted once, on your device',
          body: 'BMP, GIF, WebP, HEIC, and TIFF inputs become JPEG stills first; pages draw as quality-92 JPEGs on white. Transparency becomes white.',
        },
      ],
      faqsHeading: 'Images to PDF questions',
      faqs: [
        {
          question: 'How many images, and which formats?',
          answer: '1 to 30 still images per PDF: JPEG, PNG, BMP, GIF, WebP, HEIC, and TIFF, each up to 10 MB (50 MB combined), within 24 megapixels and 8,192 px per side. Animated inputs export their opening frame.',
        },
        {
          question: 'Will pages be A4 by default?',
          answer: 'No. The default Paper size is Fit each image: each page is sized to its image scaled proportionally into a 612 × 792 pt Letter frame, with your chosen margin added. Choose A4 or US Letter when every page must be the same standard sheet.',
        },
        {
          question: 'What happens to transparency and resolution?',
          answer: 'Pages draw as JPEG on solid white, so transparent pixels become white. Images above 2,400 px on a side or 5 megapixels scale down and are badged Scaled for PDF; encoding is quality 92.',
        },
        {
          question: 'Can I reorder or rotate photos after selecting them?',
          answer: 'Yes. Drag rows into sequence or use Move up and Move down, and turn a page with Rotate right in 90° steps before creating. The download keeps that exact order, one image per page.',
        },
      ],
      relatedSlugs: ['scan-to-pdf', 'merge-pdf', 'pdf-converter'],
    },
  },
};

export default editorial;
