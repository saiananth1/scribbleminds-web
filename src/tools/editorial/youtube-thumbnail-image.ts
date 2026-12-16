import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'YouTube Thumbnail Resizer — Exact 1280×720 PNG',
      description: 'Resize any photo or graphic to YouTube’s 1280 × 720 (16:9) thumbnail dimensions with centered cover cropping or solid-color padding, exported as PNG.',
    },
    marketing: {
      subtitle: 'Frame any image into an exact 1280 × 720 PNG thumbnail using centered edge cropping or full-frame color padding.',
      howToHeading: 'Resize an image to 1280 × 720',
      howToSteps: [
        'Select Choose file or drop an image onto the upload area.',
        'Keep Mode on cover to fill 1280 × 720, or switch to fit and pick Background color.',
        'Select Youtube Thumbnail Image, inspect the preview, and download the PNG.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Exact 16:9 HD thumbnail canvas',
          body: 'Exports every image at 1280 × 720 pixels as a lossless PNG named <filename>-1280x720.png.',
        },
        {
          icon: 'sliders',
          title: 'Centered cover crop or fit padding',
          body: 'Switch between full-bleed centered cropping and letterboxed framing with custom background color without stretching.',
        },
        {
          icon: 'eye',
          title: 'Checks aspect trade-offs upfront',
          body: 'Reports exact source-to-1280×720 pixel dimensions and selected mode beside the live image preview.',
        },
      ],
      faqsHeading: 'YouTube Thumbnail questions',
      faqs: [
        {
          question: 'Does this tool add title text or a YouTube timestamp overlay?',
          answer: 'No. It outputs only your resized 1280 × 720 PNG image without adding text, borders, or a bottom-right duration safe-area overlay—leave space in the lower-right corner when designing your source graphic.',
        },
        {
          question: 'What happens if my upload is square, portrait, or transparent?',
          answer: 'In cover mode, a 1080 × 1080 square photo scales up and crops equal amounts from the top and bottom, and transparent pixels stay transparent. In fit mode, the whole image fits centered over your Background color.',
        },
        {
          question: 'Why is the download always PNG, and what about GIFs?',
          answer: 'Canvas export encodes every thumbnail as PNG for crisp edges and text. Animated GIF or WebP uploads are rasterized to a single still frame.',
        },
      ],
      relatedSlugs: ['youtube-banner-image', 'social-image-resizer', 'compress-image'],
    },
  },
};

export default editorial;
