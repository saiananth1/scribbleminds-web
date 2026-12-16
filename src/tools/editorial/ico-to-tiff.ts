import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to TIFF — Save Icons for Print Layouts',
      description:
        'Turn a Windows icon file into a single-page TIFF for print and archival use. The largest embedded image exports with transparency kept, sized to fit.',
    },
    marketing: {
      subtitle:
        'Save the largest image in a Windows icon file as a print-ready TIFF for layouts and archives.',
      howToHeading: 'Save an icon as a TIFF',
      howToSteps: [
        'Choose one Windows ICO file; the largest embedded image converts.',
        'Leave Width (px) and Height (px) blank for the entry size, or set both to fit smaller.',
        'Select Convert ICO to TIFF, then place the download in your layout to check the edges.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Largest entry becomes the TIFF',
          body: 'Multi-size icon files export only their biggest embedded image, so the saved artwork carries the most detail available.',
        },
        {
          icon: 'convert',
          title: 'Lossless page for print workflows',
          body: 'The export is a single losslessly compressed page that keeps see-through areas intact for layouts and archives.',
        },
        {
          icon: 'shield',
          title: 'Unreadable icons refused cleanly',
          body: 'Truncated containers and non-icon files stop with a clear message instead of producing a broken download.',
        },
      ],
      faqsHeading: 'ICO to TIFF questions',
      faqs: [
        {
          question: 'Which icon image becomes the TIFF?',
          answer:
            'The largest embedded image wins, no matter the order entries are stored in. Smaller sizes in the same file are skipped, so recreate them afterward with Resize image if you need a full set.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer:
            'Yes. See-through areas in the icon stay see-through in the TIFF, which suits artwork placed over colored layout panels. Choose JPG only when you want a flat photo without transparency.',
        },
        {
          question: 'What does the exported TIFF look like inside?',
          answer:
            'The file holds one losslessly compressed page in standard screen color, so it opens cleanly in desktop print and archival tools. No extra pages or recompression artifacts are added.',
        },
        {
          question: 'Can I shrink the icon during conversion?',
          answer:
            'Yes. Leave both size fields blank to keep the entry size, or enter a width and height to fit the artwork smaller before export.',
        },
      ],
      relatedSlugs: ['ico-to-png', 'ico-to-webp', 'resize-image'],
    },
  },
};

export default editorial;
