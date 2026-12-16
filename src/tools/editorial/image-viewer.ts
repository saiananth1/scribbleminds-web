import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Viewer — Zoom, Rotate & Compare Photos',
      description: 'Open one or more pictures to zoom, rotate, and flip the preview while stepping through thumbnails. Viewing never alters the files.',
    },
    marketing: {
      subtitle: 'Load pictures, step through thumbnails with Prev and Next, and zoom, rotate, or flip the preview.',
      howToHeading: 'Inspect pictures in the viewer',
      howToSteps: [
        'Choose one or more pictures or drop them into the viewer.',
        'Select a thumbnail or use Prev and Next to switch images.',
        'Use Zoom +, Zoom −, Rotate 90°, or the flip buttons to inspect the preview.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Zoom from 0.2× to 6×',
          body: 'Zoom + multiplies by 1.25 up to 6, and clicking the preview toggles between zoom 2 and 1.',
        },
        {
          icon: 'rotate',
          title: 'Rotate and flip compose',
          body: 'Rotate 90° steps through four angles while Flip horizontal and Flip vertical negate one scale axis each.',
        },
        {
          icon: 'grid',
          title: 'Every switch resets the view',
          body: 'Thumbnails, Prev, Next, and arrow keys each show a fresh 1× unrotated preview of the next picture.',
        },
      ],
      faqsHeading: 'Image Viewer questions',
      faqs: [
        {
          question: 'Does the viewer change or save my files?',
          answer: 'No. Zoom, rotation, and flips only rewrite the preview transform, and switching pictures resets the view. Use an editing tool to save a permanent change.',
        },
        {
          question: 'What happens with a non-image file?',
          answer: 'A text file selection shows a no-images status with no counter or navigation buttons. Loading a real picture afterward restores the status, counter, and thumbnails.',
        },
        {
          question: 'How do I move through many pictures quickly?',
          answer: 'Click any thumbnail to jump straight to it, or focus the controls and use the left and right arrow keys. Prev and Next wrap around at both ends.',
        },
      ],
      relatedSlugs: ['image-compare', 'flip-image', 'rotate-image'],
    },
  },
};

export default editorial;
