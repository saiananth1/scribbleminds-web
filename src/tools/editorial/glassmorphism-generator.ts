import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Glassmorphism Generator — Frosted CSS',
      description: 'Set backdrop blur and white tint opacity to generate a five-line frosted-glass CSS block with backdrop-filter and a fixed border.',
    },
    marketing: {
      subtitle: 'Tune blur and tint opacity to copy a frosted-glass card block that layers cleanly over photos.',
      howToHeading: 'Generate frosted-glass CSS',
      howToSteps: [
        'Set Backdrop blur in pixels, starting at 14.',
        'Set White tint opacity between 0.05 and 0.95, starting at 0.24.',
        'Select Generate Glass CSS and copy the five-line block.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Both blur prefixes included',
          body: 'Writes backdrop-filter plus the -webkit- prefix with the same whole-pixel blur for wider browser coverage.',
        },
        {
          icon: 'eye',
          title: 'Summary line with live swatch',
          body: 'Shows Glassmorphism (14px blur, 24% tint) beside one preview swatch so the frost level reads before pasting.',
        },
      ],
      faqsHeading: 'Glassmorphism questions',
      faqs: [
        {
          question: 'Can I change the border or corner radius?',
          answer: 'No. The border stays 1px solid rgba(255, 255, 255, 0.35) and the radius stays 12px; only blur and tint opacity are adjustable.',
        },
        {
          question: 'Can I add saturation or a shadow?',
          answer: 'No. The block never contains saturate() or shadow lines, so layer your own filter or box-shadow rules after pasting.',
        },
        {
          question: 'What happens outside the opacity range?',
          answer: 'Tint opacity clamps to 0.05–0.95 and prints unrounded, so 0.5 writes exactly rgba(255, 255, 255, 0.5). Blur rounds to whole pixels at zero or above.',
        },
      ],
      relatedSlugs: ['gradient-generator', 'css-shadow-generator', 'neo-brutalism-generator'],
    },
  },
};

export default editorial;
