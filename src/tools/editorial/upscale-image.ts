import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Upscale Image 2× to 4× — Lanczos PNG Enlarger',
      description:
        'Enlarge a picture to 2×, 3×, or 4× with Lanczos resampling. Checks the 4,096 px and 12.5 MP caps and exports a lossless PNG with alpha kept.',
    },
    marketing: {
      subtitle:
        'Pick 2×, 3×, or 4× enlargement, confirm the scaled size fits the caps, and download the enlarged PNG.',
      howToHeading: 'Enlarge an image without blocky pixels',
      howToSteps: [
        'Choose one supported image up to 16 MiB.',
        'Select 2×, 3×, or 4× under Enlargement so the result fits 4,096 px per side and 12.5 megapixels.',
        'Select Upscale image, verify the new dimensions, and download the PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Lanczos resampling, not stretching',
          body: 'Weighs neighboring pixels with a windowed sinc filter, keeping diagonals and curves smoother than nearest-neighbor scaling.',
        },
        {
          icon: 'layers',
          title: 'Alpha survives enlargement',
          body: 'Transparent regions stay transparent in the exported 8-bit sRGB PNG, so enlarged logos and icons keep clean cutouts.',
        },
        {
          icon: 'sliders',
          title: 'Cap checks before encoding',
          body: 'The tool refuses results past 4,096 px per side or 12.5 MP, so a 1100 × 100 source cannot run at 4×.',
        },
      ],
      faqsHeading: 'Upscale Image questions',
      faqs: [
        {
          question: 'Will upscaling recover blurry detail or add AI sharpness?',
          answer:
            'No. Lanczos interpolation computes new pixels only from existing image data, so clean icons scale smoothly while soft or compressed originals stay soft when enlarged.',
        },
        {
          question: 'Why does the enlarged PNG use the same filename at every factor?',
          answer:
            'Every run saves as your stem plus -upscale, such as scene-upscale.png, whether you pick 2×, 3×, or 4×. The dimensions and file size change even though the name pattern does not.',
        },
        {
          question: 'How large can the source be for each factor?',
          answer:
            'The export must fit 4,096 px per side and 12.5 MP, so sources above about 2,048 px per side for 2×, 1,365 px for 3×, or 1,024 px for 4× are refused. Crop edges first or choose a smaller factor.',
        },
      ],
      relatedSlugs: ['resize-image', 'compress-image', 'photo-editor'],
    },
  },
};

export default editorial;
