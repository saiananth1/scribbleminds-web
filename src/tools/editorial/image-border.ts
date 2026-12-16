import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Image Border — Solid Frame in Any Color',
      description: 'Frame a photo with a solid border from 2 to 200 px in any color. The picture is padded outward, never cropped, and exports as PNG.',
    },
    marketing: {
      subtitle: 'Set Border width (px) and Frame color, then pad the whole picture outward with a solid matte frame.',
      howToHeading: 'Frame an image with a solid border',
      howToSteps: [
        'Choose an image under Choose image to open it in the framing workspace.',
        'Set Border width (px) between 2 and 200 and pick a Frame color.',
        'Select Add Border, check the new dimensions, and download the padded PNG.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Outward padding, never a crop',
          body: 'The border grows the canvas by twice the width on each side, so every original pixel stays untouched.',
        },
        {
          icon: 'sliders',
          title: '2 to 200 px clamping',
          body: 'Typing 500 acts as 200 and 0 acts as 2, so the frame always stays inside a safe range.',
        },
        {
          icon: 'eye',
          title: 'Photo pixels move, not stretch',
          body: 'A 240 × 120 picture with a 36 px frame becomes 312 × 192 with the photo offset intact at (36, 36).',
        },
      ],
      faqsHeading: 'Image Border questions',
      faqs: [
        {
          question: 'Why did my upload size change after framing?',
          answer: 'The frame adds Border width (px) to every side, so a 240 × 120 photo with a 36 px border downloads at 312 × 192. When a form needs exact dimensions, resize or crop the framed file afterward.',
        },
        {
          question: 'What happens outside the 2 to 200 px range?',
          answer: 'The processor clamps the value: anything above 200 behaves as 200 and anything below 2 behaves as 2, and the confirmation line reports the clamped width.',
        },
        {
          question: 'Does the border cover any part of my photo?',
          answer: 'No. The photo is drawn onto a larger canvas at offset (border, border), so edge pixels stay fully visible inside the frame.',
        },
      ],
      relatedSlugs: ['rounded-corners', 'image-transform', 'crop-image'],
    },
  },
};

export default editorial;
