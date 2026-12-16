import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Viewer — Zoom, Rotate & Compare Photos',
      description: 'Open multiple pictures with a thumbnail strip, step through with arrow keys, zoom from 0.2× to 6×, and rotate or flip the view without editing files.',
    },
    marketing: {
      subtitle: 'Open one or many pictures, switch shots via thumbnails or arrow keys, and zoom, rotate, or flip the preview.',
      howToHeading: 'Inspect and switch between images',
      howToSteps: [
        'Select Choose images or drop one or more image files into the viewer.',
        'Pick a thumbnail or press ← Previous and Next → (or arrow keys) to switch pictures.',
        'Use Zoom −, Zoom +, Rotate 90°, Flip horizontal, or Flip vertical to examine details.',
      ],
      features: [
        {
          icon: 'search',
          title: '0.2× to 6× stepped zoom',
          body: 'Zoom + and Zoom − scale in 1.25× steps, and clicking the preview image toggles immediately between 1× and 2×.',
        },
        {
          icon: 'rotate',
          title: 'Live rotation and axis flips',
          body: 'Turn sideways photos in 90° steps or mirror horizontally and vertically via temporary CSS view transforms.',
        },
        {
          icon: 'grid',
          title: 'Wrapping thumbnail gallery',
          body: 'Thumbnails and Left/Right arrow keys wrap around both ends and reset zoom and orientation on every switch.',
        },
      ],
      faqsHeading: 'Image Viewer questions',
      faqs: [
        {
          question: 'Why does zoom or rotation reset when I move to another image?',
          answer: 'Switching via thumbnails, ← Previous, Next →, or arrow keys resets zoom to 1×, rotation to 0°, and flips to normal so each image opens level.',
        },
        {
          question: 'Does rotating or flipping in Image Viewer export a new file?',
          answer: 'No. Controls apply CSS transforms to the preview only, and there is no Download button. Use Rotate Image or Flip Image to save rotated pixel files.',
        },
        {
          question: 'Which image formats can the viewer open?',
          answer: 'Any image type your browser decodes natively—such as JPG, PNG, WebP, GIF, SVG, or AVIF. Non-image selections show a status message and keep the stage hidden.',
        },
      ],
      relatedSlugs: ['image-compare', 'image-dimensions', 'image-filters'],
    },
  },
};

export default editorial;
