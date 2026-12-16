import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PSD to TIFF — Lossless Print Copy',
      description:
        'Flatten an 8-bit RGB Photoshop file into a single-page lossless TIFF for print layouts and archives. Keep full size or shrink first.',
    },
    marketing: {
      subtitle:
        'Save the composite preview of an 8-bit RGB Photoshop file as a flat single-page TIFF for print layouts and archives.',
      howToHeading: 'Flatten a Photoshop file into a print-ready TIFF',
      howToSteps: [
        'Choose one PSD file up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the composite size, or type smaller values to fit proportionally.',
        'Select Convert PSD to TIFF, then download the TIFF for print or archiving.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Layers flatten into one page',
          body: 'The saved composite preview becomes a single flat TIFF page. Editable layers and effects stay in the original PSD file.',
        },
        {
          icon: 'convert',
          title: 'Lossless page for print layouts',
          body: 'Pixels save with lossless compression and kept transparency. The TIFF opens in desktop publishing tools without added artifacts.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Leave Width (px) and Height (px) blank to keep the composite size. Typed values fit the picture inside smaller bounds.',
        },
      ],
      faqsHeading: 'PSD to TIFF questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable after conversion?',
          answer:
            'No. The tool reads the flattened composite preview saved inside the file and writes one flat TIFF page. Keep the original PSD if you still need to edit layers or effects.',
        },
        {
          question: 'Why does one PSD convert while another is refused?',
          answer:
            'Only 8-bit RGB files saved with Maximize Compatibility carry the composite preview this tool reads. Re-save the refused file in Photoshop with that option enabled, then try again.',
        },
        {
          question: 'Does transparency survive the trip to TIFF?',
          answer:
            'Yes. See-through areas in the composite stay transparent in the single-page TIFF. Opaque artwork exports fully solid with no added backdrop.',
        },
        {
          question: 'What does the downloaded TIFF contain?',
          answer:
            'One still page with lossless compression in standard 8-bit color. Embedded details such as location data are removed, so the file is ready for print layouts and archives.',
        },
      ],
      relatedSlugs: ['psd-to-png', 'psd-to-jpg', 'resize-image'],
    },
  },
};

export default editorial;
