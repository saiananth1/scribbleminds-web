import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Blur Faces & Regions — Manual Photo Privacy PNG',
      description: 'Blur up to three custom face, badge, or plate boxes at 1% to 100% strength in one PNG export while keeping surrounding pixels untouched.',
    },
    marketing: {
      subtitle: 'Position up to three percentage blur boxes over faces or plates, choose blur strength, and export one PNG.',
      howToHeading: 'Blur up to three areas in one run',
      howToSteps: [
        'Choose one image up to 16 MiB and set Area width (%) and Area height (%) for the first box.',
        'Click the preview to center box one, optionally tick Include second area or Include third area, and adjust Blur strength (%).',
        'Select Blur faces, inspect the full-size PNG for remaining details, and download it.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Up to three boxes at once',
          body: 'Cover one primary subject or enable Include second area and Include third area to blur three regions in a single export.',
        },
        {
          icon: 'sliders',
          title: 'Scaled Gaussian strength',
          body: 'Blur strength (%) scales sigma from 1% to 100% against each box size while leaving pixels outside the boxes unchanged.',
        },
        {
          icon: 'shield',
          title: 'Manual placement and EXIF strip',
          body: 'Manual bounds catch angled profiles, badges, and license plates without automated face scanning, and EXIF GPS tags are removed.',
        },
      ],
      faqsHeading: 'Blur Faces questions',
      faqs: [
        {
          question: 'Why does clicking the preview only move the first blur box?',
          answer: 'Preview clicks re-center the primary box using Area width (%) and Area height (%). When you tick Include second area or Include third area, position those boxes with their percentage edge fields while watching their blue outlines.',
        },
        {
          question: 'Does Blur faces detect faces automatically?',
          answer: 'No. You place every box manually so you can also blur side profiles, reflections, name tags, and license plates, while unticked areas stay completely sharp.',
        },
        {
          question: 'What happens if a second or third box extends past 100%?',
          answer: 'Every ticked box must fit inside the canvas, meaning left edge plus area width and top edge plus area height cannot exceed 100. Unticked extra boxes are ignored.',
        },
      ],
      relatedSlugs: ['crop-image', 'image-pixelate', 'blur-image'],
    },
  },
};

export default editorial;
