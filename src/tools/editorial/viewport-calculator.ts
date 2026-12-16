import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Viewport Checker — Orientation and Breakpoint',
      description: 'Enter viewport width, height, and pixel ratio to read orientation, breakpoint band, and physical resolution in one results table.',
    },
    marketing: {
      subtitle: 'Enter the viewport width, height, and device pixel ratio to see orientation, breakpoint, and true rendered resolution at a glance.',
      howToHeading: 'Check a viewport size',
      howToSteps: [
        'Enter the Width and Height of the viewport you want to check.',
        'Set Dpr to match the density of the screen being tested.',
        'Select Viewport Unit Calculator and read the results table.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Orientation and breakpoint in one glance',
          body: 'Reports landscape or portrait alongside the matching breakpoint band, so layout decisions start from the same reading.',
        },
        {
          icon: 'grid',
          title: 'Rendered resolution without guessing',
          body: 'Scales the viewport by the pixel ratio for the physical grid, keeping design handoffs consistent across densities.',
        },
        {
          icon: 'sliders',
          title: 'Aspect shape made explicit',
          body: 'Prints the width-to-height relationship and orientation together, which helps when comparing wide and tall layouts.',
        },
      ],
      faqsHeading: 'Viewport Calculator questions',
      faqs: [
        {
          question: 'What does the orientation row mean?',
          answer: 'It compares the two sides you entered. A wider entry reads landscape and a taller entry reads portrait.',
        },
        {
          question: 'What does the breakpoint row tell me?',
          answer: 'It names the layout band the width falls into, from phone sizes up to very wide desktops. Use it to confirm which set of responsive styles would apply.',
        },
        {
          question: 'Why is the physical resolution larger than the viewport?',
          answer: 'The viewport is measured in density-independent units. The tool scales it by the pixel ratio to show the rendered grid underneath.',
        },
        {
          question: 'What happens with a pixel ratio below one?',
          answer: 'Ratios below a single unit are raised to the baseline before any math runs. The rendered grid then matches the viewport itself.',
        },
      ],
      relatedSlugs: ['grid-calculator', 'clamp-generator', 'responsive-font-calculator'],
    },
  },
};

export default editorial;
