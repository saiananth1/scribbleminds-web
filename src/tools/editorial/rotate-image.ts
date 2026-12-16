import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Rotate Image 90° or 180° — Lossless PNG Turn',
      description: 'Turn sideways photos 90° clockwise, 90° counterclockwise, or 180° on an exact pixel grid. Auto-reads EXIF orientation and exports a transparent PNG.',
    },
    marketing: {
      subtitle: 'Turn an image 90° clockwise, 90° counterclockwise, or 180° on an upright EXIF preview and export a PNG.',
      howToHeading: 'Turn an image upright',
      howToSteps: [
        'Choose one image up to 16 MiB and inspect the EXIF-oriented Original image preview.',
        'Pick 90° clockwise, 90° counterclockwise, or 180° under Rotation.',
        'Select Rotate image and download the rotated PNG.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Exact 90° grid pixel turns',
          body: 'Moves pixels in exact 90° or 180° steps without soft interpolation, keeping sharp text and UI edges intact.',
        },
        {
          icon: 'eye',
          title: 'EXIF orientation baked in',
          body: 'Applies camera EXIF orientation before showing the preview and writes upright pixels with location metadata stripped.',
        },
        {
          icon: 'layers',
          title: 'Alpha transparency preserved',
          body: 'Quarter turns swap width and height cleanly while retaining transparent backgrounds in the exported 8-bit sRGB PNG.',
        },
      ],
      faqsHeading: 'Rotate Image questions',
      faqs: [
        {
          question: 'Why does a sideways phone photo look upright in the preview?',
          answer: 'Many phones store orientation in an EXIF tag instead of rotating pixels. This tool applies that EXIF orientation first, so choose your Rotation relative to how the preview looks.',
        },
        {
          question: 'How do 90° and 180° rotations change pixel dimensions?',
          answer: 'Selecting 90° clockwise or 90° counterclockwise swaps width and height, turning a 4000 × 3000 photo into 3000 × 4000. Selecting 180° turns it upside down with the same dimensions.',
        },
        {
          question: 'Can I rotate an animated GIF or several photos at once?',
          answer: 'Rotate image handles one still image at a time and exports only frame 1 of animated GIF or WebP files. For up to 20 files at once, use Image Transform.',
        },
      ],
      relatedSlugs: ['flip-image', 'image-transform', 'crop-image'],
    },
  },
};

export default editorial;
