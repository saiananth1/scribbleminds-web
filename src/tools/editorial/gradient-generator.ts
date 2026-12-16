import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSS Gradient Generator — Linear & Radial',
      description: 'Build a two-color linear or radial CSS gradient from start and end colors plus an angle, and copy the background declaration for your stylesheet.',
    },
    marketing: {
      subtitle: 'Choose start and end colors, set the angle, and pick linear or radial to copy a ready background line.',
      howToHeading: 'Generate a two-color gradient',
      howToSteps: [
        'Set Start color and End color, starting at #2251ff and #00a9f4.',
        'Set Angle (deg) and choose Linear or Radial under Gradient type.',
        'Select Generate Gradient and copy the CSS background declaration.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Angle-aware linear output',
          body: 'Writes linear-gradient() with the angle in whole degrees; clearing the Angle field sends 0deg rather than restoring 135.',
        },
        {
          icon: 'eye',
          title: 'Live swatch beside the code',
          body: 'Renders one preview swatch next to the declaration so you can confirm the blend before pasting it into a stylesheet.',
        },
      ],
      faqsHeading: 'Gradient Generator questions',
      faqs: [
        {
          question: 'Does the angle affect radial gradients?',
          answer: 'No. Radial output is always radial-gradient(circle, start, end) with the angle omitted, even at the 360 maximum.',
        },
        {
          question: 'Can I add a third stop or a conic gradient?',
          answer: 'No. The tool writes exactly two bare color stops with no positions and offers only linear and radial types.',
        },
        {
          question: 'What happens when I clear the Angle field?',
          answer: 'A cleared field collects as null and reads as 0, so the next run writes linear-gradient(0deg, ...) until you type a new angle.',
        },
      ],
      relatedSlugs: ['glassmorphism-generator', 'palette-generator', 'css-shadow-generator'],
    },
  },
};

export default editorial;
