import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Flip Image Horizontal or Vertical — PNG Mirror',
      description: 'Mirror an image Left to right or Top to bottom at original dimensions without blur. Fix reversed webcam selfies or reflect graphics into a transparent PNG.',
    },
    marketing: {
      subtitle: 'Mirror a picture Left to right or Top to bottom on exact pixel boundaries without changing its dimensions.',
      howToHeading: 'Mirror an image horizontally or vertically',
      howToSteps: [
        'Choose one image up to 16 MiB and check its upright Original image preview.',
        'Select Left to right or Top to bottom under Flip direction.',
        'Select Flip image and download the mirrored PNG.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Two exact mirror axes',
          body: 'Left to right swaps horizontal edges to fix backwards selfies; Top to bottom reflects across the horizontal center.',
        },
        {
          icon: 'zap',
          title: '1:1 pixel reflection',
          body: 'Copies each pixel directly to its mirrored coordinate with zero blurring and keeps original width and height unchanged.',
        },
        {
          icon: 'layers',
          title: 'Transparency-safe PNG export',
          body: 'Applies EXIF orientation first, keeps alpha channels intact, and strips camera and GPS tags on PNG export.',
        },
      ],
      faqsHeading: 'Flip Image questions',
      faqs: [
        {
          question: 'When should I use Top to bottom flip versus 180° rotation?',
          answer: 'A Top to bottom flip mirrors the image vertically while keeping left on the left, which makes text read backwards. A 180° rotation turns the whole picture half a circle so right-side-up text stays readable once rotated.',
        },
        {
          question: 'Does flipping change width, height, or transparent areas?',
          answer: 'No. Both Left to right and Top to bottom keep the exact pixel width and height and preserve transparent regions in the exported 8-bit sRGB PNG.',
        },
        {
          question: 'Why does Flip image only export one frame of a GIF?',
          answer: 'Animated GIF or WebP files and multipage TIFFs mirror only their first frame or page. For up to 20 still images at once, use Image Transform.',
        },
      ],
      relatedSlugs: ['rotate-image', 'image-transform', 'crop-image'],
    },
  },
};

export default editorial;
