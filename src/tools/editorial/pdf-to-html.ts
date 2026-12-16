import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Turn PDF Text Into Simple Semantic HTML',
      description:
        "Convert a PDF's text layer into clean semantic HTML with one section per page. Add the file and run with no settings, then reuse the markup anywhere.",
      heading: 'Convert PDF text to HTML',
    },
    marketing: {
      subtitle:
        'Turn a PDF with selectable text into clean page-by-page HTML you can paste into any site or document.',
      howToHeading: 'Turn PDF text into HTML',
      howToSteps: [
        'Add your PDF through Choose file(s).',
        'Select PDF To HTML to convert the text layer into sections.',
        'Copy the code from the result or download the finished HTML file.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'One section per page',
          body: 'Each page becomes a section with its own heading, so long documents stay ordered and easy to scan.',
        },
        {
          icon: 'convert',
          title: 'Text only, honestly labelled',
          body: 'Layout, images, and styling stay behind. Pages without selectable text get a marked placeholder instead of silence.',
        },
        {
          icon: 'eye',
          title: 'Ready to paste anywhere',
          body: 'The result is plain semantic markup you can open in a browser or drop into any page template.',
        },
      ],
      faqsHeading: 'PDF to HTML questions',
      faqs: [
        {
          question: 'What does the HTML actually contain?',
          answer:
            'A full page with one section per PDF page. Each section carries a heading with the page number and a paragraph with that page text, with nothing else added.',
        },
        {
          question: 'What happens to images and layout?',
          answer:
            'They do not carry over. This tool converts only the text layer, so columns, fonts, pictures, and styling are left behind.',
        },
        {
          question: 'What if a page has no selectable text?',
          answer:
            'That section carries a placeholder note instead of an empty paragraph. Scanned pages have no text layer, so only their placeholders appear.',
        },
        {
          question: 'How do I use the result on my own site?',
          answer:
            'Copy the code into your page template or download the file and open it in any browser. The markup is plain, so it fits wherever simple sections work.',
        },
      ],
      relatedSlugs: ['pdf-to-text', 'pdf-to-png', 'pdf-to-webp'],
    },
  },
};

export default editorial;
