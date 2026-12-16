import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to GIF Converter — Shareable GIF Output',
      description: 'Convert a JPG photo to a GIF that opens anywhere on your device. Keep the original size or fit it smaller, with crisp results on flat-color art.',
    },
    marketing: {
      subtitle: 'Turn a JPG photo into a GIF that opens anywhere, keeping the original size or fitting a smaller one first.',
      howToHeading: 'Convert a JPG photo to GIF',
      howToSteps: [
        'Choose one JPG photo up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or set them to fit the photo smaller.',
        'Select Convert JPG to GIF, then check smooth areas and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Fits GIF-only uploads',
          body: 'Some forms and forums accept GIF uploads only, and this converts a JPG photo into that format in one pass.',
        },
        {
          icon: 'sliders',
          title: 'Optional resize in one pass',
          body: 'Blank size fields keep the display size with recorded orientation applied, and typed values fit the GIF smaller.',
        },
        {
          icon: 'eye',
          title: 'Banding check before publishing',
          body: 'Photos and gradients can split into visible bands on the small GIF palette, so inspect smooth areas before using the download.',
        },
      ],
      faqsHeading: 'JPG to GIF questions',
      faqs: [
        {
          question: 'Will my photo look exactly the same as a GIF?',
          answer: 'Flat logos and bold shapes convert cleanly, but smooth skies and skin tones can split into visible bands on the small GIF palette. Inspect gradients and faces in the preview before replacing the original with the download.',
        },
        {
          question: 'Does the GIF keep any transparency?',
          answer: 'No. JPG photos carry no transparency data, so every pixel exports fully opaque. To clear a background into see-through areas, remove it as a separate step before converting.',
        },
        {
          question: 'Will orientation and framing stay the same?',
          answer: 'Yes. Recorded orientation is applied to the pixels first, so a photo stored sideways exports upright. Blank size fields keep the display size, while typed values fit the result smaller.',
        },
      ],
      relatedSlugs: ['gif-to-jpg', 'jpg-to-png', 'png-to-gif'],
    },
  },
};

export default editorial;
