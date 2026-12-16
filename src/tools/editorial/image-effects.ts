import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Effects — Duotone, Posterize, Blur & Hue',
      description: 'Apply 11 visual effects including duotone, posterize, threshold, emboss, vignette, film grain, hue shift, and blur to one image and export a PNG.',
    },
    marketing: {
      subtitle: 'Pick from 11 pixel, gradient, and filter effects—including duotone, posterize, threshold, grain, and vignette—and export a PNG.',
      howToHeading: 'Apply an effect to an image',
      howToSteps: [
        'Choose one image file under 40 megapixels.',
        'Pick an Effect and adjust only the controls that belong to it, such as Color, Levels, or Strength.',
        'Select Image Effects and download the effected PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: '11 pixel and canvas effects',
          body: 'Includes duotone, posterize, threshold, emboss, blur, vignette, hue, grain, solarize, invert, and grayscale in one workspace.',
        },
        {
          icon: 'sliders',
          title: 'Exact range clamping',
          body: 'Posterize Levels clamp from 2 to 16, Threshold from 0 to 255, blur Amount 1 to 30 px, and grain 2 to 80.',
        },
        {
          icon: 'eye',
          title: 'Named PNG output per mode',
          body: 'Saves each run with an effect suffix such as -duotone.png or -posterized.png at original pixel dimensions.',
        },
      ],
      faqsHeading: 'Image Effects questions',
      faqs: [
        {
          question: 'Which controls belong to each effect?',
          answer: 'Color and Second color apply to duotone; Levels sets posterize (2–16); Threshold sets black-or-white cutoff (0–255); Amount sets blur (1–30) and grain (2–80); Degrees sets hue; Strength sets vignette. Emboss, solarize, invert, and grayscale ignore extra fields.',
        },
        {
          question: 'Why does Threshold not change the solarize effect?',
          answer: 'Solarize uses a fixed 128 channel cutoff in the pixel loop rather than reading the Threshold field. Only the threshold effect uses the Threshold input.',
        },
        {
          question: 'Why might blur or hue look unchanged in some Safari/WebKit builds?',
          answer: 'Blur and hue rely on browser Canvas ctx.filter support, which certain WebKit builds skip. If a blur or hue export looks unchanged, try Chromium or use dedicated Blur Image and Hue Shift tools.',
        },
      ],
      relatedSlugs: ['photo-editor', 'image-filters', 'duotone-generator'],
    },
  },
};

export default editorial;
