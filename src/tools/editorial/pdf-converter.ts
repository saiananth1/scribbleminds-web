import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF Converter — Docs & Images to PDF or JPG',
      description: 'Convert one image, TXT, CSV, or HTML file into a PDF, or export up to 30 PDF pages as JPG or PNG images with A4, Letter, and Fit sizing.',
    },
    marketing: {
      subtitle: 'Turn an image, text file, CSV table, or HTML page into a PDF, or save PDF pages as JPG or PNG images.',
      howToHeading: 'Convert a file to or from PDF',
      howToSteps: [
        'Pick one PDF, image, TXT, CSV, or HTML file up to 10 MB with Choose file.',
        'For a PDF, select JPG image or PNG image; for an image, set paper size, Orientation, and Margins.',
        'Select Convert file, then save your result with Download converted file.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Sixteen image formats plus TXT, CSV, and HTML',
          body: 'Accepts JPG, PNG, HEIC, WebP, AVIF, SVG, PSD, CR2, and DNG images, or valid UTF-8 TXT, CSV, and HTML files.',
        },
        {
          icon: 'sliders',
          title: 'PDF page images or Letter and A4 sheets',
          body: 'Exports PDF pages at up to 2× scale on white, or places images onto A4 portrait, US Letter, or Fit pages.',
        },
        {
          icon: 'shield',
          title: 'Strips scripts and flattens transparency safely',
          body: 'HTML conversion drops styles, scripts, and remote assets while keeping text; transparent images and animated frames flatten onto white.',
        },
      ],
      faqsHeading: 'PDF Converter questions',
      faqs: [
        {
          question: 'What happens if my PDF has more than 30 pages?',
          answer: 'This converter exports every page of an uploaded PDF and stops if the document exceeds 30 pages. To export a page range such as 1–30 from a longer PDF, use Convert PDF to JPG or Convert PDF to PNG instead.',
        },
        {
          question: 'Why did HTML styling, images, or emojis disappear?',
          answer: 'HTML conversion extracts only the title and readable body text using the Western European Helvetica font, dropping CSS, scripts, and remote assets. Emoji or non-Latin characters trigger an encoding error and stop the export.',
        },
        {
          question: 'Do transparent PNG, SVG, or animated GIF images keep transparency?',
          answer: 'No. Image-to-PDF conversion flattens transparent regions onto a solid white page background and exports only the opening frame of animated GIF or WebP files. Images larger than 2,400 px or 5 megapixels are scaled down first.',
        },
        {
          question: 'How do I convert multiple photos or Office files into PDF?',
          answer: 'This workspace processes one file at a time. Use Images to PDF to combine up to 30 photos into one document, or open the dedicated Word, Excel, or PowerPoint converters for Office files.',
        },
      ],
      relatedSlugs: ['images-to-pdf', 'pdf-to-jpg', 'txt-to-pdf'],
    },
  },
};

export default editorial;
