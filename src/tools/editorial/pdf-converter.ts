import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF Converter — Images, Text & Pages to PDF',
      description: 'Convert JPG, PNG, TXT, CSV, or HTML files into clean PDFs, or export unlocked PDF pages as JPG or PNG images — all processed on your device.',
    },
    marketing: {
      subtitle: 'Turn an image, text file, CSV table, or saved web page into a PDF — or export PDF pages as JPG or PNG images.',
      howToHeading: 'Convert a file to or from PDF',
      howToSteps: [
        'Choose one PDF, image, TXT, CSV, or HTML file up to 10 MB with Choose file.',
        'For a PDF, pick JPG or PNG under Output format when converting a PDF; for an image, pick a page size, orientation, and margins.',
        'Select Convert file, then download the converted PDF or the exported page images.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'One file in, PDF or page images out',
          body: 'Photos, TXT, CSV, and HTML become PDFs; an unlocked PDF becomes JPG or PNG page images. Office files and ZIP bundles use their own pages.',
        },
        {
          icon: 'sliders',
          title: 'Page size and image output controls',
          body: 'Images take A4, US Letter, or Fit to image dimensions with portrait or landscape and three margin widths. PDF pages export at fixed quality.',
        },
        {
          icon: 'eye',
          title: 'Know what survives the conversion',
          body: 'Page images carry no selectable text, and HTML arrives as readable text without styles, scripts, or remote images. Transparency lands on white.',
        },
      ],
      faqsHeading: 'PDF Converter questions',
      faqs: [
        {
          question: 'Which files become a PDF, and which become images?',
          answer: 'JPG, PNG, WebP, HEIC, GIF, TIFF, SVG, and camera RAW stills plus TXT, CSV, and saved HTML become PDFs drawn on a white page. An unlocked PDF exports as one JPG or PNG image per page instead.',
        },
        {
          question: 'What happens to a PDF with more than 30 pages?',
          answer: 'It is refused whole, not partly converted. Split it with Split PDF or Extract PDF Pages first, then convert each shorter part here.',
        },
        {
          question: 'Why did a TXT or CSV stop with a font notice?',
          answer: 'Text must fit the supported Western European PDF font. Emoji, non-Latin scripts, and control characters stop the conversion with a notice naming the unsupported characters.',
        },
        {
          question: 'Where do Word, Excel, PowerPoint, or ZIP files go?',
          answer: 'This converter cannot read Office formats or archives. Use Word to PDF, Excel to PDF, PowerPoint to PDF, or ZIP to PDF for those, then return here for images, text, and CSV.',
        },
      ],
      relatedSlugs: ['images-to-pdf', 'txt-to-pdf', 'csv-to-pdf'],
    },
  },
};

export default editorial;
