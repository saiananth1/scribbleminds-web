import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Text to Image — Size, Color & Outline',
      description: 'Stamp words onto a photo at five anchored positions with custom color and an outline. Long lines shrink to fit and export as PNG.',
    },
    marketing: {
      subtitle: 'Type Text, set Size and Color, pick a Position, and stamp the words onto the photo at full size.',
      howToHeading: 'Stamp text onto a photo',
      howToSteps: [
        'Choose an image to load it into the text workspace.',
        'Type the words under Text, then set Size, Color, and Position.',
        'Keep or clear Draw outline, select Add Text To Image, and download the PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Five anchored positions',
          body: 'Bottom-center, top-center, bottom-left, bottom-right, and center pin the baseline while long lines shrink to fit.',
        },
        {
          icon: 'eye',
          title: 'Readable dark outline',
          body: 'A 65% black stroke at least 2 px thick rings light lettering by default and can be toggled off.',
        },
        {
          icon: 'sliders',
          title: 'Size clamps 2 to 30',
          body: 'Type never drops below a 12 px floor or above half the picture height, so tiny icons stay legible.',
        },
      ],
      faqsHeading: 'Add Text to Image questions',
      faqs: [
        {
          question: 'Why is my text smaller than the Size I typed?',
          answer: 'Size is a percentage of picture height clamped between 2 and 30, then forced into a 12 px floor and a half-height ceiling. Long lines also shrink to stay inside the edges.',
        },
        {
          question: 'When should I turn off Draw outline?',
          answer: 'Keep the outline for light text over mixed backgrounds. Switch it off when placing dark text on a light area, since the dark stroke would blur the letter edges.',
        },
        {
          question: 'Does the download keep my original?',
          answer: 'The words are burned into the exported PNG at the same dimensions, so keep the unmarked file if you may reword the text later.',
        },
      ],
      relatedSlugs: ['add-caption', 'meme-generator', 'watermark-image'],
    },
  },
};

export default editorial;
