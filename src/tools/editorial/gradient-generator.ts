import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSS Gradient Generator — Linear & Radial CSS',
      description: 'Build two-color linear-gradient and radial-gradient CSS background declarations with live swatch preview, rounded degree angles, and one-click copy.',
    },
    marketing: {
      subtitle: 'Pick start and end colors, set an angle or radial mode, and copy a clean CSS background declaration with live preview.',
      howToHeading: 'Build a CSS gradient declaration',
      howToSteps: [
        'Choose Start color and select Generate Gradient to reveal all controls.',
        'Set End color, Angle (deg), and Gradient type (Linear or Radial).',
        'Preview the swatch and select Copy output to copy the CSS line.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Live 96px gradient swatch',
          body: 'Previews the linear or circular radial transition above the generated CSS declaration on every change.',
        },
        {
          icon: 'sliders',
          title: 'Whole-degree linear angles',
          body: 'Rounds fractional degree values to integers in Linear mode and omits the angle cleanly in Radial mode.',
        },
      ],
      faqsHeading: 'CSS Gradient Generator questions',
      faqs: [
        {
          question: 'Why does Angle (deg) have no effect in Radial mode?',
          answer: 'Radial mode always generates radial-gradient(circle, start, end) with no angle parameter. Switch Gradient type back to Linear to apply your rounded degree angle.',
        },
        {
          question: 'What happens if I clear the Angle (deg) input?',
          answer: 'An empty Angle (deg) field submits as zero rather than falling back to 135, so Linear mode outputs 0deg until you type another number.',
        },
        {
          question: 'Can I add extra color stops or percentage positions?',
          answer: 'No. The tool emits two bare color stops with no stop percentages and only supports Linear and Radial types, so add extra stops or conic-gradient syntax manually after copying.',
        },
      ],
      relatedSlugs: ['glassmorphism-generator', 'contrast-checker', 'color-converter'],
    },
  },
};

export default editorial;
