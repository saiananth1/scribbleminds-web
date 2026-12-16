import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Fluid clamp() Generator — Responsive Type CSS',
      description: 'Turn minimum and maximum font sizes plus viewport widths into a single fluid font-size clamp() line with a viewport-driven middle term.',
    },
    marketing: {
      subtitle: 'Enter min and max font sizes with their viewport widths to generate one clamp() line that scales text smoothly.',
      howToHeading: 'Generate a fluid clamp() line',
      howToSteps: [
        'Enter Min font size and Max font size in pixels.',
        'Enter Min viewport and Max viewport widths in pixels.',
        'Select Generate clamp() and paste the font-size line into your CSS.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Viewport math without calc()',
          body: 'Joins the slope and intercept with " + " inside clamp(), keeping the middle term a plain rem-plus-vw expression.',
        },
        {
          icon: 'file-text',
          title: 'Bounds in rem, growth in vw',
          body: 'Prints both size bounds as rem to three decimals and the growth rate as vw to four decimals, so scaling stays smooth between breakpoints.',
        },
      ],
      faqsHeading: 'clamp() Generator questions',
      faqs: [
        {
          question: 'What if the max size is smaller than the min?',
          answer: 'Sizes are never swapped: 48px to 18px keeps the larger bound first and prints a negative slope, font-size: clamp(3.000rem, 3.7337rem + -3.2609vw, 1.125rem).',
        },
        {
          question: 'What if both sizes are equal?',
          answer: 'Equal sizes give a 0.0000vw slope, so the preferred value equals the bound itself and the size stays fixed at every viewport.',
        },
        {
          question: 'Why was my pair refused?',
          answer: 'Max viewport width must be greater than min viewport width. Equal viewports also fail, since the slope would divide by zero.',
        },
      ],
      relatedSlugs: ['responsive-font-calculator', 'type-scale', 'px-to-rem'],
    },
  },
};

export default editorial;
