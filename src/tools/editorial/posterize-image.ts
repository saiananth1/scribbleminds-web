import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Posterize Image into Bold Flat-Color PNG',
      description: 'Turn any photo into screen-print style art with 2 to 16 color bands. Flatten smooth gradients and export a crisp PNG poster.',
    },
    marketing: {
      subtitle: 'Upload a photo, set Color levels, and turn smooth shading into bold flat bands with a screen-print feel.',
      howToHeading: 'Posterize a photo into flat color bands',
      howToSteps: [
        'Choose an image under Choose image to open it in the posterize workspace.',
        'Set Color levels to choose how many flat bands each channel is grouped into.',
        'Select Posterize Image, check the preview, and download the flat-color PNG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Flat bands in every channel',
          body: 'Each red, green, and blue value snaps to the nearest band, so smooth skies and skin turn into clean solid shapes.',
        },
        {
          icon: 'sliders',
          title: 'Fewer bands, bolder look',
          body: 'A low setting melts detail into big graphic shapes, while a high setting keeps shading closer to the original photo.',
        },
        {
          icon: 'image',
          title: 'Crisp PNG export',
          body: 'The result downloads as a PNG with full image size kept, ready for posters, flyers, or screen-print mockups.',
        },
      ],
      faqsHeading: 'Posterize Image questions',
      faqs: [
        {
          question: 'Will a low setting lose small details in my photo?',
          answer: 'Yes. Close tones merge into shared bands, so fine texture, small text, and subtle facial shading flatten first. Raise Color levels when likeness or legibility matters.',
        },
        {
          question: 'What happens if I type a value outside the allowed range?',
          answer: 'The processor clamps it to the nearest end of the range, so the run still succeeds with the closest valid band count.',
        },
        {
          question: 'Does posterizing change my photo size or file type?',
          answer: 'Dimensions stay the same, and the result always exports as PNG no matter which image format was uploaded.',
        },
        {
          question: 'How is this different from the Threshold tool?',
          answer: 'Threshold forces every pixel to pure black or white, while Posterize keeps full color with fewer tones per channel. Use Threshold for stark scans and Posterize for colorful graphic art.',
        },
      ],
      relatedSlugs: ['threshold-image', 'duotone-generator', 'grayscale-image'],
    },
  },
};

export default editorial;
