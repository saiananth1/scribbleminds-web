import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Effects — Duotone, Posterize & Filters',
      description:
        'Apply duotone, posterize, threshold, emboss, blur, vignette, hue, grain, solarize, invert, or grayscale with tuned controls. Exports a PNG.',
    },
    marketing: {
      subtitle:
        'Pick an effect, tune its color, level, or strength control, and export the recolored PNG.',
      howToHeading: 'Apply an effect to a photo',
      howToSteps: [
        'Choose one image to open the Effect menu with duotone selected.',
        'Pick an Effect and tune its control: Color and Second color, Levels, Threshold, Amount, Degrees, or Strength.',
        'Run Image Effects and download the PNG named after your file and effect.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Eleven pixel-true effects',
          body: 'Duotone, posterize, threshold, emboss, blur, vignette, hue, grain, solarize, invert, and grayscale each write their own named PNG.',
        },
        {
          icon: 'sliders',
          title: 'One control per effect',
          body: 'Levels clamps 2 to 16, Threshold spans 0 to 255, Amount blurs 1 to 30 px, Degrees spins hue, and Strength darkens vignettes.',
        },
        {
          icon: 'eye',
          title: 'Pixel-exact preview math',
          body: 'Duotone maps highlights to Color and shadows to Second color, while threshold splits every pixel at 128 by default.',
        },
      ],
      faqsHeading: 'Image Effects questions',
      faqs: [
        {
          question: 'Which control matters for the effect I picked?',
          answer:
            'Duotone reads Color and Second color, posterize reads Levels, threshold reads Threshold, blur reads Amount, hue reads Degrees, and vignette reads Strength. Other controls sit idle for that run.',
        },
        {
          question: 'Why does Threshold turn mid-grey black?',
          answer:
            'Each pixel luminance uses floating-point weights, so 128 grey computes as 127.999 and falls below the default 128 cutoff. Lower Threshold to include it.',
        },
        {
          question: 'Why do blur and hue look unchanged in some browsers?',
          answer:
            'Both effects use canvas filters that certain WebKit builds ignore, returning the input unchanged. Chromium applies hue-rotate and blur normally, so compare engines before judging the settings.',
        },
        {
          question: 'What filenames and limits apply?',
          answer:
            'Exports append the effect name, such as swatches-duotone.png or swatches-posterized.png. Images past the 40-megapixel canvas cap are refused, and running with no file selected shows Choose an image first.',
        },
      ],
      relatedSlugs: ['image-filters', 'photo-editor', 'colorize-image'],
    },
  },
};

export default editorial;
