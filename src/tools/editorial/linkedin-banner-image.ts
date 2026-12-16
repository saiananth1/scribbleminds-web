import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'LinkedIn Banner Maker — 1584×396 Profile PNG',
      description: 'Resize any photo into a 1584×396 LinkedIn banner PNG, trimming sides with cover or padding top and bottom with fit.',
    },
    marketing: {
      subtitle: 'Upload one photo to build a wide 1584×396 banner, cropping sides with cover or padding the full image with fit.',
      howToHeading: 'Fit a photo to a 1584×396 banner',
      howToSteps: [
        'Select Choose file(s) with one photo, or drop it into the area.',
        'Set Mode to cover to trim sides, or fit plus Background color to pad top and bottom.',
        'Select Linkedin Banner Image, then download the stem-1584x396.png file.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover trims sides for wide banners',
          body: 'Scales the photo to fill 1584×396 edge to edge, trimming far left and right while the centre band stays sharp.',
        },
        {
          icon: 'eye',
          title: 'Fit preserves the whole panorama',
          body: 'Centres the full photo over the Background color fill, adding matching bands above and below instead of cropping pixels.',
        },
        {
          icon: 'download',
          title: 'Banner PNG named from your file',
          body: 'Exports a PNG named from your file plus -1584x396, with the resize path stated in the summary line.',
        },
      ],
      faqsHeading: 'Linkedin Banner Image questions',
      faqs: [
        {
          question: 'Which mode suits a panorama versus a narrower photo?',
          answer: 'Panoramas near the 4:1 banner ratio suit cover, which trims the far sides to fill 1584×396. Narrower photos lose top and bottom in cover, so choose fit to keep everything with bands above and below.',
        },
        {
          question: 'When is Background color used?',
          answer: 'Only in fit mode: the canvas fills with Background color (starting white) before the scaled photo draws centred. Cover ignores it because the image covers every pixel, and only the first file is drawn.',
        },
        {
          question: 'How do I confirm the export worked?',
          answer: 'The summary reads LinkedIn banner: resized WxH → 1584×396 (cover) or (fit), and the download link carries that filename. With no file chosen the tool shows Choose an image file first. and offers no download.',
        },
      ],
      relatedSlugs: ['linkedin-post-image', 'x-header-image', 'social-image-resizer'],
    },
  },
};

export default editorial;
