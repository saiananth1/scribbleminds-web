import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Edit Photo — Brightness, Contrast & Captions',
      description: 'Adjust Brightness (-100 to 100), Contrast, and Saturation (0% to 200%) or place an outlined caption on an image and download a PNG.',
    },
    marketing: {
      subtitle: 'Tune brightness, contrast, and saturation on RGB channels or add an outlined caption, then download a PNG.',
      howToHeading: 'Adjust tone and add a caption',
      howToSteps: [
        'Choose one image up to 16 MiB and 4,096 pixels per side.',
        'Set Brightness, Contrast, and Saturation (%), then add optional Caption text with placement, color, and size.',
        'Select Edit photo, inspect the preview for clipped highlights or text fit, and download the PNG.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Tone edits keep transparency',
          body: 'Brightness and Contrast operate on RGB channels alone, preserving alpha transparency while Saturation at 0% converts to grayscale.',
        },
        {
          icon: 'pen',
          title: 'Auto-fitted outlined captions',
          body: 'Optional Caption text up to 100 characters renders in bold sans-serif with a contrasting stroke inside 4% side margins.',
        },
        {
          icon: 'eye',
          title: 'Original pixel size kept',
          body: 'Exports an uncropped 8-bit sRGB PNG at the auto-oriented input dimensions with EXIF location metadata stripped.',
        },
      ],
      faqsHeading: 'Edit Photo questions',
      faqs: [
        {
          question: 'What happens when Saturation (%) is set to 0?',
          answer: 'Setting Saturation (%) to 0 removes color chroma and produces a neutral grayscale image, while 100 leaves color unchanged and 200 doubles chroma intensity.',
        },
        {
          question: 'How is a long caption fitted onto a narrow photo?',
          answer: 'The caption starts at Text size (%) of the shorter image edge and scales down automatically to stay within 4% horizontal margins, leaving single-line text unclipped.',
        },
        {
          question: 'Can I adjust transparency opacity on the caption text?',
          answer: 'No. Caption text in Edit photo always renders at full opacity with an outline for legibility. Use Watermark image if you need 10% to 100% opacity control.',
        },
      ],
      relatedSlugs: ['watermark-image', 'image-effects', 'crop-image'],
    },
  },
};

export default editorial;
