import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to GIF Converter — Share Icons as GIF',
      description: 'Save the largest image inside a Windows icon file as a GIF. Keep the original entry size or fit smaller, with crisp edges on flat-color art.',
    },
    marketing: {
      subtitle: 'Save the largest image in a Windows icon file as a GIF for sharing flat-color graphics and simple forum art.',
      howToHeading: 'Convert a Windows icon to GIF',
      howToSteps: [
        'Choose one ICO icon file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the entry size, or set them to fit the artwork smaller.',
        'Select Convert ICO to GIF, then check edges and flat areas before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Largest entry wins',
          body: 'Multi-size icon files export only their biggest embedded image, so detail is maximized without choosing an entry.',
        },
        {
          icon: 'layers',
          title: 'Flat art stays crisp',
          body: 'Simple logos and icons map cleanly onto the small GIF palette, keeping solid fills and sharp borders in the download.',
        },
        {
          icon: 'eye',
          title: 'Simple transparency only',
          body: 'Soft semi-transparent edges turn fully solid or fully clear, so inspect rounded corners before using the result.',
        },
      ],
      faqsHeading: 'ICO to GIF questions',
      faqs: [
        {
          question: 'Which image inside the icon becomes the GIF?',
          answer: 'The largest embedded image wins. A multi-size icon file exports that single entry as a still GIF, so smaller entries are left out of the download.',
        },
        {
          question: 'Why do photos or smooth gradients show banding in the GIF?',
          answer: 'GIF works with a small palette, so gentle tones can split into visible bands. Flat logos and simple icons convert cleanly. For shaded artwork with soft gradients, convert the same icon to PNG instead.',
        },
        {
          question: 'What happens to semi-transparent edges in the GIF?',
          answer: 'GIF transparency is all or nothing, so feathered shadows and soft corners turn hard. Solid transparent backgrounds still convert cleanly. For smooth see-through edges, convert the same icon to PNG or WebP instead.',
        },
        {
          question: 'What do blank Width and Height do?',
          answer: 'Blank fields keep the entry size of the largest embedded image. Typed values fit the artwork smaller before export.',
        },
      ],
      relatedSlugs: ['ico-to-png', 'ico-to-webp', 'ico-to-jpg'],
    },
  },
};

export default editorial;
