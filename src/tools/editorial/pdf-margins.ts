import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add White Margins to PDF Pages for Notes',
      description: 'Add an even white border to every page of a PDF for binding or handwritten notes. One margin setting frames all pages, processed in your browser.',
    },
    marketing: {
      subtitle: 'Give every page of a document room to breathe for binding, stamps, or handwritten comments.',
      howToHeading: 'Add even margins to every page',
      howToSteps: [
        'Select Choose file(s) and pick one PDF that needs breathing room.',
        'Type the border width into Margin (mm), keeping the starting value for a narrow edge.',
        'Select PDF Margins and download the result, then open it and check the fresh white edge.',
      ],
      artworkVariant: 'pdf-pages',
      features: [
        {
          icon: 'crop',
          title: 'One value frames every page',
          body: 'A single margin setting wraps every side of each page, so binding holes and staples clear the text.',
        },
        {
          icon: 'layers',
          title: 'Same border on all pages',
          body: 'Every page grows by the same frame, keeping the document order and layout untouched from first page to last.',
        },
        {
          icon: 'eye',
          title: 'Content stays exactly as printed',
          body: 'Text and images keep their size and placement. Only the sheet around them grows, ready for notes.',
        },
      ],
      faqsHeading: 'PDF margins questions',
      faqs: [
        {
          question: 'Does my text shrink or shift?',
          answer: 'Neither. The content keeps its exact size and position while the page grows around it. Printed words land where they always did.',
        },
        {
          question: 'Can I widen one side or a single page?',
          answer: 'No. One value shapes every side of every page in the run. For uneven edges, frame the file here and reshape odd pages with a crop or resize tool.',
        },
        {
          question: 'What happens if I enter zero?',
          answer: 'Pages come back at their original size with no visible change. Tiny values suit printers that already leave a safe edge.',
        },
        {
          question: 'Do scanned pages work too?',
          answer: 'Yes. The tool frames whole pages instead of reflowing paragraphs, so scans and photo pages gain the same border as text pages.',
        },
      ],
      relatedSlugs: ['pdf-resize', 'crop-pdf-pages', 'organize-pdf'],
    },
  },
};

export default editorial;
