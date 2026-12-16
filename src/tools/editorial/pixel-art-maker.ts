import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Turn Photos into Blocky Pixel Art PNGs',
      description:
        'Upload any photo, tune Block size for chunky or fine blocks, and download a crisp pixel-art PNG rendered in your browser.',
    },
    marketing: {
      subtitle:
        'Upload a photo, set Block size, and get a blocky retro-style render as a PNG.',
      howToHeading: 'Pixelate a photo into blocky art',
      howToSteps: [
        'Select an image under Choose file(s) to load it into the pixel-art workspace.',
        'Set Block size to choose how chunky the blocks look.',
        'Select Pixel Art Maker, check the preview, and download the pixel-art PNG.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Chunky blocks, sharp edges',
          body: 'The photo is rebuilt from flat color blocks with smoothing switched off, so edges stay crisp instead of blurry.',
        },
        {
          icon: 'sliders',
          title: 'One control for chunk size',
          body: 'Raise Block size for a bolder retro feel or lower it to keep faces and small shapes readable.',
        },
        {
          icon: 'image',
          title: 'Full-picture PNG download',
          body: 'The whole image is pixelated at once and downloads as a PNG named after your file.',
        },
      ],
      faqsHeading: 'Pixel Art Maker questions',
      faqs: [
        {
          question: 'Why do faces and small text turn into unreadable blobs?',
          answer: 'Each block takes a single flat color from the detail inside it. Small detail is the first casualty, so lower Block size when likeness matters.',
        },
        {
          question: 'What happens if I enter a value outside the allowed range?',
          answer: 'The setting is clamped to the nearest end of the range, so the run still succeeds with the closest valid chunk size.',
        },
        {
          question: 'Does the tool crop or resize my photo?',
          answer: 'No. Nothing is cropped away. The entire picture is simplified into flat blocks and returned as a PNG.',
        },
        {
          question: 'How is this different from Halftone Generator?',
          answer: 'Halftone rebuilds shading from comic-style dots on a light page, while Pixel Art Maker keeps full color in square blocks. Pick dots for print texture and blocks for a retro game look.',
        },
      ],
      relatedSlugs: ['halftone-generator', 'image-effects', 'photo-to-sketch'],
    },
  },
};

export default editorial;
