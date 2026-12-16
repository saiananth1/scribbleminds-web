import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to JPG for Upload Forms — iPhone Photos',
      description: 'Change iPhone HEIC and HEIF still photos to 8-bit sRGB JPG on your device. Apply orientation upright, strip GPS tags, and control size or quality.',
    },
    marketing: {
      subtitle: 'Turn an iPhone HEIC photo into a standard JPG for upload forms, desktop apps, and email attachments.',
      howToHeading: 'Convert an iPhone HEIC photo to JPG',
      howToSteps: [
        'Click Choose HEIC to pick a still .heic or .heif photo up to 16 MB and 4,096 px.',
        'Leave Width (px), Height (px), and JPG quality blank for original size at 92, or enter form limits.',
        'Select Convert HEIC to JPG, check the converted preview, and click Download image.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Bakes orientation upright for every app',
          body: 'Applies camera rotation tags while decoding, so portrait iPhone shots display upright even in older viewers.',
        },
        {
          icon: 'shield',
          title: 'Strips GPS coordinates and camera tags',
          body: 'Removes embedded location, device metadata, depth maps, and Apple gain maps, exporting clean 8-bit sRGB pixels.',
        },
        {
          icon: 'sliders',
          title: 'Quality and size bounds for strict forms',
          body: 'Adjust JPG quality from 1 to 100 or set Width (px) to shrink megabyte-heavy photos under upload limits.',
        },
      ],
      faqsHeading: 'HEIC to JPG questions',
      faqs: [
        {
          question: 'Why is there no photo preview before I click Convert HEIC to JPG?',
          answer: 'Chrome, Edge, and Firefox cannot render HEIC files natively, so the workspace shows a neutral card first. Decoding still runs in WebAssembly, and the finished JPG preview appears once converted.',
        },
        {
          question: 'Will a 12 MP or 48 MP iPhone photo convert here?',
          answer: 'Standard 12 MP photos (4032 × 3024) fit under the 4,096 px side and 12.5 MP ceiling and convert at full size. 48 MP photos exceed those limits; export a smaller copy from Photos first.',
        },
        {
          question: 'Why can the exported JPG be bigger than the original HEIC?',
          answer: 'HEIC uses efficient HEVC compression, so a full-size JPG at quality 92 often takes more bytes. Lower JPG quality to 75 or enter a smaller Width (px) if you have a strict upload limit.',
        },
      ],
      relatedSlugs: ['heic-to-png', 'compress-image', 'resize-image'],
    },
  },
};

export default editorial;
