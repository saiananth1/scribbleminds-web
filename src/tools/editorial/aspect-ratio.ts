import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Aspect Ratio Calculator — Pixels, MP & Scaling',
      description: 'Simplify pixel width and height by exact GCD into an aspect ratio, four-decimal ratio, megapixel count, and 720p or 1080p target widths.',
    },
    marketing: {
      subtitle: 'Enter pixel width and height to compute the exact simplified ratio, decimal ratio, total megapixels, and 720p or 1080p widths.',
      howToHeading: 'Calculate simplified pixel ratios',
      howToSteps: [
        'Enter Width (px) and Height (px), starting from 1920 and 1080.',
        'Select Calculate Ratio.',
        'Review Simplified Ratio, Decimal Ratio, Total Pixels, and the 720p and 1080p equivalent widths.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Exact GCD reduction without snapping',
          body: 'Reduces rounded integers by greatest common divisor only, so 1366 × 768 stays 683:384 rather than rounding to 16:9.',
        },
        {
          icon: 'grid',
          title: '720p and 1080p equivalent widths',
          body: 'Calculates rounded pixel widths that keep your ratio at fixed 720 px and 1080 px heights, ready for video or canvas scaling.',
        },
        {
          icon: 'info',
          title: 'Automatic rounding and 1 px floor',
          body: 'Rounds fractional pixel inputs to whole numbers first and clamps zero, negative, or blank fields to 1 px instead of erroring.',
        },
      ],
      faqsHeading: 'Aspect Ratio Calculator questions',
      faqs: [
        {
          question: 'Why does 1366 × 768 output 683:384 instead of 16:9?',
          answer: 'Simplification divides width and height strictly by their greatest common divisor. Because 1366 × 768 is slightly wider than exact 16:9 (1.7786 vs. 1.7778), it reduces only by 2 to 683:384.',
        },
        {
          question: 'What happens if I enter decimal pixels or leave a dimension blank?',
          answer: 'Decimal entries round to the nearest integer before finding the ratio, so 1920.4 × 1080.6 becomes 1920:1081. Zero, negative, or blank sides clamp to 1 px.',
        },
        {
          question: 'Can this calculator resize an image file or solve a custom target height?',
          answer: 'No. Aspect Ratio Calculator only reports fixed 720p and 1080p equivalent widths. Use Ratio Calculator to scale to any custom target, or Resize Image to export a resized PNG.',
        },
      ],
      relatedSlugs: ['resolution-calculator', 'ratio-calculator', 'resize-image'],
    },
  },
};

export default editorial;
